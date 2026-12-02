import React, { useState } from 'react';
import { AlertCircle, ExternalLink, X } from 'lucide-react';

interface GoogleSignInProps {
  onInitiate?: () => void;
  disabled?: boolean;
}

export const GoogleSignIn: React.FC<GoogleSignInProps> = ({ disabled = false }) => {
  const [showConfigNotice, setShowConfigNotice] = useState(false);

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
  const redirectUri = import.meta.env.VITE_GOOGLE_CALLBACK_URL || `${window.location.origin}/auth/callback/google`;

  const handleGoogleClick = () => {
    if (apiBaseUrl) {
      window.location.href = `${apiBaseUrl}/api/v1/auth/google/login`;
      return;
    }
    if (googleClientId) {
      // Fallback direct OAuth URL when running without backend
      const oauthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      oauthUrl.searchParams.set('client_id', googleClientId);
      oauthUrl.searchParams.set('redirect_uri', redirectUri);
      oauthUrl.searchParams.set('response_type', 'code');
      oauthUrl.searchParams.set('scope', 'openid email profile');
      oauthUrl.searchParams.set('access_type', 'offline');
      oauthUrl.searchParams.set('prompt', 'consent');
      window.location.href = oauthUrl.toString();
    } else {
      setShowConfigNotice(true);
    }
  };

  return (
    <>
      <div className="w-full">
        <button
          type="button"
          onClick={handleGoogleClick}
          disabled={disabled}
          className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800/80 text-slate-200 hover:text-white font-medium text-sm transition-all duration-200 cursor-pointer shadow-sm active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
          aria-label="Continue with Google"
        >
          {/* Official Google SVG Multi-color 'G' */}
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.15z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 10.04 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>
      </div>

      {/* Integration Guide Modal when VITE_GOOGLE_CLIENT_ID is not configured */}
      {showConfigNotice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-6 text-left shadow-2xl relative">
            <button
              onClick={() => setShowConfigNotice(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
              aria-label="Close dialog"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-3 text-emerald-400">
              <AlertCircle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-semibold text-white">Google OAuth 2.0 Integration</h3>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed mb-3">
              Per strict architectural requirements, Google authentication is never simulated. To enable production single sign-on:
            </p>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 font-mono text-[11px] text-slate-300 space-y-1 mb-4 overflow-x-auto">
              <p className="text-emerald-400 font-bold"># Add to .env or hosting environment:</p>
              <p>VITE_GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com</p>
              <p>VITE_GOOGLE_CALLBACK_URL={redirectUri}</p>
            </div>

            <div className="text-[11px] text-slate-400 space-y-1 mb-5">
              <p>• Only General Users can authenticate via Google.</p>
              <p>• Admin and Student logins strictly require institutional credentials.</p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowConfigNotice(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl transition-colors cursor-pointer"
              >
                Understood
              </button>
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium rounded-xl transition-colors"
              >
                <span>Google Cloud Console</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
