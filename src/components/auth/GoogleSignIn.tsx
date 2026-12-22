import { useState } from 'react';
import { authService } from '../../services/authService';

export function GoogleSignIn({ disabled = false }: { disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  async function handleGoogleClick() {
    setBusy(true);
    setUnavailable(false);
    try {
      if (!authService.isBackendConfigured()) throw new Error();
      const { url } = await authService.request<{ url: string }>('/api/v1/auth/google/login?inline=true', {
        cache: 'no-store', signal: AbortSignal.timeout(12000),
      });
      if (new URL(url).origin !== 'https://accounts.google.com') throw new Error();
      window.location.assign(url);
    } catch {
      setUnavailable(true);
      setBusy(false);
    }
  }

  return (
    <div className="w-full">
        <button
          type="button"
          onClick={handleGoogleClick}
          disabled={disabled || busy} aria-busy={busy}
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
          <span>{busy ? 'Connecting...' : 'Continue with Google'}</span>
        </button>
      {unavailable && <p role="alert" className="mt-3 rounded-lg p-3 text-center text-sm">
        Google sign-in is unavailable right now. Please use your username or email and password.
      </p>}
    </div>
  );
}
