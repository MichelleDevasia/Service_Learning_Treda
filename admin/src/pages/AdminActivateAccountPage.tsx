import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, Eye, EyeOff, ShieldAlert, CheckCircle2, RefreshCw, ArrowLeft } from 'lucide-react';
import { adminAuthService } from '../services/adminAuthService';
import { AdminButton } from '../components/common/AdminButton';
import tredaLogo from '../assets/treda-logo.jpg';

interface AdminActivateAccountPageProps {
  onReturnToLogin: () => void;
}

export const AdminActivateAccountPage: React.FC<AdminActivateAccountPageProps> = ({ onReturnToLogin }) => {
  const [token] = useState<string>(() => new URLSearchParams(window.location.search).get('token') || '');
  const [validating, setValidating] = useState<boolean>(Boolean(token));
  const [tokenError, setTokenError] = useState<string | null>(
    token ? null : 'Activation token is missing from the URL.'
  );

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    adminAuthService
      .validateToken(token, 'activation')
      .then((res) => {
        if (!active) return;
        if (!res.valid) {
          setTokenError(res.message || 'This activation link is invalid or expired.');
        }
        setValidating(false);
      })
      .catch((err) => {
        if (!active) return;
        setTokenError(err instanceof Error ? err.message : 'Unable to validate activation token.');
        setValidating(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (password.length < 8) {
      setSubmitError('Password must be at least 8 characters long and include letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('Password and confirm password do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await adminAuthService.activateAccount(token, password, confirmPassword);
      setSuccessMessage(res.message || 'Administrator account verified and activated.');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Account activation failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070d14] text-slate-100 flex flex-col justify-center items-center p-4 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[500px] h-[300px] bg-amber-500/10 blur-[130px] pointer-events-none rounded-full" />

      <div className="w-full max-w-md mx-auto relative z-10">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center p-2 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl mb-3">
            <img src={tredaLogo} alt="TREDA Logo" className="w-12 h-12 rounded-xl object-contain bg-white p-1" />
          </div>
          <h1 className="text-xl font-bold text-white">Activate Administrator Account</h1>
          <p className="text-xs text-slate-400 mt-1">Verify your official email and set your console password</p>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-600 via-amber-400 to-amber-600" />

          {validating ? (
            <div className="py-8 flex flex-col items-center gap-3 text-center">
              <RefreshCw className="w-7 h-7 text-amber-400 animate-spin" />
              <p className="text-xs text-slate-300">Validating invitation token...</p>
            </div>
          ) : tokenError ? (
            <div className="space-y-4 text-center py-2">
              <div className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-800/80 text-rose-200 text-xs flex items-start gap-2.5 text-left">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{tokenError}</span>
              </div>
              <AdminButton type="button" variant="secondary" onClick={onReturnToLogin} leftIcon={<ArrowLeft className="w-4 h-4" />} className="w-full">
                Return to Admin Login
              </AdminButton>
            </div>
          ) : successMessage ? (
            <div className="space-y-4 py-2">
              <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-700 text-emerald-200 text-xs flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                <span>{successMessage}</span>
              </div>
              <AdminButton type="button" variant="primary" onClick={onReturnToLogin} rightIcon={<ShieldCheck className="w-4 h-4" />} className="w-full">
                Sign In to Admin Console
              </AdminButton>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-left" noValidate>
              {submitError && (
                <div role="alert" className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/80 text-rose-200 text-xs flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Create Password</span>
                  <span className="text-amber-400">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 chars (letters + numbers)"
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl text-sm bg-slate-950 border border-slate-800 focus:border-amber-500 text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <span>Confirm Password</span>
                  <span className="text-amber-400">*</span>
                </label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-slate-950 border border-slate-800 focus:border-amber-500 text-white outline-none"
                />
              </div>

              <AdminButton type="submit" variant="primary" size="lg" isLoading={isSubmitting} rightIcon={<ShieldCheck className="w-4 h-4" />} className="w-full">
                Verify &amp; Activate Admin Account
              </AdminButton>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
