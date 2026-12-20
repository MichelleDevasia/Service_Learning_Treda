import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, RefreshCw, ShieldAlert, ArrowLeft } from 'lucide-react';
import { authService } from '../services/authService';
import type { AuthResponse } from '../types/auth';
import tredaLogo from '../assets/treda-logo.jpg';

// Shares a single in-flight/completed verification promise per token across React StrictMode double-mounts
const verificationRequests = new Map<string, Promise<AuthResponse>>();

function verifyEmailOnce(token: string): Promise<AuthResponse> {
  const existing = verificationRequests.get(token);
  if (existing) {
    return existing;
  }
  const request = authService.verifyEmail(token);
  verificationRequests.set(token, request);
  return request;
}

export const VerifyEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(
    token ? 'verifying' : 'error'
  );
  const [loginPath, setLoginPath] = useState('/login?role=user');
  const [message, setMessage] = useState(
    token ? 'Verifying your email address...' : 'Verification token is missing from the link.'
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    verifyEmailOnce(token)
      .then((res) => {
        if (cancelled) return;
        if (!res.user) setLoginPath('/login');
        else if (res.user.role === 'student') setLoginPath('/login?role=student');
        setStatus('success');
        setMessage(res.message || 'Email verified successfully. You may now sign in.');
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus('error');
        setMessage(err instanceof Error ? err.message : 'Email verification failed.');
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0b1219] text-slate-100 p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center shadow-2xl">
        <img
          src={tredaLogo}
          alt="TREDA Logo"
          className="w-12 h-12 rounded-xl object-contain bg-white p-1 mx-auto mb-4 border border-slate-700"
        />
        <h1 className="text-xl font-bold text-white mb-3">Email Verification</h1>

        {status === 'verifying' && (
          <div className="py-6 flex flex-col items-center gap-3">
            <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
            <p className="text-xs text-slate-300">{message}</p>
          </div>
        )}
        {status === 'success' && (
          <div className="py-4 flex flex-col items-center gap-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-400" />
            <p className="text-xs text-emerald-300">{message}</p>
            <Link
              to={loginPath}
              className="mt-3 inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold"
            >
              Proceed to Sign In
            </Link>
          </div>
        )}
        {status === 'error' && (
          <div className="py-4 flex flex-col items-center gap-3">
            <ShieldAlert className="w-9 h-9 text-rose-400" />
            <p className="text-xs text-rose-300">{message}</p>
            <Link
              to="/login"
              className="mt-3 inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-medium"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Sign In</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
