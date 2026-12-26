"use client";

import Link, { type LinkProps } from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthActions } from '@convex-dev/auth/react';
import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { StartCallPanel } from '@/components/start-call-panel';

type NavigationGuard = () => Promise<boolean>;
type NavigationContextValue = {
  register: (guard: NavigationGuard) => () => void;
  beforeNavigate: () => Promise<boolean>;
};

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function useNavigationGuard(guard: NavigationGuard) {
  const navigation = useContext(NavigationContext);
  useEffect(() => navigation?.register(guard), [guard, navigation]);
}

export function GuardedLink({ href, onClick, ...props }: Omit<React.ComponentProps<typeof Link>, 'href'> & { href: LinkProps['href'] }) {
  const navigation = useContext(NavigationContext);
  const router = useRouter();

  async function handleClick(event: React.MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const destination = new URL(event.currentTarget.href, window.location.href);
    if (destination.origin !== window.location.origin) return;
    event.preventDefault();
    if (navigation && !(await navigation.beforeNavigate())) return;
    router.push(`${destination.pathname}${destination.search}${destination.hash}`);
  }

  return <Link href={href} {...props} onClick={handleClick} />;
}

function WorkspaceNav({ pathname }: { pathname: string }) {
  const active = pathname === '/' || pathname === '/dashboard';
  return <nav className="cg-nav" aria-label="Workspace">
    <GuardedLink href="/dashboard" aria-current={active ? 'page' : undefined} className={`cg-nav-link${active ? ' active' : ''}`}><span aria-hidden="true">◷</span> Call History</GuardedLink>
    {[
      ['↻', 'Callbacks'], ['▥', 'Dashboard'], ['♙', 'Prospects'], ['▦', 'Comparison'], ['✧', 'AI Usage'],
    ].map(([icon, label]) => <span className="cg-nav-link cg-nav-disabled" aria-disabled="true" key={label}><span className="cg-nav-icon" aria-hidden="true">{icon}</span><span className="cg-nav-name">{label}</span><small>Coming Soon</small></span>)}
  </nav>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [globalSearch, setGlobalSearch] = useState('');
  const guardRef = useRef<NavigationGuard | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const register = useCallback((guard: NavigationGuard) => {
    guardRef.current = guard;
    return () => { if (guardRef.current === guard) guardRef.current = null; };
  }, []);
  const beforeNavigate = useCallback(() => guardRef.current?.() ?? Promise.resolve(true), []);
  const navigation = useMemo(() => ({ register, beforeNavigate }), [register, beforeNavigate]);

  useEffect(() => {
    function onShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); searchRef.current?.focus(); }
      if (event.key === 'Escape' && document.activeElement === searchRef.current) searchRef.current?.blur();
    }
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  return <NavigationContext.Provider value={navigation}><Suspense fallback={<div className="cg-shell"><div className="cg-page-column">{children}</div></div>}><ShellFrame pathnameFallback="/dashboard" globalSearch={globalSearch} setGlobalSearch={setGlobalSearch} searchRef={searchRef} router={router}>{children}</ShellFrame></Suspense></NavigationContext.Provider>;
}

function ShellFrame({ pathnameFallback, globalSearch, setGlobalSearch, searchRef, router, children }: {
  pathnameFallback: string;
  globalSearch: string;
  setGlobalSearch: (value: string) => void;
  searchRef: React.RefObject<HTMLInputElement | null>;
  router: ReturnType<typeof useRouter>;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || pathnameFallback;
  const { isAuthenticated } = useConvexAuth();
  const user = useQuery(api.users.loggedInUser, isAuthenticated ? {} : 'skip');
  const { signOut } = useAuthActions();
  const isPublicAuthPage = ['/signin', '/signup'].includes(pathname);
  const isHistory = pathname === '/' || pathname === '/dashboard';
  useEffect(() => {
    const timer = window.setTimeout(() => setGlobalSearch(new URLSearchParams(window.location.search).get('q') ?? ''), 0);
    const syncSearch = (event: Event) => setGlobalSearch((event as CustomEvent<{ query?: string }>).detail?.query ?? '');
    window.addEventListener('callguide:search', syncSearch);
    return () => { window.clearTimeout(timer); window.removeEventListener('callguide:search', syncSearch); };
  }, [pathname, setGlobalSearch]);
  function search(value: string) {
    setGlobalSearch(value);
    if (isHistory) window.dispatchEvent(new CustomEvent('callguide:search', { detail: { query: value } }));
  }
  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = `/dashboard?q=${encodeURIComponent(globalSearch.trim())}`;
    if (!isHistory) router.push(target);
    else {
      window.dispatchEvent(new CustomEvent('callguide:search', { detail: { query: globalSearch.trim() } }));
      router.replace(target, { scroll: false });
    }
  }
  if (isPublicAuthPage) return <>{children}</>;
  return <div className={`cg-shell${isHistory ? ' cg-shell-history' : ''}`}>
    <aside className="cg-sidebar" aria-label="Main navigation">
      <GuardedLink href="/dashboard" className="cg-brand" aria-label="CallGuide home"><span>CALL</span><strong>GUIDE</strong><small>OUTBOUND WORKSPACE</small></GuardedLink>
      <WorkspaceNav pathname={pathname} />
      <section className="cg-sidebar-footer" aria-label="Account">
        <h2><span className="cg-status-mark available" aria-hidden="true" /> Account</h2>
        <p><span>Signed in</span><strong>{user?.displayName || user?.username || 'Loading…'}</strong></p>
        <div className="flex gap-3"><Link className="cg-health-retry" href="/profile">Profile</Link><button type="button" className="cg-health-retry" onClick={async () => { await signOut(); router.replace('/signin'); }}>Sign out</button></div>
      </section>
    </aside>
    <div className="cg-page-column">
      <header className="cg-topbar">
        <GuardedLink href="/dashboard" className="cg-topbar-brand"><span>CALL</span><strong>GUIDE</strong></GuardedLink>
        <form className="cg-global-search" role="search" onSubmit={submitSearch}><label htmlFor="global-call-search">⌕</label><input id="global-call-search" ref={searchRef} value={globalSearch} onChange={(event) => search(event.target.value)} placeholder="Search prospects, companies, or calls…" /><button type="submit" className="cg-key-hint" aria-label="Search calls">Ctrl K</button></form>
        {!isHistory ? <GuardedLink className="cg-topbar-history" href="/dashboard">Call History</GuardedLink> : null}
      </header>
      <div className="cg-content">{children}</div>
    </div>
    {isHistory ? <StartCallPanel /> : null}
  </div>;
}
