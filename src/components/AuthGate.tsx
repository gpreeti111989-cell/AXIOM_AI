import { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { CheckCircle2, Mail, Moon, Sun } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { GeminiLogo } from './GeminiLogo';

interface AuthGateProps {
  unverifiedUser: User | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onVerificationRefreshed: () => Promise<void>;
}

export function AuthGate({
  unverifiedUser,
  theme,
  onToggleTheme,
  onVerificationRefreshed,
}: AuthGateProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  function mapAuthError(err: unknown): string {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed') || msg.includes('auth/configuration-not-found')) {
      return 'Email/Password sign-in needs to be enabled in Firebase Console (Authentication > Sign-in method > Email/Password), or use Google Sign-In below.';
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return 'Invalid email or password. Please check your credentials and try again.';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists. Switch to Sign In instead.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'Please choose a password with at least 6 characters.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'Sign-in popup was closed before completing.';
    }
    return msg;
  }

  async function handleGoogleLogin() {
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setLoading(true);
    setError(null);
    setInfo(null);

    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await sendEmailVerification(cred.user);
        setInfo('Account created! Please check your inbox and verify your email address.');
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleResendVerification() {
    if (!unverifiedUser) return;
    setLoading(true);
    setError(null);
    try {
      await sendEmailVerification(unverifiedUser);
      setInfo('Verification email sent. Check your inbox and click the link.');
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleCheckVerified() {
    if (!unverifiedUser) return;
    setLoading(true);
    setError(null);
    try {
      await reload(unverifiedUser);
      await onVerificationRefreshed();
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#090D16] dark:text-slate-100">
      <header className="max-w-6xl w-full mx-auto px-6 h-16 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 shrink-0">
          <GeminiLogo size={26} />
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
            AXIOM AI
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle color theme"
          className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-8 items-stretch">
          {/* Left Vibrant Intro */}
          <section className="rounded-2xl p-8 bg-gradient-to-br from-blue-600 via-indigo-600 to-cyan-600 text-white flex flex-col justify-between">
            <div className="space-y-5">
              <GeminiLogo size={88} variant="full" />
              <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-balance">
                Intelligent Chat AI, Ideas &amp; Interactive Tools.
              </h1>
              <p className="text-sm text-blue-50/90 leading-relaxed max-w-md">
                Start with 1,000 starter tokens and a 200-day free trial. Love using the workspace? Unlock 10,000 extra bonus tokens right inside your account.
              </p>
            </div>

            <div className="pt-8 mt-8 border-t border-white/20 grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-blue-100/80">Starter Trial</p>
                <p className="text-lg font-bold mt-0.5 tabular-nums">200 Days · 1,000 Tokens</p>
              </div>
              <div>
                <p className="text-blue-100/80">Love Bonus</p>
                <p className="text-lg font-bold mt-0.5 tabular-nums">+10,000 More Tokens</p>
              </div>
            </div>
          </section>

          {/* Right Auth Card */}
          <section className="rounded-2xl p-7 sm:p-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 flex flex-col justify-center">
            {unverifiedUser ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 text-blue-600 dark:text-cyan-400">
                  <Mail className="w-5 h-5" />
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    Verify Your Email
                  </h2>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  We sent a verification link to{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {unverifiedUser.email}
                  </span>
                  . Click the link in your inbox, then press continue below.
                </p>

                {error && (
                  <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg p-3">
                    {error}
                  </p>
                )}
                {info && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-lg p-3">
                    {info}
                  </p>
                )}

                <div className="flex flex-col gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleCheckVerified()}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white hover:opacity-95 disabled:opacity-50 transition-opacity"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    I Verified — Continue
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleResendVerification()}
                    className="w-full px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Resend Verification Email
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut(auth)}
                    className="w-full px-4 py-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  >
                    Use a different account
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                    {mode === 'signin' ? 'Sign in to AXIOM AI' : 'Create your account'}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    Sign in with Google or your email address to begin.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleGoogleLogin()}
                  className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white disabled:opacity-50 transition-colors"
                >
                  Continue with Google
                </button>

                <div className="flex items-center gap-3 text-[11px] text-slate-400">
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  <span>or continue with email</span>
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                </div>

                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
                    >
                      Email Address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1"
                    >
                      Password
                    </label>
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-[#090D16] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    />
                  </div>

                  {error && (
                    <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg p-3">
                      {error}
                    </p>
                  )}
                  {info && (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-lg p-3">
                      {info}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full px-4 py-2.5 text-xs font-semibold rounded-lg bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 text-white hover:opacity-95 disabled:opacity-50 transition-opacity"
                  >
                    {loading
                      ? 'Please wait...'
                      : mode === 'signin'
                        ? 'Sign In with Email'
                        : 'Create Email Account'}
                  </button>
                </form>

                <div className="text-center text-xs text-slate-600 dark:text-slate-400">
                  {mode === 'signin' ? (
                    <>
                      New here?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setMode('signup');
                          setError(null);
                          setInfo(null);
                        }}
                        className="font-semibold text-blue-600 dark:text-cyan-400 hover:underline"
                      >
                        Create an email account
                      </button>
                    </>
                  ) : (
                    <>
                      Already have an account?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setMode('signin');
                          setError(null);
                          setInfo(null);
                        }}
                        className="font-semibold text-blue-600 dark:text-cyan-400 hover:underline"
                      >
                        Sign in
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </main>

      <footer className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
        Made by Aniket
      </footer>
    </div>
  );
}
