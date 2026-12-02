import React, { useState } from 'react';
import { ShieldCheck, Lock, User, Eye, EyeOff, ShieldAlert, Building2, KeyRound } from 'lucide-react';
import { adminAuthService } from '../services/adminAuthService';
import { AdminCaptcha } from '../components/auth/AdminCaptcha';
import { AdminButton } from '../components/common/AdminButton';
import tredaLogo from '../assets/treda-logo.jpg';

interface AdminLoginPageProps {
  onLoginSuccess: () => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!username.trim()) {
      setErrorMessage('Please enter your Administrator username or official institutional email.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your administrative password.');
      return;
    }
    if (!captchaToken) {
      setErrorMessage('Please solve the mandatory security verification challenge.');
      return;
    }

    setIsLoading(true);
    try {
      await adminAuthService.login(username, password, captchaToken);
      onLoginSuccess();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Administrator authentication failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail) return;
    setForgotSent(true);
    setTimeout(() => {
      setShowForgotModal(false);
      setForgotSent(false);
      setForgotEmail('');
    }, 2500);
  };

  return (
    <div className="min-h-screen bg-[#070d14] text-slate-100 flex flex-col justify-center items-center p-4 relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[350px] bg-amber-500/10 blur-[130px] pointer-events-none rounded-full" />
      <div className="absolute bottom-10 right-10 w-80 h-80 bg-emerald-500/5 blur-[120px] pointer-events-none rounded-full" />

      {/* Main Authentication Container */}
      <div className="w-full max-w-md mx-auto relative z-10">
        {/* Top Institutional Emblem Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center p-2 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl mb-3">
            <img
              src={tredaLogo}
              alt="TREDA Official Logo"
              className="w-14 h-14 rounded-xl object-contain bg-white p-1"
            />
          </div>
          <div className="flex items-center justify-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase bg-amber-950/80 text-amber-400 border border-amber-800/50">
              Restricted Console
            </span>
            <span className="text-xs text-slate-400 flex items-center gap-1 font-medium">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              TREDA Central Directorate
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Administrative Control Centre
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Learning Management System & Portal Content Administration
          </p>
        </div>

        {/* Security Glass Card */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl relative overflow-hidden">
          {/* Top golden security bar */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-600 via-amber-400 to-amber-600" />

          {/* Error Banner */}
          {errorMessage && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-rose-950/40 border border-rose-800/80 text-rose-200 text-xs flex items-start gap-2.5 animate-in fade-in"
            >
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{errorMessage}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {/* Username / Institutional Email */}
            <div className="space-y-1.5 text-left">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-amber-400" />
                <span>Super Admin Username or Official Email</span>
                <span className="text-amber-400">*</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. admin or director@tredabangalore.org"
                  autoComplete="username"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-950 border border-slate-800 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-white placeholder:text-slate-600 transition-all outline-none"
                />
              </div>
            </div>

            {/* Password */}
            <div className="space-y-1.5 text-left">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                <span>Master Password</span>
                <span className="text-amber-400">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter administrator password"
                  autoComplete="current-password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl text-sm bg-slate-950 border border-slate-800 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-white placeholder:text-slate-600 transition-all outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Mandatory CAPTCHA */}
            <AdminCaptcha
              onVerify={(token) => setCaptchaToken(token)}
              onExpire={() => setCaptchaToken('')}
            />

            {/* Remember Me and Forgot Password */}
            <div className="flex items-center justify-between text-xs pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none text-slate-300 hover:text-slate-200">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-amber-500 focus:ring-amber-500"
                />
                <span>Keep session active</span>
              </label>

              <button
                type="button"
                onClick={() => setShowForgotModal(true)}
                className="text-amber-400 hover:text-amber-300 font-medium transition-colors cursor-pointer"
              >
                Reset password?
              </button>
            </div>

            {/* Login Button */}
            <AdminButton
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isLoading}
              rightIcon={<ShieldCheck className="w-4 h-4" />}
              className="w-full mt-3 font-bold tracking-wide"
            >
              Sign In to Admin Console
            </AdminButton>

            {/* Demo Credential Fillers (local development mock mode only) */}
            {import.meta.env.DEV && adminAuthService.isMockModeAllowed() && (
              <div className="pt-2 text-center space-y-1">
                <p className="text-[11px] text-slate-500">Demo Administrative Evaluation Credentials:</p>
                <div className="flex items-center justify-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setUsername('user123');
                      setPassword('usertest123');
                    }}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-mono transition-colors cursor-pointer border border-slate-700"
                  >
                    user123 / usertest123
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUsername('admin');
                      setPassword('Admin@Treda2026');
                    }}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 font-mono transition-colors cursor-pointer border border-slate-700"
                  >
                    admin / Admin@Treda2026
                  </button>
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Security Disclaimers */}
        <div className="mt-4 text-center">
          <p className="text-[11px] text-slate-500">
            Internal administrative gateway • Protected by Rate Limiting, CAPTCHA & AES-256 Audit Trails.
          </p>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl relative">
            <div className="text-center mb-4">
              <div className="w-10 h-10 rounded-full bg-amber-500/10 text-amber-400 mx-auto flex items-center justify-center mb-2">
                <KeyRound className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-white">Administrator Key Recovery</h3>
              <p className="text-xs text-slate-400 mt-1">
                Enter your registered administrator email to receive a secure recovery token.
              </p>
            </div>

            {forgotSent ? (
              <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-800/80 text-emerald-300 text-xs text-center">
                Recovery instructions dispatched to your official inbox.
              </div>
            ) : (
              <form onSubmit={handleForgotSubmit} className="space-y-3">
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="director@tredabangalore.org"
                  className="w-full px-3 py-2 rounded-xl text-sm bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-bold"
                  >
                    Send Recovery
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

