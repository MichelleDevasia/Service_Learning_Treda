import React, { useEffect, useState } from 'react';
import { Lock, PlayCircle, ShieldCheck, Unlock } from 'lucide-react';
import {
  fetchVideoWatchPolicy,
  updateVideoWatchPolicy,
} from '../../../../src/services/videoPolicyService';

export const VideoWatchPolicyCard: React.FC = () => {
  const [mandatoryWatch, setMandatoryWatch] = useState<boolean>(
    true,
  );
  const [updatedAt, setUpdatedAt] = useState<string | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [hasPolicy, setHasPolicy] = useState(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    fetchVideoWatchPolicy()
      .then((res) => {
        if (!mounted) return;
        setHasPolicy(true);
        setMandatoryWatch(res.mandatoryFullVideoWatch);
        setUpdatedAt(res.updatedAt);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(
          err instanceof Error ? err.message : 'Failed to load video policy.',
        );
      })
      .finally(() => {
        if (mounted) setIsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleToggle = async () => {
    const nextValue = !mandatoryWatch;
    setIsSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await updateVideoWatchPolicy(nextValue);
      setMandatoryWatch(updated.mandatoryFullVideoWatch);
      setUpdatedAt(updated.updatedAt);
      setStatusMessage(
        updated.mandatoryFullVideoWatch
          ? 'Mandatory full-video watching is now ENABLED for students.'
          : 'Mandatory full-video watching is now DISABLED. Students may skip videos.',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save video watch policy.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 text-left">
      {!import.meta.env.VITE_API_BASE_URL && <p role="status">Connect the backend to manage this platform-wide setting.</p>}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <PlayCircle className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm sm:text-base font-bold text-white">
              Mandatory Full Video Watching
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                mandatoryWatch
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              {isLoading ? 'Loading' : error ? 'Check setting' : mandatoryWatch ? 'Mandatory Watch ON' : 'Skip Allowed'}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Require students to watch the entire learning video before proceeding to the next section.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-label="Mandatory Full Video Watching"
          aria-checked={mandatoryWatch}
          disabled={!hasPolicy || isLoading || isSaving || !import.meta.env.VITE_API_BASE_URL}
          onClick={() => void handleToggle()}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0 ${
            mandatoryWatch
              ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500 shadow'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
          }`}
        >
          {mandatoryWatch ? (
            <Lock className="w-3.5 h-3.5" />
          ) : (
            <Unlock className="w-3.5 h-3.5" />
          )}
          <span>
            {isSaving
              ? 'Saving...'
              : mandatoryWatch
              ? 'Mandatory Watching: Enabled'
              : 'Mandatory Watching: Disabled'}
          </span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-700/50 text-xs text-rose-300">
          {error}
        </div>
      )}

      {statusMessage && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-950/40 border border-emerald-700/50 text-xs text-emerald-300">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {updatedAt && (
        <div className="text-[11px] text-slate-500">
          Last updated: {new Date(updatedAt).toLocaleString()}
        </div>
      )}
    </div>
  );
};
