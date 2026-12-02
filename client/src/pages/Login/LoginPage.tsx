import { lazy, Suspense, useMemo, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  LockKeyhole,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { authApi } from '../../api/auth.js';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore } from '../../store/themeStore.js';
import { SCAPE_EASE } from '../../components/ui/MotionPrimitives.js';

const CloudCoreCanvas = lazy(() => import('../../components/three/CloudCoreCanvas.js'));

interface RedirectState {
  from?: { pathname?: string; search?: string };
}

function getPasswordStrength(password: string) {
  const checks = [password.length >= 8, /[a-z]/.test(password), /[A-Z]/.test(password), /\d/.test(password)];
  const score = checks.filter(Boolean).length;
  return {
    score,
    label: score === 0 ? 'Enter password' : score <= 2 ? 'Weak' : score === 3 ? 'Fair' : 'Strong',
  };
}

function ShowcaseFallback() {
  return (
    <div className="architectural-canvas absolute inset-0 bg-bg-secondary" aria-hidden="true">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-secondary/10" />
    </div>
  );
}

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const shouldReduce = useReducedMotion();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const loginToStore = useAuthStore((state) => state.login);
  const { resolvedTheme, toggleTheme } = useThemeStore();
  const from = (location.state as RedirectState | null)?.from;
  const redirectTarget = from?.pathname && from.pathname !== '/login'
    ? `${from.pathname}${from.search ?? ''}`
    : '/dashboard';

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const strength = useMemo(() => getPasswordStrength(password), [password]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!email || !password) {
      setError('Email and password are required.');
      return;
    }
    if (mode === 'register') {
      if (password.length < 8) return setError('Password must be at least 8 characters long.');
      if (password.length > 100) return setError('Password must be at most 100 characters long.');
      if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) {
        return setError('Password must contain at least one uppercase letter, one lowercase letter, and one number.');
      }
      if (password !== confirmPassword) return setError('Passwords do not match.');
    }

    setLoading(true);
    try {
      const data = mode === 'login'
        ? await authApi.login({ email, password })
        : await authApi.register({ email, password });
      loginToStore(data.accessToken, data.user);
      setSuccessMsg(mode === 'login' ? 'Authentication successful. Redirecting...' : 'Account created successfully. Redirecting...');
      window.setTimeout(() => navigate(redirectTarget), 400);
    } catch (err: any) {
      const validationMessage = err.response?.data?.details?.errors?.[0]?.message;
      setError(validationMessage || err.response?.data?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  if (isAuthenticated && !successMsg && !loading) return <Navigate to={redirectTarget} replace />;

  return (
    <div className="min-h-screen overflow-hidden bg-bg text-text lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(420px,.75fr)]">
      <section
        className="relative flex min-h-[560px] flex-col justify-between overflow-hidden border-b border-border sm:min-h-[620px] lg:min-h-screen lg:border-b-0 lg:border-r"
        aria-label="SCAPE architecture showcase"
      >
        <div className="absolute inset-0" aria-hidden="true">
          <Suspense fallback={<ShowcaseFallback />}>
            {shouldReduce ? <ShowcaseFallback /> : <CloudCoreCanvas theme={resolvedTheme} />}
          </Suspense>
        </div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-bg/75 via-transparent to-bg/70" aria-hidden="true" />

        <div className="relative z-10 flex items-center justify-between px-6 pt-7 sm:px-10 lg:px-12">
          <a href="/login" className="pointer-events-auto inline-flex items-center gap-3" aria-label="SCAPE home">
            <img
              src={resolvedTheme === 'dark' ? '/brand/scape-wordmark-cropped.png' : '/brand/scape-wordmark-light.png'}
              alt=""
              className="h-auto w-[clamp(145px,14vw,205px)] object-contain"
            />
          </a>
        </div>

        <div className="relative z-10 my-auto max-w-4xl px-6 py-9 sm:px-10 lg:px-12 lg:py-14">
          <motion.div
            initial={shouldReduce ? false : { opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: SCAPE_EASE }}
          >
            <h1 className="max-w-4xl font-display text-[clamp(3rem,7.1vw,6.8rem)] font-semibold leading-[.95] tracking-[-.075em] text-text">
              Cloud infrastructure,<br />
              <span className="font-serif-accent text-[1.1em] font-normal text-primary-ink">orchestrated.</span>
            </h1>
            <p className="mt-6 max-w-xl text-sm leading-7 text-text-secondary sm:text-base">
              Turn a repository into a production-ready AWS service. SCAPE coordinates the infrastructure, deployment workflow, and operational view in one deliberate workspace.
            </p>
          </motion.div>

        </div>
      </section>

      <main className="relative flex min-h-[600px] items-center justify-center px-5 py-14 sm:px-10 lg:min-h-screen lg:px-10 xl:px-14">
        <button
          type="button"
          onClick={(event) => toggleTheme({ x: event.clientX, y: event.clientY })}
          aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="absolute right-5 top-5 z-20 grid h-10 w-10 place-items-center rounded-full border border-border bg-surface text-text-secondary transition-colors hover:text-primary sm:right-8 sm:top-8"
        >
          {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <motion.section
          layout="size"
          initial={shouldReduce ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: SCAPE_EASE, layout: { duration: shouldReduce ? 0 : 0.5, ease: SCAPE_EASE } }}
          className="specular-card relative w-full max-w-[440px] overflow-hidden rounded-[1.65rem] border border-border bg-surface p-6 shadow-[0_30px_90px_-48px_rgba(12,16,32,.45)] sm:p-8"
        >
          <div className="mb-7 flex items-start justify-between gap-4">
            <div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.h2
                  key={mode}
                  initial={shouldReduce ? false : { opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduce ? undefined : { opacity: 0, y: -5 }}
                  transition={{ duration: shouldReduce ? 0 : 0.34, ease: SCAPE_EASE }}
                  className="font-display text-3xl font-semibold tracking-[-.055em] text-text"
                >
                  {mode === 'login' ? 'Welcome back' : 'Create your account'}
                </motion.h2>
              </AnimatePresence>
            </div>
            <ShieldCheck className="mt-1 h-5 w-5 shrink-0 text-secondary" aria-hidden="true" />
          </div>

          <div className="relative mb-6 grid grid-cols-2 border-b border-border" aria-label="Authentication mode">
            {(['login', 'register'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={active}
                  onClick={() => { setMode(tab); setError(null); }}
                  className={`relative py-3 text-sm font-semibold transition-colors ${active ? 'text-primary-ink' : 'text-text-muted hover:text-text'}`}
                >
                  {active && <motion.span layoutId="auth-mode-pill" className="absolute inset-x-4 bottom-0 h-[2px] bg-primary" transition={{ duration: shouldReduce ? 0 : 0.42, ease: SCAPE_EASE }} />}
                  {tab === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            {error && (
              <motion.div key="error" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert" className="mb-5 flex items-start gap-2.5 border-l-2 border-danger bg-danger/8 px-3 py-2.5 text-xs text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span>
              </motion.div>
            )}
            {successMsg && (
              <motion.div key="success" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="status" className="mb-5 flex items-start gap-2.5 border-l-2 border-success bg-success/8 px-3 py-2.5 text-xs text-success">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /><span>{successMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-text-secondary">Work email</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <input id="login-email" type="email" required maxLength={255} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="developer@company.com" className="w-full border-0 border-b border-border bg-transparent py-3 pl-7 pr-2 text-sm text-text outline-none transition-colors placeholder:text-text-muted/80 focus:border-primary" />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-text-secondary">Password</label>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <input id="login-password" type="password" required minLength={mode === 'register' ? 8 : undefined} maxLength={mode === 'register' ? 100 : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="••••••••" className="w-full border-0 border-b border-border bg-transparent py-3 pl-7 pr-2 text-sm text-text outline-none transition-colors placeholder:text-text-muted/80 focus:border-primary" />
              </div>
              <AnimatePresence initial={false} mode="popLayout">
                {mode === 'register' && (
                  <motion.div
                    key="password-guidance"
                    initial={shouldReduce ? false : { opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={shouldReduce ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: shouldReduce ? 0 : 0.32, ease: SCAPE_EASE }}
                    className="mt-2.5"
                    aria-live="polite"
                  >
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      {[0, 1, 2, 3].map((index) => <span key={index} className={`h-1 flex-1 rounded-full ${index < strength.score ? strength.score < 3 ? 'bg-warning' : strength.score === 3 ? 'bg-primary' : 'bg-success' : 'bg-bg-tertiary'}`} />)}
                      <span className="ml-1 font-mono text-[10px] text-text-muted">{strength.label}</span>
                    </div>
                    <p className="mt-1.5 text-[11px] text-text-muted">8+ characters, with uppercase, lowercase, and a number.</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <AnimatePresence initial={false} mode="popLayout">
              {mode === 'register' && (
                <motion.div
                  key="registration-fields"
                  initial={shouldReduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduce ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: shouldReduce ? 0 : 0.34, ease: SCAPE_EASE }}
                  className="space-y-4"
                >
                  <div>
                    <label htmlFor="login-confirm-password" className="mb-1.5 block text-xs font-semibold text-text-secondary">Confirm Password</label>
                    <div className="relative">
                      <LockKeyhole className="pointer-events-none absolute left-0 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                      <input id="login-confirm-password" type="password" required minLength={8} maxLength={100} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="••••••••" className="w-full border-0 border-b border-border bg-transparent py-3 pl-7 pr-2 text-sm text-text outline-none transition-colors placeholder:text-text-muted/80 focus:border-primary" />
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-text-muted">Your account is personal. Services, deployment history, and cost data are visible only to you.</p>
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              layout="position"
              transition={{ layout: { duration: shouldReduce ? 0 : 0.42, ease: SCAPE_EASE } }}
              type="submit"
              disabled={loading}
              className="gpu-interactive group mt-3 flex min-h-12 w-full items-center justify-between rounded-full bg-primary px-5 text-sm font-bold text-white shadow-lg shadow-primary/20 hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>{loading ? 'Connecting securely…' : mode === 'login' ? 'Sign In to SCAPE' : 'Create Platform Account'}</span>
              {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white" /> : <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />}
            </motion.button>
          </form>

        </motion.section>
      </main>
    </div>
  );
}
