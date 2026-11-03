import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { User, Mail, Phone, ArrowLeft, ArrowRight, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { Input } from '../components/common/Input';
import { PasswordField } from '../components/auth/PasswordField';
import { Captcha } from '../components/auth/Captcha';
import { Button } from '../components/common/Button';
import { Footer } from '../components/common/Footer';
import { authService } from '../services/authService';
import tredaLogo from '../assets/treda-logo.jpg';

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    mobile: '',
    username: '',
    password: '',
    confirmPassword: '',
    termsAccepted: false,
  });

  const [captchaToken, setCaptchaToken] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    if (!formData.fullName.trim()) {
      errors.fullName = 'Full Name is required.';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim()) {
      errors.email = 'Email address is required.';
    } else if (!emailRegex.test(formData.email.trim())) {
      errors.email = 'Please provide a valid email address.';
    }

    const phoneRegex = /^[0-9+\s-]{10,15}$/;
    if (!formData.mobile.trim()) {
      errors.mobile = 'Mobile number is required.';
    } else if (!phoneRegex.test(formData.mobile.trim())) {
      errors.mobile = 'Please enter a valid 10-digit mobile number.';
    }

    if (!formData.username.trim()) {
      errors.username = 'Preferred username is required.';
    } else if (formData.username.trim().length < 3) {
      errors.username = 'Username must be at least 3 characters.';
    }

    if (!formData.password) {
      errors.password = 'Password is required.';
    } else if (formData.password.length < 8) {
      errors.password = 'Password must be at least 8 characters long.';
    }

    if (formData.password !== formData.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.';
    }

    if (!captchaToken) {
      errors.captcha = 'Please complete the security verification challenge.';
    }

    if (!formData.termsAccepted) {
      errors.termsAccepted = 'You must agree to the Terms of Service and Privacy Policy.';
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
      const response = await authService.register({
        fullName: formData.fullName,
        email: formData.email,
        mobile: formData.mobile,
        username: formData.username,
        password: formData.password,
        confirmPassword: formData.confirmPassword,
        captchaToken,
        termsAccepted: formData.termsAccepted,
      });

      if (response.success) {
        setSuccessMessage(response.message || 'Account registered successfully! Redirecting to login...');
        setTimeout(() => {
          navigate('/login?role=user', { replace: true });
        }, 1800);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1219] text-slate-100">
      {/* Top Bar Navigation */}
      <header className="w-full py-4 px-6 border-b border-slate-800 bg-slate-950/60 backdrop-blur-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <Link to="/login" className="flex items-center gap-3">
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
                Educational Portal Registration
              </span>
            </div>
          </Link>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </header>

      {/* Main Registration Content */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-xl bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-2xl backdrop-blur-xl">
          <div className="text-left mb-6">
            <span className="text-xs uppercase font-bold tracking-wider text-emerald-400">
              New Account Registration
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-white mt-1">
              Join TREDA Educational Community
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Create a general learner account to explore courses, webinars, and public mental health resources.
            </p>
          </div>

          {/* Role disclaimer alert */}
          <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-[11px] text-slate-400 mb-6">
            <strong className="text-slate-200">Note on Role Assignment:</strong> New registrations receive the standard{' '}
            <span className="text-emerald-400 font-semibold">User (Learner)</span> role. Enrolled university students receive verified credentials from their academic institution; Admin accounts are strictly provisioned by TREDA administration.
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-800/60 text-rose-200 text-xs flex items-start gap-2.5 mb-5 animate-in fade-in"
            >
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{errorMessage}</div>
            </div>
          )}

          {successMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-600 text-emerald-200 text-xs flex items-start gap-2.5 mb-5 animate-in fade-in"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="flex-1 leading-relaxed">{successMessage}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-left" noValidate>
            {/* Full Name */}
            <Input
              label="Full Legal Name"
              type="text"
              placeholder="e.g. Dr. / Mr. / Ms. Anita Sharma"
              value={formData.fullName}
              onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
              error={fieldErrors.fullName}
              leftIcon={<User className="w-4 h-4" />}
              isRequired
            />

            {/* Email & Mobile 2-column on larger screens */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Email Address"
                type="email"
                placeholder="name@example.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                error={fieldErrors.email}
                leftIcon={<Mail className="w-4 h-4" />}
                isRequired
              />

              <Input
                label="Mobile Number"
                type="tel"
                placeholder="+91 98765 43210"
                value={formData.mobile}
                onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                error={fieldErrors.mobile}
                leftIcon={<Phone className="w-4 h-4" />}
                isRequired
              />
            </div>

            {/* Preferred Username */}
            <Input
              label="Preferred Username"
              type="text"
              placeholder="e.g. anita_psychology"
              value={formData.username}
              onChange={(e) => setFormData({ ...formData, username: e.target.value })}
              error={fieldErrors.username}
              isRequired
              helperText="Must be unique. Used for signing in."
            />

            {/* Password & Confirm Password */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <PasswordField
                label="Password"
                placeholder="Min 8 characters"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                error={fieldErrors.password}
                isRequired
              />

              <PasswordField
                label="Confirm Password"
                placeholder="Re-enter password"
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                error={fieldErrors.confirmPassword}
                isRequired
              />
            </div>

            {/* Security Verification */}
            <Captcha
              onVerify={(token) => {
                setCaptchaToken(token);
                if (fieldErrors.captcha) setFieldErrors((prev) => ({ ...prev, captcha: '' }));
              }}
              onExpire={() => setCaptchaToken('')}
              error={fieldErrors.captcha}
            />

            {/* Terms and Privacy Checkbox */}
            <div className="pt-2">
              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formData.termsAccepted}
                  onChange={(e) => setFormData({ ...formData, termsAccepted: e.target.checked })}
                  className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-900 text-emerald-600 focus:ring-emerald-500 rounded-sm"
                />
                <span className="leading-relaxed">
                  I accept the{' '}
                  <span className="text-emerald-400 font-medium">Terms of Portal Usage</span> and acknowledge the{' '}
                  <span className="text-emerald-400 font-medium">TREDA Privacy & Confidentiality Policy</span>.
                </span>
              </label>
              {fieldErrors.termsAccepted && (
                <p className="mt-1 text-xs text-rose-400">{fieldErrors.termsAccepted}</p>
              )}
            </div>

            {/* Submit Button */}
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isLoading}
              rightIcon={<ArrowRight className="w-4 h-4" />}
              className="w-full mt-4 font-semibold tracking-wide"
            >
              Complete Registration
            </Button>

            {/* Return to Sign in */}
            <div className="pt-3 text-center border-t border-slate-800">
              <p className="text-xs text-slate-400">
                Already have an account?{' '}
                <Link to="/login" className="text-emerald-400 hover:text-emerald-300 font-semibold ml-1">
                  Sign in here
                </Link>
              </p>
            </div>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
};
