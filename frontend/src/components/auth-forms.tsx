'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useMutation } from 'convex/react';
import { DEFAULT_MIN_PASSWORD_LENGTH } from '@convex-dev/auth/methods/username-password';
import { useSignInWithUsernamePassword, useSignUpWithUsernamePassword } from '@convex-dev/auth/methods/username-password/react';
import { api } from '../../convex/_generated/api';
import styles from './auth-pages.module.css';

type AuthMode = 'signin' | 'signup';

function CallGuideMark() {
  return <span className={styles.brandMark} aria-hidden="true"><span /><span /><span /></span>;
}

function authErrorMessage(code: string) {
  switch (code) {
    case 'USER_NOT_FOUND': return 'Email or password does not match an account.';
    case 'USERNAME_TAKEN': return 'An account already exists for this email. Sign in instead.';
    case 'INVALID_CREDENTIALS': return 'Email or password does not match an account.';
    case 'USERNAME_TOO_SHORT': return 'Enter a valid email address.';
    case 'USERNAME_TOO_LONG': return 'That email address is too long.';
    case 'USERNAME_HAS_INVALID_CHARACTERS': return 'That email address contains unsupported characters.';
    case 'PASSWORD_TOO_SHORT': return 'Choose a longer password.';
    case 'PASSWORD_TOO_LONG': return 'Choose a shorter password.';
    case 'PASSWORD_TOO_COMMON': return 'Choose a less common password.';
    case 'PASSWORD_HAS_SURROUNDING_WHITESPACE': return 'The password cannot start or end with spaces.';
    case 'USERNAME_HAS_SURROUNDING_WHITESPACE': return 'Remove spaces from the start or end of your email.';
    case 'RATE_LIMITED': return 'Too many attempts. Wait a moment, then try again.';
    default: return 'We could not connect to CallGuide. Please try again.';
  }
}

function passwordStrength(value: string) {
  if (!value) return { score: 0, label: 'Use 8 or more characters', tone: 'empty' };
  let score = 0;
  if (value.length >= DEFAULT_MIN_PASSWORD_LENGTH) score += 1;
  if (value.length >= 12) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  const label = value.length < DEFAULT_MIN_PASSWORD_LENGTH ? 'Too short'
    : score <= 2 ? 'Getting stronger' : score <= 3 ? 'Good' : 'Strong';
  return { score, label, tone: score <= 2 ? 'low' : score <= 3 ? 'good' : 'strong' };
}

