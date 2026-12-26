import { convexAuthNextjsProxy, nextjsProxyRedirect } from '@/lib/convexAuth';

const publicPaths = new Set(['/signin', '/signup']);

export default convexAuthNextjsProxy(async (request, { isAuthenticated }) => {
  const pathname = request.nextUrl.pathname;
  const isPublic = publicPaths.has(pathname);
  const authenticated = await isAuthenticated();
  if (!isPublic && !authenticated) return nextjsProxyRedirect(request, '/signin');
  if (authenticated && (pathname === '/signin' || pathname === '/signup')) {
    return nextjsProxyRedirect(request, '/dashboard');
  }
});

export const config = {
  matcher: ['/((?!auth(?:/|$)|_next/static|_next/image|favicon.ico).*)'],
};
