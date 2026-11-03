import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ShieldAlert, CheckCircle2, RefreshCw, KeyRound } from 'lucide-react';

interface AdminCaptchaProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
  error?: string;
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
  const [code, setCode] = useState<string>(getSecureCode);
  const [inputVal, setInputVal] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const refreshCode = useCallback(() => {
    const newCode = getSecureCode();
    setCode(newCode);
    setInputVal('');
    setIsVerified(false);
    setFeedback(null);
    if (onExpire) onExpire();
  }, [onExpire]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !code) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Dark administrative slate canvas
    ctx.fillStyle = '#060d17';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Security pattern lines
    const colors = ['#1e293b', '#b45309', '#334155', '#78350f'];
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = colors[i % colors.length];
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.stroke();
    }

    // Distorted security characters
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

    // Noise dots
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(Math.random() * canvas.width, Math.random() * canvas.height, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [code]);

  useEffect(() => {
    draw();
  }, [draw]);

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

  return (
    <div className="w-full my-3 space-y-2 text-left">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <KeyRound className="w-3.5 h-3.5 text-amber-400" />
          <span>Security Verification Challenge</span>
          <span className="text-amber-400">*</span>
        </label>
        {isVerified && (
          <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Passed</span>
          </span>
        )}
      </div>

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

      {error && !isVerified && !feedback && (
        <p className="text-xs text-rose-400 flex items-center gap-1.5 mt-1">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
};