function AuthExperience({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(api.auth);
  const updateProfile = useMutation(api.users.updateProfile);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const pending = signingIn || signingUp || profileSaving;
  const isSignUp = mode === 'signup';
  const strength = passwordStrength(password);
  const emailId = `${mode}-email`;
  const passwordId = `${mode}-password`;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (isSignUp && password !== confirmPassword) {
      setError('Your passwords do not match yet.');
      return;
    }
    if (isSignUp && password.length < DEFAULT_MIN_PASSWORD_LENGTH) {
      setError(`Choose a password with at least ${DEFAULT_MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (isSignUp && !name.trim()) {
      setError('Enter your name to create an account.');
      return;
    }

    const result = isSignUp
      ? await signUp({ username: normalizedEmail, password })
      : await signIn({ username: normalizedEmail, password });

    if (result.status !== 'complete') {
      setError(authErrorMessage(result.userError.error));
      return;
    }

    if (isSignUp) {
      setProfileSaving(true);
      try {
        await updateProfile({ displayName: name.trim(), email: normalizedEmail });
      } catch {
        setError('Your account was created, but we could not save your profile details. You can update them from your profile.');
      } finally {
        setProfileSaving(false);
      }
    }
    router.replace('/dashboard');
  }

  return (
    <main className={styles.authPage}>
      <section className={styles.story} aria-label="About CallGuide">
        <div className={styles.storyTop}>
          <Link className={styles.brand} href="/" aria-label="CallGuide home"><CallGuideMark /><span>CallGuide</span></Link>
          <span className={styles.edition}>CONVERSATION INTELLIGENCE / 01</span>
        </div>
        <div className={styles.storyContent}>
          <p className={styles.kicker}><i /> Clearer calls. Better next steps.</p>
          <h1>{isSignUp ? <>Make every<br /><em>conversation</em><br />count.</> : <>Go into every<br />conversation<br /><em>with a plan.</em></>}</h1>
          <p className={styles.storyCopy}>{isSignUp
            ? 'A calmer way to guide a call, capture what matters, and know exactly what to do next.'
            : 'Your call history, live guidance, and follow-through—together in one focused workspace.'}</p>
          <div className={styles.signalGraphic} aria-hidden="true">
            <div className={styles.graphicLabel}><span>CALL FLOW</span><span>LIVE / READY</span></div>
            <svg viewBox="0 0 620 198" role="presentation" preserveAspectRatio="none">
              <path className={styles.graphicLineBack} d="M0 119h104l16-31 20 58 19-80 23 99 18-46 14 20h92l15-19 14 28 17-53 21 72 21-39h93l15-14 18 27 16-37 20 48 14-33h89" />
              <path className={styles.graphicLine} d="M0 119h104l16-31 20 58 19-80 23 99 18-46 14 20h92l15-19 14 28 17-53 21 72 21-39h93l15-14 18 27 16-37 20 48 14-33h89" />
            </svg>
            <div className={styles.graphicNodes}><span>OPEN</span><i /><span>DISCOVER</span><i /><span>NEXT STEP</span></div>
          </div>
        </div>
        <footer className={styles.storyFooter}><span>LISTEN WELL. LEAD CLEARLY.</span><span>© CALLGUIDE</span></footer>
      </section>

      <section className={styles.authPanel} aria-labelledby="auth-heading">
        <div className={styles.mobileBrand}><Link className={styles.brand} href="/" aria-label="CallGuide home"><CallGuideMark /><span>CallGuide</span></Link></div>
        <div className={styles.authContent}>
          <p className={styles.panelKicker}>{isSignUp ? 'YOUR NEXT CONVERSATION STARTS HERE' : 'GOOD TO HAVE YOU BACK'}</p>
          <h2 id="auth-heading">{isSignUp ? 'Create your account.' : 'Welcome back.'}</h2>
          <p className={styles.panelCopy}>{isSignUp
            ? 'Set up your workspace and bring a little more clarity to every call.'
            : 'Pick up where your last conversation left off.'}</p>

          <form className={styles.form} onSubmit={(event) => void submit(event)} noValidate>
            {isSignUp ? <label className={styles.field} htmlFor="signup-name"><span>Your name</span><input id="signup-name" name="name" type="text" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required disabled={pending} placeholder="Alex Morgan" /></label> : null}
            <label className={styles.field} htmlFor={emailId}><span>Email address</span><input id={emailId} name="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(event) => setEmail(event.target.value)} required disabled={pending} placeholder="you@company.com" /></label>
            <label className={styles.field} htmlFor={passwordId}><span>Password</span><span className={styles.passwordControl}><input id={passwordId} name="password" type={showPassword ? 'text' : 'password'} autoComplete={isSignUp ? 'new-password' : 'current-password'} minLength={isSignUp ? DEFAULT_MIN_PASSWORD_LENGTH : undefined} value={password} onChange={(event) => setPassword(event.target.value)} required disabled={pending} placeholder={isSignUp ? 'Create a password' : 'Enter your password'} /><button type="button" className={styles.visibilityButton} onClick={() => setShowPassword((shown) => !shown)} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} disabled={pending}>{showPassword ? 'HIDE' : 'SHOW'}</button></span></label>
            {isSignUp ? <div className={styles.strength} aria-live="polite"><div className={styles.strengthTop}><span>Password strength</span><span data-tone={strength.tone}>{strength.label}</span></div><div className={styles.strengthTrack} role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={5} aria-valuenow={strength.score}>{Array.from({ length: 5 }, (_, index) => <i key={index} data-active={index < strength.score} data-tone={strength.tone} />)}</div></div> : null}
            {isSignUp ? <label className={styles.field} htmlFor="signup-confirm"><span>Confirm password</span><span className={styles.passwordControl}><input id="signup-confirm" name="confirmPassword" type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required disabled={pending} placeholder="Enter your password again" aria-invalid={Boolean(confirmPassword && confirmPassword !== password)} /><button type="button" className={styles.visibilityButton} onClick={() => setShowConfirmPassword((shown) => !shown)} aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'} aria-pressed={showConfirmPassword} disabled={pending}>{showConfirmPassword ? 'HIDE' : 'SHOW'}</button></span>{confirmPassword && confirmPassword !== password ? <small className={styles.fieldHintError}>Passwords do not match.</small> : null}</label> : null}
            {error ? <p className={styles.errorMessage} role="alert">{error}</p> : null}
            <button className={styles.submitButton} type="submit" disabled={pending}>{pending ? <><span className={styles.spinner} aria-hidden="true" />{isSignUp ? 'Creating your account…' : 'Signing in…'}</> : <>{isSignUp ? 'Create account' : 'Sign in'} <span aria-hidden="true">↗</span></>}</button>
          </form>
          <div className={styles.modeSwitch}><span>{isSignUp ? 'Already have an account?' : 'New to CallGuide?'}</span><Link href={isSignUp ? '/signin' : '/signup'}>{isSignUp ? 'Sign in' : 'Create an account'} <span aria-hidden="true">→</span></Link></div>
        </div>
        <div className={styles.panelFoot}><span>CALLS, MADE CLEAR.</span><span>SECURE PASSWORD SIGN-IN</span></div>
      </section>
    </main>
  );
}

export function SignInForm() { return <AuthExperience mode="signin" />; }
export function SignUpForm() { return <AuthExperience mode="signup" />; }
