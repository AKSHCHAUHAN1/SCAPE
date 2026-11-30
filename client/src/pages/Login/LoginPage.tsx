import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { authApi } from '../../api/auth.js';
import { useAuthStore } from '../../store/authStore.js';

interface RedirectState {
  from?: {
    pathname?: string;
    search?: string;
  };
}

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const loginToStore = useAuthStore((state) => state.login);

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
    <div className="min-h-screen bg-bg text-text flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background Decorative Gradients */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-primary/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-secondary/20 rounded-full blur-3xl pointer-events-none" />

      {/* Auth Card */}
      <div className="w-full max-w-md bg-surface/90 backdrop-blur-xl border border-border rounded-2xl shadow-2xl p-8 relative z-10">
        {/* Header Branding */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-secondary shadow-lg shadow-primary/25 mb-4">
            <Terminal className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-primary to-[#18284f] bg-clip-text text-transparent">
            SCAPE
          </h1>
          <p className="text-text-secondary text-sm mt-1">
            Enterprise Internal Developer Platform
          </p>
        </div>

        {/* Mode Toggle (Sign In / Register) */}
        <div className="flex bg-bg-tertiary/60 p-1 rounded-xl mb-6 border border-border/50">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all duration-200 ${mode === 'login'
                ? 'bg-primary text-white shadow-md'
                : 'text-text-secondary hover:text-text'
              }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all duration-200 ${mode === 'register'
                ? 'bg-primary text-white shadow-md'
                : 'text-text-secondary hover:text-text'
              }`}
          >
            Create Account
          </button>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-5 p-3.5 bg-danger/10 border border-danger/30 rounded-xl flex items-start gap-3 text-danger text-sm animate-in fade-in">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Success Alert */}
        {successMsg && (
          <div className="mb-5 p-3.5 bg-success/10 border border-success/30 rounded-xl flex items-start gap-3 text-success text-sm animate-in fade-in">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1.5">
              Work Email
            </label>
            <div className="relative">
              <Mail className="w-5 h-5 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                maxLength={255}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="developer@company.com"
                className="w-full bg-bg/70 border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl py-2.5 pl-11 pr-4 text-sm text-text placeholder-text-muted transition-all outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-5 h-5 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={mode === 'register' ? 8 : undefined}
                maxLength={mode === 'register' ? 100 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-bg/70 border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl py-2.5 pl-11 pr-4 text-sm text-text placeholder-text-muted transition-all outline-none"
              />
            </div>
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1.5">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-5 h-5 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={100}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-bg/70 border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 rounded-xl py-2.5 pl-11 pr-4 text-sm text-text placeholder-text-muted transition-all outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-primary/10 bg-primary/5 px-3.5 py-3 text-xs leading-relaxed text-text-secondary">
                Your account is personal. Services, deployment history, and cost data are visible only to you.
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-3 px-4 bg-gradient-to-r from-primary to-primary-hover text-white font-medium rounded-xl shadow-lg shadow-primary/25 hover:shadow-primary/40 focus:ring-2 focus:ring-primary/40 transition-all flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed group cursor-pointer"
          >
            {loading ? (
              <span className="inline-block w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <span>{mode === 'login' ? 'Sign In to SCAPE' : 'Create Platform Account'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </>
            )}
          </button>
        </form>

        {/* Footer Security Badging */}
        <div className="mt-6 pt-4 border-t border-border/50 flex items-center justify-center gap-2 text-xs text-text-muted">
          <Sparkles className="w-4 h-4 text-primary" />
          <span>RS256 authentication · private personal workspace</span>
        </div>
      </div>
    </div>
  );
}
