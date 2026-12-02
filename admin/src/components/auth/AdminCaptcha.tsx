import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ShieldAlert, CheckCircle2, RefreshCw, KeyRound } from 'lucide-react';

interface AdminCaptchaProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
  error?: string;
}

interface TurnstileAPI {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: 'light' | 'dark' | 'auto';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    }
  ) => string;
  remove: (widgetId?: string) => void;
}

type TurnstileWindow = Window & { turnstile?: TurnstileAPI };

const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();
const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let adminTurnstilePromise: Promise<TurnstileAPI> | null = null;

function getTurnstileGlobal(): TurnstileAPI | undefined {
  return (window as TurnstileWindow).turnstile;
}

function loadTurnstileScript(): Promise<TurnstileAPI> {
  const existingApi = getTurnstileGlobal();
  if (existingApi) {
    return Promise.resolve(existingApi);
  }
  if (adminTurnstilePromise) {
    return adminTurnstilePromise;
  }

  adminTurnstilePromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-treda-turnstile="true"]');
    if (existing) {
      existing.addEventListener('load', () => {
        const api = getTurnstileGlobal();
        if (api) resolve(api);
        else reject(new Error('Cloudflare Turnstile failed to initialize.'));
      });
      existing.addEventListener('error', () => reject(new Error('Failed to load Cloudflare Turnstile script.')));
      return;
    }

    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.dataset.tredaTurnstile = 'true';
    script.onload = () => {
      const api = getTurnstileGlobal();
      if (api) resolve(api);
      else reject(new Error('Cloudflare Turnstile failed to initialize.'));
    };
    script.onerror = () => {
      adminTurnstilePromise = null;
      reject(new Error('Failed to load Cloudflare Turnstile script.'));
    };
    document.head.appendChild(script);
  });

  return adminTurnstilePromise;
}

