import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, GraduationCap, ShieldAlert } from 'lucide-react';
import { PasswordField } from '../components/auth/PasswordField';
import { Button } from '../components/common/Button';
import { authService } from '../services/authService';
import tredaLogo from '../assets/treda-logo.jpg';

export const ActivateAccountPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!token) {
      setError('Activation token is missing.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await authService.activateAccount(token, password, confirmPassword);
      setDoneMessage(res.message || 'Account verified and activated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Activation failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0b1219] text-slate-100 p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl text-left">
        <div className="flex items-center gap-3 mb-5">
          <img
            src={tredaLogo}
            alt="TREDA Logo"
            className="w-10 h-10 rounded-xl object-contain bg-white p-0.5 border border-slate-700"
          />
          <div>
            <h1 className="text-lg font-bold text-white flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-emerald-400" />
              <span>Activate Provisioned Account</span>
            </h1>
            <p className="text-xs text-slate-400">Verify email & set your password</p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-950/30 border border-rose-800/60 text-rose-200 text-xs flex items-start gap-2 mb-4">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {doneMessage ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-600 text-emerald-200 text-xs flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>{doneMessage}</span>
            </div>
            <Link
              to="/login?role=student"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Sign In to Student Portal</span>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <PasswordField
              label="Create Password"
              placeholder="Min 8 characters (letters + numbers)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              isRequired
            />
            <PasswordField
              label="Confirm Password"
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              isRequired
            />
            <Button type="submit" variant="primary" size="lg" isLoading={isLoading} className="w-full">
              Verify & Activate Account
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};
