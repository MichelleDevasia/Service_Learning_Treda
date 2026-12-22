import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, RefreshCw, CheckCircle2 } from 'lucide-react';
import { authService } from '../services/authService';
import tredaLogo from '../assets/treda-logo.jpg';

export const AuthCallbackPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const code = searchParams.get('code');
  const stateParam = searchParams.get('state');
  const errorParam = searchParams.get('error');

  const [status, setStatus] = useState<'processing' | 'success' | 'error'>('processing');
  const [statusText, setStatusText] = useState('Verifying authentication credentials with server...');

  useEffect(() => {
    if (errorParam) {
      setStatus('error');
      setStatusText(errorParam === 'access_denied' ? 'Google sign-in was cancelled.' : 'Google sign-in could not be completed. Please try again.');
      return;
    }

    if (!code) {
      setStatus('error');
      setStatusText('No authorization code was found in the OAuth redirect URL.');
      return;
    }

    let active = true;
    const processOAuth = async () => {
      try {
        const response = await authService.handleGoogleCallback(code, stateParam);
        if (!active) return;
        if (response.success && response.user) {
          setStatus('success');
          setStatusText('Authentication verified. Redirecting to your dashboard...');
          navigate('/user/dashboard', { replace: true });
        } else {
          throw new Error('Server returned incomplete session data.');
        }
      } catch (err) {
        if (!active) return;
        setStatus('error');
        setStatusText(
          err instanceof Error
            ? err.message
            : 'Failed to complete OAuth exchange with the authentication server.'
        );
      }
    };

    // Cancel the development StrictMode replay before consuming the one-use code.
    const start = window.setTimeout(() => void processOAuth(), 0);
    return () => {
      active = false;
      window.clearTimeout(start);
    };
  }, [code, stateParam, errorParam, navigate]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#0b1219] text-slate-100 p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center shadow-2xl">
        <img
          src={tredaLogo}
          alt="TREDA Logo"
          className="w-12 h-12 rounded-xl object-contain bg-white p-1 mx-auto mb-4 border border-slate-700"
        />

        <h1 className="text-xl font-bold text-white mb-2">Authenticating Session</h1>

        {status === 'processing' && (
          <div className="py-6 flex flex-col items-center gap-3">
            <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin" />
            <p className="text-xs text-slate-300 max-w-xs">{statusText}</p>
          </div>
        )}

        {status === 'success' && (
          <div className="py-6 flex flex-col items-center gap-3 animate-in fade-in">
            <CheckCircle2 className="w-10 h-10 text-emerald-400" />
            <p className="text-xs text-emerald-300 font-medium">{statusText}</p>
          </div>
        )}

        {status === 'error' && (
          <div className="py-6 flex flex-col items-center gap-3 animate-in fade-in">
            <div className="p-3 rounded-full bg-rose-950/50 border border-rose-800/60 text-rose-400">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <p className="text-xs text-rose-300 max-w-xs leading-relaxed">{statusText}</p>
            <Link
              to="/login?role=user"
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-medium transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Login</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};
