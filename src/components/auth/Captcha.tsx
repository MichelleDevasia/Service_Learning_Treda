import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ShieldCheck, RefreshCw, CheckCircle2, ShieldAlert } from 'lucide-react';

interface CaptchaProps {
  onVerify: (token: string) => void;
  onExpire?: () => void;
  error?: string;
}

const getRandomCaptchaCode = (): string => {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
};

export const Captcha: React.FC<CaptchaProps> = ({ onVerify, onExpire, error }) => {
  const [captchaCode, setCaptchaCode] = useState<string>(getRandomCaptchaCode);
  const [userInput, setUserInput] = useState('');
  const [isVerified, setIsVerified] = useState(false);
  const [inputFeedback, setInputFeedback] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const generateNewChallenge = useCallback(() => {
    const newCode = getRandomCaptchaCode();
    setCaptchaCode(newCode);
    setUserInput('');
    setIsVerified(false);
    setInputFeedback(null);
    if (onExpire) onExpire();
  }, [onExpire]);

  // Draw security distorted code on canvas
  const drawCaptcha = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !captchaCode) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Deep slate background
    ctx.fillStyle = '#09131a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Security background pattern lines
    const lineColors = ['#1e293b', '#065f46', '#334155', '#047857'];
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = lineColors[i % lineColors.length];
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
      ctx.stroke();
    }

    // High contrast letter rendering
    const letterColors = ['#10b981', '#34d399', '#6ee7b7', '#a7f3d0'];
    ctx.font = 'bold 24px monospace';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < captchaCode.length; i++) {
      ctx.save();
      const x = 20 + i * 26;
      const y = canvas.height / 2 + (Math.random() * 4 - 2);
      ctx.translate(x, y);
      ctx.rotate(((Math.random() - 0.5) * 22 * Math.PI) / 180);
      ctx.fillStyle = letterColors[i % letterColors.length];
      ctx.fillText(captchaCode[i], -9, 2);
      ctx.restore();
    }

    // Security noise dots
    for (let i = 0; i < 25; i++) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.beginPath();
      ctx.arc(Math.random() * canvas.width, Math.random() * canvas.height, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [captchaCode]);

  useEffect(() => {
    if (captchaCode) {
      drawCaptcha();
    }
  }, [captchaCode, drawCaptcha]);

  const verifyInput = (val: string) => {
    const cleaned = val.trim().toUpperCase();
    if (cleaned === captchaCode.toUpperCase()) {
      setIsVerified(true);
      setInputFeedback(null);
      const token = `treda_verified_token_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      onVerify(token);
    } else {
      setIsVerified(false);
      if (cleaned.length >= captchaCode.length) {
        setInputFeedback('Code does not match. Try again or refresh.');
      } else {
        setInputFeedback(null);
      }
      if (onExpire) onExpire();
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.toUpperCase();
    setUserInput(val);
    verifyInput(val);
  };

  const handleVerifyButtonClick = (e: React.MouseEvent) => {
    e.preventDefault();
    verifyInput(userInput);
    if (userInput.trim().toUpperCase() !== captchaCode.toUpperCase()) {
      setInputFeedback('Incorrect CAPTCHA code. Please re-enter.');
    }
  };

  return (
    <div className="w-full my-3 space-y-2 text-left">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Security Verification (CAPTCHA)</span>
          <span className="text-emerald-400">*</span>
        </label>
        {isVerified && (
          <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Verified</span>
          </span>
        )}
      </div>

      {/* CAPTCHA Display & Input Container */}
      <div
        className={`p-3.5 rounded-2xl border transition-all duration-200 bg-slate-900/90 ${
          isVerified
            ? 'border-emerald-600/70 bg-emerald-950/20 shadow-sm'
            : error || inputFeedback
            ? 'border-rose-600/70 bg-rose-950/10'
            : 'border-slate-800 hover:border-slate-700'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Captcha Canvas & Refresh */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative rounded-xl overflow-hidden border border-slate-700 shadow-inner bg-[#09131a]">
              <canvas
                ref={canvasRef}
                width={155}
                height={44}
                className="block"
                aria-label={`Security code challenge`}
              />
            </div>

            <button
              type="button"
              onClick={generateNewChallenge}
              className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-emerald-400 transition-colors cursor-pointer border border-slate-700"
              title="Generate new CAPTCHA code"
              aria-label="Generate new security code"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {/* User Input & Action */}
          <div className="flex-1 flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={userInput}
                onChange={handleInputChange}
                disabled={isVerified}
                maxLength={6}
                placeholder="Enter 5-character code"
                className={`w-full px-3 py-2 rounded-xl text-center font-mono font-bold tracking-widest text-sm bg-slate-950 border transition-all uppercase placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-xs text-white focus:outline-none ${
                  isVerified
                    ? 'border-emerald-500 bg-emerald-950/40 text-emerald-300'
                    : 'border-slate-700 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500'
                }`}
              />
            </div>

            {!isVerified ? (
              <button
                type="button"
                onClick={handleVerifyButtonClick}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer shadow shrink-0"
              >
                Verify
              </button>
            ) : (
              <button
                type="button"
                onClick={generateNewChallenge}
                className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 text-xs font-medium cursor-pointer shrink-0"
                title="Change or re-verify"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Verification Success / Error feedback message */}
        {isVerified ? (
          <div className="mt-2.5 pt-2 border-t border-emerald-900/40 flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Security challenge completed successfully. You may now sign in.</span>
          </div>
        ) : inputFeedback ? (
          <div className="mt-2.5 pt-2 border-t border-rose-900/40 flex items-center gap-1.5 text-xs text-rose-300">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{inputFeedback}</span>
          </div>
        ) : null}
      </div>

      {/* Parent Validation Error */}
      {error && !isVerified && !inputFeedback && (
        <p className="text-xs text-rose-400 flex items-center gap-1.5 mt-1">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
};