const getSecureCode = (): string => {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let res = '';
  for (let i = 0; i < 5; i++) {
    res += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return res;
};

export const AdminCaptcha: React.FC<AdminCaptchaProps> = ({ onVerify, onExpire, error }) => {
  const useTurnstile = Boolean(TURNSTILE_SITE_KEY);
  const isProdMissingTurnstile = import.meta.env.PROD && !useTurnstile;

  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const [turnstileError, setTurnstileError] = useState<string | null>(null);

  const [code, setCode] = useState<string>(getSecureCode);
  const [inputVal, setInputVal] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const onVerifyRef = useRef(onVerify);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onVerifyRef.current = onVerify;
    onExpireRef.current = onExpire;
  }, [onVerify, onExpire]);

  useEffect(() => {
    if (!useTurnstile) return;
    let active = true;

    loadTurnstileScript()
      .then((api) => {
        if (!active || !turnstileContainerRef.current) return;
        turnstileWidgetIdRef.current = api.render(turnstileContainerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          theme: 'dark',
          callback: (token: string) => {
            setIsVerified(true);
            setTurnstileError(null);
            onVerifyRef.current(token);
          },
          'expired-callback': () => {
            setIsVerified(false);
            if (onExpireRef.current) onExpireRef.current();
          },
          'error-callback': () => {
            setIsVerified(false);
            setTurnstileError('Security verification encountered an error. Please retry.');
            if (onExpireRef.current) onExpireRef.current();
          },
        });
      })
      .catch((err) => {
        if (!active) return;
        setTurnstileError(err instanceof Error ? err.message : 'Unable to load security verification.');
      });

    return () => {
      active = false;
      const api = getTurnstileGlobal();
      if (turnstileWidgetIdRef.current && api) {
        try {
          api.remove(turnstileWidgetIdRef.current);
        } catch {
          // Ignore cleanup errors
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [useTurnstile]);

  const refreshCode = useCallback(() => {
    const newCode = getSecureCode();
    setCode(newCode);
    setInputVal('');
    setIsVerified(false);
    setFeedback(null);
    if (onExpireRef.current) onExpireRef.current();
  }, []);

  const draw = useCallback(() => {
    if (useTurnstile || isProdMissingTurnstile) return;
    const canvas = canvasRef.current;
    if (!canvas || !code) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#060d17';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const colors = ['#1e293b', '#b45309', '#334155', '#78350f'];
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = colors[i % colors.length];
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.stroke();
    }

    const letterColors = ['#f59e0b', '#fbbf24', '#fcd34d', '#fef3c7'];
    ctx.font = 'bold 24px monospace';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < code.length; i++) {
      ctx.save();
      const x = 20 + i * 26;
      const y = canvas.height / 2 + (Math.random() * 4 - 2);
      ctx.translate(x, y);
      ctx.rotate(((Math.random() - 0.5) * 24 * Math.PI) / 180);
      ctx.fillStyle = letterColors[i % letterColors.length];
      ctx.fillText(code[i], -9, 2);
      ctx.restore();
    }

    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(Math.random() * canvas.width, Math.random() * canvas.height, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [code, useTurnstile, isProdMissingTurnstile]);

  useEffect(() => {
    if (!useTurnstile && !isProdMissingTurnstile) {
      draw();
    }
  }, [draw, useTurnstile, isProdMissingTurnstile]);

  const checkInput = (val: string) => {
    const cleaned = val.trim().toUpperCase();
    if (cleaned === code.toUpperCase()) {
      setIsVerified(true);
      setFeedback(null);
      onVerify(`treda_admin_verified_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`);
    } else {
      setIsVerified(false);
      if (cleaned.length >= code.length) {
        setFeedback('Security challenge code does not match.');
      } else {
        setFeedback(null);
      }
      if (onExpire) onExpire();
    }
  };

  if (isProdMissingTurnstile) {
    return (
      <div className="w-full my-3 p-3.5 rounded-2xl border border-rose-700/70 bg-rose-950/20 text-xs text-rose-300 flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
        <span>
          Security verification is not configured for production (VITE_TURNSTILE_SITE_KEY is missing). Contact your administrator.
        </span>
      </div>
    );
  }

  return (
    <div className="w-full my-3 space-y-2 text-left">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5 text-amber-400" />
          <span>Security Verification {useTurnstile ? '(Turnstile)' : '(Dev Challenge)'}</span>
          <span className="text-amber-400">*</span>
        </label>
        {isVerified && (
          <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Passed</span>
          </span>
        )}
      </div>

      {useTurnstile ? (
        <div
          className={`p-3 rounded-2xl border transition-all duration-200 bg-slate-900/90 ${
            isVerified
              ? 'border-emerald-600/70 bg-emerald-950/20'
              : error || turnstileError
              ? 'border-rose-600/70 bg-rose-950/10'
              : 'border-slate-800'
          }`}
        >
          <div ref={turnstileContainerRef} className="min-h-[65px] flex items-center justify-center" />
          {turnstileError && (
            <p className="mt-2 text-xs text-rose-300 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{turnstileError}</span>
            </p>
          )}
        </div>
      ) : (
        <div
          className={`p-3.5 rounded-2xl border transition-all duration-200 bg-slate-900/90 ${
            isVerified
              ? 'border-emerald-600/70 bg-emerald-950/20'
              : error || feedback
              ? 'border-rose-600/70 bg-rose-950/10'
              : 'border-slate-800 hover:border-slate-700'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative rounded-xl overflow-hidden border border-slate-700 shadow-inner bg-[#060d17]">
                <canvas ref={canvasRef} width={155} height={44} className="block" />
              </div>

              <button
                type="button"
                onClick={refreshCode}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-amber-400 transition-colors cursor-pointer border border-slate-700"
                title="Generate new challenge"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 flex items-center gap-2">
              <input
                type="text"
                value={inputVal}
                onChange={(e) => {
                  const upper = e.target.value.toUpperCase();
                  setInputVal(upper);
                  checkInput(upper);
                }}
                disabled={isVerified}
                maxLength={6}
                placeholder="Enter 5-char code"
                className={`w-full px-3 py-2 rounded-xl text-center font-mono font-bold tracking-widest text-sm bg-slate-950 border transition-all uppercase placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-xs text-white focus:outline-none ${
                  isVerified
                    ? 'border-emerald-500 bg-emerald-950/40 text-emerald-300'
                    : 'border-slate-700 focus:border-amber-500 focus:ring-1 focus:ring-amber-500'
                }`}
              />

              {!isVerified ? (
                <button
                  type="button"
                  onClick={() => checkInput(inputVal)}
                  className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-bold transition-colors cursor-pointer shrink-0 shadow"
                >
                  Verify
                </button>
              ) : (
                <button
                  type="button"
                  onClick={refreshCode}
                  className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 text-xs font-medium cursor-pointer shrink-0"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {isVerified ? (
            <div className="mt-2.5 pt-2 border-t border-emerald-900/40 flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Administrator security challenge verified successfully.</span>
            </div>
          ) : feedback ? (
            <div className="mt-2.5 pt-2 border-t border-rose-900/40 flex items-center gap-1.5 text-xs text-rose-300">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{feedback}</span>
            </div>
          ) : null}
        </div>
      )}

      {error && !isVerified && !feedback && !turnstileError && (
        <p className="text-xs text-rose-400 flex items-center gap-1.5 mt-1">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
};
