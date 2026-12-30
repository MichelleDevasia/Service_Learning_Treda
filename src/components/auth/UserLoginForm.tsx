import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Mail, ShieldAlert, ArrowRight } from 'lucide-react';
import { Input } from '../common/Input';
import { PasswordField } from './PasswordField';
import { Captcha } from './Captcha';
import { GoogleSignIn } from './GoogleSignIn';
import { Button } from '../common/Button';
import { authService } from '../../services/authService';

export const UserLoginForm: React.FC = () => {
  const navigate = useNavigate();
  const fromLiveClasses = useLocation().state?.from?.hash === "#live-classes";

  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (!usernameOrEmail.trim()) {
      errors.usernameOrEmail = 'Please enter your username or registered email address.';
    }
    if (!password) {
      errors.password = 'Password is required.';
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

    if (!validate()) return;

    setIsLoading(true);
    try {
      const response = await authService.loginUser({
        usernameOrEmail,
        password,
        captchaToken,
        rememberMe,
      });

      if (response.success && response.user?.role === 'user') {
        navigate('/user/dashboard' + (fromLiveClasses ? '#live-classes' : ''), { replace: true });
      } else {
        throw new Error('Authentication succeeded but user role mismatch.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Login failed. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-left" noValidate>
      {errorMessage && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-950/30 border border-rose-800/60 text-rose-200 text-xs flex items-start gap-2.5 animate-in fade-in"
        >
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">{errorMessage}</div>
        </div>
      )}

      {/* Username or Email */}
      <Input
        label="Username or email"
        type="text"
        placeholder="Enter your username or email"
        value={usernameOrEmail}
        onChange={(e) => {
          setUsernameOrEmail(e.target.value);
          if (fieldErrors.usernameOrEmail) setFieldErrors((prev) => ({ ...prev, usernameOrEmail: '' }));
        }}
        error={fieldErrors.usernameOrEmail}
        leftIcon={<Mail className="w-4 h-4" />}
        isRequired
        autoComplete="username"
      />

      {/* Password with Show/Hide */}
      <PasswordField
        label="Password"
        placeholder="Enter your password"
        value={password}
        onChange={(e) => {
          setPassword(e.target.value);
          if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: '' }));
        }}
        error={fieldErrors.password}
        isRequired
        autoComplete="current-password"
      />

      {/* Mandatory CAPTCHA */}
      <Captcha compact
        onVerify={(token) => {
          setCaptchaToken(token);
          if (fieldErrors.captcha) setFieldErrors((prev) => ({ ...prev, captcha: '' }));
        }}
        onExpire={() => setCaptchaToken('')}
        error={fieldErrors.captcha}
      />

      {/* Remember Me and Forgot Password */}
      <div className="flex items-center justify-between text-xs pt-1">
        <label className="flex items-center gap-2 cursor-pointer select-none text-slate-300 hover:text-slate-200">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-emerald-600 focus:ring-emerald-500 rounded-sm"
          />
          <span>Remember me</span>
        </label>

        <Link
          to="/forgot-password?role=user"
          className="text-emerald-400 hover:text-emerald-300 font-medium transition-colors"
        >
          Forgot password?
        </Link>
      </div>

      {/* Sign In Button */}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        isLoading={isLoading}
        rightIcon={<ArrowRight className="w-4 h-4" />}
        className="w-full mt-2 font-semibold tracking-wide"
      >
        Sign in
      </Button>

      <div className="login-divider">or</div>
      <GoogleSignIn disabled={isLoading} />
      <p className="login-register">New to TREDA? <Link to="/register">Create an account</Link></p>
      {/* Evaluation credential hint (local development mock mode only) */}
      {import.meta.env.DEV && authService.isMockModeAllowed() && (
        <div className="pt-1 text-center">
          <button
            type="button"
            onClick={() => {
              setUsernameOrEmail('user123');
              setPassword('usertest123');
              setFieldErrors({});
            }}
            className="text-[11px] text-slate-500 hover:text-slate-300 transition-colors cursor-pointer select-none"
            title="Click to fill test credentials"
          >
            Demo credential: <code className="text-emerald-400 font-mono underline decoration-dotted">user123</code> / <code className="text-emerald-400 font-mono underline decoration-dotted">usertest123</code> (click to fill)
          </button>
        </div>
      )}
    </form>
  );
};
