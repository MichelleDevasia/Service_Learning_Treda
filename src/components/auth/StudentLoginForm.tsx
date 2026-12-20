import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { GraduationCap, ShieldAlert, ArrowRight, BookOpen } from 'lucide-react';
import { Input } from '../common/Input';
import { PasswordField } from './PasswordField';
import { Captcha } from './Captcha';
import { Button } from '../common/Button';
import { authService } from '../../services/authService';

export const StudentLoginForm: React.FC = () => {
  const navigate = useNavigate();
  const fromLiveClasses = useLocation().state?.from?.hash === "#live-classes";

  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (!studentId.trim()) {
      errors.studentId = 'Please enter your Assigned Student ID or University Username.';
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
      const response = await authService.loginStudent({
        studentIdOrUsername: studentId,
        password,
        captchaToken,
        rememberMe,
      });

      if (response.success && response.user?.role === 'student') {
        navigate('/student/dashboard' + (fromLiveClasses ? '#live-classes' : ''), { replace: true });
      } else {
        throw new Error('Authentication succeeded but student role verification failed.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Student login failed. Please verify your student ID.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-left" noValidate>
      {/* Institutional Notice */}
      <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-800/40 text-emerald-200/90 text-xs flex items-start gap-2.5">
        <BookOpen className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-semibold text-emerald-300">Enrolled Students:</span> Credentials are provided directly by your affiliated college (MLCU / partner institution) or TREDA Academic Affairs. Public registration is not permitted.
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-950/30 border border-rose-800/60 text-rose-200 text-xs flex items-start gap-2.5 animate-in fade-in"
        >
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed">{errorMessage}</div>
        </div>
      )}

      {/* Student ID Field */}
      <Input
        label="Assigned Student ID or University Roll No."
        type="text"
        placeholder="e.g. TREDA-STU-2026-08"
        value={studentId}
        onChange={(e) => {
          setStudentId(e.target.value);
          if (fieldErrors.studentId) setFieldErrors((prev) => ({ ...prev, studentId: '' }));
        }}
        error={fieldErrors.studentId}
        leftIcon={<GraduationCap className="w-4 h-4" />}
        isRequired
        autoComplete="username"
      />

      {/* Password with Show/Hide */}
      <PasswordField
        label="Student Portal Password"
        placeholder="Enter your student password"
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
      <Captcha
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
          <span>Remember me on this device</span>
        </label>

        <Link
          to="/forgot-password?role=student"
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
        Sign In to Student Portal
      </Button>

      {/* Evaluation credential hint (local development mock mode only) */}
      {import.meta.env.DEV && authService.isMockModeAllowed() && (
        <div className="pt-2 text-center">
          <button
            type="button"
            onClick={() => {
              setStudentId('user123');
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
