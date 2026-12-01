import { lazy, Suspense, useMemo, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Lock,
  Mail,
  Moon,
  Sparkles,
  Sun,
  Terminal,
} from 'lucide-react';
import { authApi } from '../../api/auth.js';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore } from '../../store/themeStore.js';
import { SCAPE_EASE } from '../../components/ui/MotionPrimitives.js';

const CloudCoreCanvas = lazy(() => import('./CloudCoreCanvas.js'));

interface RedirectState {
  from?: {
    pathname?: string;
    search?: string;
  };
}

function getPasswordStrength(password: string) {
  const checks = [
    password.length >= 8,
    /[a-z]/.test(password),
    /[A-Z]/.test(password),
    /\d/.test(password),
  ];
  const score = checks.filter(Boolean).length;
  const label =
    score === 0 ? 'Enter password' : score <= 2 ? 'Weak' : score === 3 ? 'Fair' : 'Strong';
  return { score, label, checks };
}

function ShowcaseFallback() {
  return (
    <div
      className="h-full w-full bg-gradient-to-br from-bg-secondary via-bg to-primary/15"
      aria-hidden="true"
    />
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
  const redirectTarget =
    from?.pathname && from.pathname !== '/login'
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!email || !password) {
      setError('Email and password are required.');
      return;
    }

    if (mode === 'register') {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password.length > 100) {
        setError('Password must be at most 100 characters long.');
        return;
      }
      if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/.test(password)) {
        setError('Password must contain at least one uppercase letter, one lowercase letter, and one number.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === 'login') {
        const data = await authApi.login({ email, password });
        loginToStore(data.accessToken, data.user);
        setSuccessMsg('Authentication successful. Redirecting...');
        setTimeout(() => navigate(redirectTarget), 400);
      } else {
        const data = await authApi.register({
          email,
          password,
        });
        loginToStore(data.accessToken, data.user);
        setSuccessMsg('Account created successfully. Redirecting...');
        setTimeout(() => navigate(redirectTarget), 400);
      }
    } catch (err: any) {
      const validationMessage = err.response?.data?.details?.errors?.[0]?.message;
      const serverMsg =
        validationMessage ||
        err.response?.data?.message ||
        'Authentication failed. Please check your credentials.';
      setError(serverMsg);
    } finally {
      setLoading(false);
    }
  };

  if (isAuthenticated && !successMsg && !loading) {
    return <Navigate to={redirectTarget} replace />;
  }

  return (
    <div className="relative min-h-screen bg-bg text-text lg:grid lg:grid-cols-12 overflow-hidden">
      {/* Left Spatial 3D Showcase (Desktop) */}
      <section
        className="relative hidden lg:col-span-7 lg:flex lg:flex-col lg:justify-between border-r border-border bg-bg-secondary/40 overflow-hidden"
        aria-label="SCAPE architecture showcase"
      >
        <div className="absolute inset-0">
          <Suspense fallback={<ShowcaseFallback />}>
            <CloudCoreCanvas theme={resolvedTheme} />
          </Suspense>
        </div>

        {/* Top showcase bar */}
        <div className="relative z-10 flex items-center justify-between p-8 xl:p-10">
          <div className="inline-flex items-center gap-3 rounded-full border border-border bg-surface/80 px-3.5 py-1.5 backdrop-blur-md">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary text-white">
              <Terminal className="h-3.5 w-3.5" />
            </span>
            <span className="font-display text-xs font-extrabold tracking-[-0.03em] text-text">
              SCAPE STUDIO
            </span>
            <span className="h-3 w-px bg-border" />
            <span className="font-mono text-[10px] text-text-muted">AWS · TERRAFORM · CI/CD</span>
          </div>
        </div>

        {/* Bottom editorial headline */}
        <div className="relative z-10 max-w-xl p-8 xl:p-12 pointer-events-none">
          <p className="page-eyebrow mb-3 text-primary">Self-Service Cloud Infrastructure</p>
          <h2 className="font-display text-4xl xl:text-5xl font-extrabold leading-[1.06] tracking-[-0.035em] text-text">
            Cloud environments,{' '}
            <span className="font-serif-accent text-[1.14em] font-normal text-primary">
              orchestrated
            </span>{' '}
            in minutes.
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-text-secondary">
            Provision isolated ECS, EC2, RDS, and CloudFront stacks from your GitHub repository with built-in Cost Explorer telemetry.
          </p>
        </div>
      </section>

      {/* Right Auth Panel */}
      <main className="relative flex min-h-screen flex-col justify-center px-4 py-10 sm:px-8 lg:col-span-5 lg:px-10 xl:px-14">
        {/* Theme toggle corner */}
        <div className="absolute right-5 top-5 z-20 sm:right-7 sm:top-7">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="gpu-interactive flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface/90 text-text-secondary shadow-sm backdrop-blur-md hover:bg-bg-secondary hover:text-text"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>

        <motion.div
          initial={shouldReduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: SCAPE_EASE }}
          className="relative z-10 mx-auto w-full max-w-md rounded-2xl border border-border bg-surface/90 p-7 shadow-xl shadow-black/10 backdrop-blur-xl sm:p-8"
        >
          {/* Header Branding */}
          <div className="mb-7 text-center">
            <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-white shadow-lg shadow-primary/25">
              <Terminal className="h-6 w-6" />
            </div>
            <h1 className="font-display text-3xl font-extrabold tracking-[-0.035em] text-text">
              SCAPE
            </h1>
            <p className="mt-1 text-sm text-text-secondary">
              Enterprise Internal Developer Platform
            </p>
          </div>

          {/* Mode Toggle (Sign In / Create Account) with shared layout pill */}
          <div className="relative mb-6 flex rounded-xl border border-border bg-bg-secondary/80 p-1">
            {(['login', 'register'] as const).map((tab) => {
              const active = mode === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setMode(tab);
                    setError(null);
                  }}
                  className={`relative z-10 flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                    active ? 'text-white' : 'text-text-secondary hover:text-text'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={shouldReduce ? { duration: 0 } : { duration: 0.25, ease: SCAPE_EASE }}
                      className="absolute inset-0 -z-10 rounded-lg bg-primary shadow-sm"
                    />
                  )}
                  {tab === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              );
            })}
          </div>

          {/* Error Alert */}
          {error && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-danger/30 bg-danger/10 p-3.5 text-xs text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Success Alert */}
          {successMsg && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-3.5 text-xs text-success">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-text-secondary"
              >
                Work Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <input
                  id="login-email"
                  type="email"
                  required
                  maxLength={255}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="developer@company.com"
                  className="w-full rounded-xl border border-border bg-bg/70 py-2.5 pl-10 pr-4 text-sm text-text placeholder:text-text-muted outline-none transition-colors focus:border-primary"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-text-secondary"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                <input
                  id="login-password"
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : undefined}
                  maxLength={mode === 'register' ? 100 : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-border bg-bg/70 py-2.5 pl-10 pr-4 text-sm text-text placeholder:text-text-muted outline-none transition-colors focus:border-primary"
                />
              </div>

              {mode === 'register' && (
                <div className="mt-2 space-y-1.5">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {[0, 1, 2, 3].map((barIdx) => {
                      const active = barIdx < strength.score;
                      const barColor =
                        strength.score <= 1
                          ? 'bg-danger'
                          : strength.score <= 2
                            ? 'bg-warning'
                            : strength.score === 3
                              ? 'bg-primary'
                              : 'bg-success';
                      return (
                        <span
                          key={barIdx}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            active ? barColor : 'bg-bg-tertiary'
                          }`}
                        />
                      );
                    })}
                    <span className="ml-1 font-mono text-[10px] text-text-muted">
                      {strength.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Use 8+ chars with uppercase, lowercase, and a number.
                  </p>
                </div>
              )}
            </div>

            {mode === 'register' && (
              <>
                <div>
                  <label
                    htmlFor="login-confirm-password"
                    className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-wider text-text-secondary"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
                    <input
                      id="login-confirm-password"
                      type="password"
                      required
                      minLength={8}
                      maxLength={100}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-border bg-bg/70 py-2.5 pl-10 pr-4 text-sm text-text placeholder:text-text-muted outline-none transition-colors focus:border-primary"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-primary/15 bg-primary-light/60 px-3.5 py-2.5 text-xs leading-relaxed text-text-secondary">
                  Your account is personal. Services, deployment history, and cost data are visible only to you.
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="gpu-interactive group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-primary/25 hover:bg-primary-hover focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              ) : (
                <>
                  <span>{mode === 'login' ? 'Sign In to SCAPE' : 'Create Platform Account'}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </form>

          {/* Footer Security Badging */}
          <div className="mt-6 flex items-center justify-center gap-2 border-t border-border pt-4 font-mono text-[11px] text-text-muted">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            <span>RS256 authentication · private personal workspace</span>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
