import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Mail, ArrowLeft, ArrowRight, ShieldAlert, CheckCircle2, KeyRound } from 'lucide-react';
import { Input } from '../components/common/Input';
import { Captcha } from '../components/auth/Captcha';
import { Button } from '../components/common/Button';
import { Footer } from '../components/common/Footer';
import { authService } from '../services/authService';
import tredaLogo from '../assets/treda-logo.jpg';

export const ForgotPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const roleParam = searchParams.get('role') || 'user';

  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (!emailOrUsername.trim()) {
      errors.emailOrUsername = 'Please enter your registered email address or account username.';
    }
    if (!captchaToken) {
      errors.captcha = 'Please complete the security verification challenge.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!validate()) return;

    setIsLoading(true);
    try {
      const response = await authService.forgotPassword({
        emailOrUsername,
        captchaToken,
      });

      if (response.success) {
        setSuccessMessage(response.message);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to process password reset request.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1219] text-slate-100">
      {/* Top Header */}
      <header className="w-full py-4 px-6 border-b border-slate-800 bg-slate-950/60 backdrop-blur-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <Link to={`/login?role=${roleParam}`} className="flex items-center gap-3">
            <img
              src={tredaLogo}
              alt="TREDA Logo"
              className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 border border-slate-700"
            />
            <div className="text-left">
              <span className="block text-xs font-bold tracking-tight text-white uppercase">
                TREDA BANGALORE
              </span>
              <span className="block text-[10px] text-emerald-400 font-medium">
                Credential Recovery Helpdesk
              </span>
            </div>
          </Link>

          <Link
            to={`/login?role=${roleParam}`}
            className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to Sign In</span>
          </Link>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl text-left">
          <div className="flex items-center gap-3 mb-4 text-emerald-400">
            <div className="p-2.5 rounded-2xl bg-emerald-950/60 border border-emerald-700/40">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">Reset Account Password</h1>
              <p className="text-xs text-slate-400">Target Role: <span className="uppercase font-semibold text-emerald-400">{roleParam}</span></p>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed mb-6">
            Enter the registered email address or username associated with your account. We will dispatch a secure time-sensitive reset link with instructions.
          </p>

          {roleParam === 'student' && (
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 mb-5 leading-normal">
              <strong className="text-slate-300">Student Notice:</strong> If your institutional email has changed or you cannot access your student inbox, please reach out to the TREDA Academic Registrar directly (+91 9036370469).
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-800/60 text-rose-200 text-xs flex items-start gap-2.5 mb-5 animate-in fade-in"
            >
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{errorMessage}</div>
            </div>
          )}

          {successMessage ? (
            <div className="space-y-4 animate-in fade-in">
              <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-600 text-emerald-200 text-xs flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <p className="font-semibold text-white mb-1">Reset Instructions Dispatched</p>
                  <p>{successMessage}</p>
                </div>
              </div>

              <Link
                to={`/login?role=${roleParam}`}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Sign In</span>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <Input
                label="Registered Email or Username"
                type="text"
                placeholder="e.g. learner@treda.org or username"
                value={emailOrUsername}
                onChange={(e) => {
                  setEmailOrUsername(e.target.value);
                  if (fieldErrors.emailOrUsername) setFieldErrors((prev) => ({ ...prev, emailOrUsername: '' }));
                }}
                error={fieldErrors.emailOrUsername}
                leftIcon={<Mail className="w-4 h-4" />}
                isRequired
                autoFocus
              />

              <Captcha
                onVerify={(token) => {
                  setCaptchaToken(token);
                  if (fieldErrors.captcha) setFieldErrors((prev) => ({ ...prev, captcha: '' }));
                }}
                onExpire={() => setCaptchaToken('')}
                error={fieldErrors.captcha}
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                isLoading={isLoading}
                rightIcon={<ArrowRight className="w-4 h-4" />}
                className="w-full mt-2 font-semibold tracking-wide"
              >
                Send Password Reset Link
              </Button>

              <div className="pt-2 text-center">
                <Link
                  to={`/login?role=${roleParam}`}
                  className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
                >
                  Remembered your password? Sign in
                </Link>
              </div>
            </form>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
};
