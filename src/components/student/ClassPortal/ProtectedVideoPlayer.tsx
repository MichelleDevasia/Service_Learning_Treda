import { useVerifiedVideoPlayback } from '../../../hooks/useVerifiedVideoPlayback';
import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlaybackRate: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onPlaybackRateChange?: (event: { target: YTPlayerInstance }) => void;
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: {
          data: number;
          target: YTPlayerInstance;
        }) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTGlobal> | null = null;

function loadYouTubeIframeApi(): Promise<YTGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTGlobal>((resolve) => {
    const previousCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (previousCallback) previousCallback();
      if (window.YT) resolve(window.YT);
    };
    const existing = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

function extractYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === 'youtu.be') {
      return parsed.pathname.replace('/', '') || null;
    }
    if (/(^|\.)youtube(-nocookie)?\.com$/.test(parsed.hostname)) {
      if (parsed.pathname.startsWith('/embed/')) {
        return parsed.pathname.split('/embed/')[1]?.split('/')[0] || null;
      }
      return parsed.searchParams.get('v');
    }
    return null;
  } catch {
    return null;
  }
}

function isDirectVideoFile(url: string): boolean {
  const lower = url.toLowerCase().split('?')[0];
  return (
    lower.endsWith('.mp4') ||
    lower.endsWith('.webm') ||
    lower.endsWith('.ogg') ||
    lower.endsWith('.mov') ||
    url.startsWith('blob:')
  );
}

function formatSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '00:00';
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface ProtectedVideoPlayerProps {
  videoId: string;
  title: string;
  videoUrl: string;
  endpoint?: string;
  version?: number;
  native?: boolean;
  mandatoryWatchEnabled: boolean;
  isCompleted: boolean;
  onCompleted: (videoId: string) => void;
}

export const ProtectedVideoPlayer: React.FC<ProtectedVideoPlayerProps> = ({
  videoId,
  title,
  videoUrl: source, endpoint, version, native,
  mandatoryWatchEnabled,
  isCompleted,
  onCompleted,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);

  const maxWatchedRef = useRef<number>(0);
  const { session, verified, done, warning, retry, handler } = useVerifiedVideoPlayback(
    endpoint, mandatoryWatchEnabled, isCompleted, () => onCompleted(videoId), version,
  );
  const path = session?.playbackUrl || source;
  const local = path.startsWith('/api/');
  const videoUrl = local ? (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '') + path : path;

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const maxWatchedTime = verified;
  const [duration, setDuration] = useState(0);
  const [seekWarning, setSeekWarning] = useState<string | null>(null);

  const restrictSeeking = mandatoryWatchEnabled && !done;
  const youtubeId = extractYouTubeId(videoUrl);
  const isHtml5 = native || local || isDirectVideoFile(videoUrl);
  useEffect(() => {
    const pauseHidden = () => {
      // Keep playback and reported visibility in sync.
      if (!document.hidden || !restrictSeeking) return;
      htmlVideoRef.current?.pause();
      ytPlayerRef.current?.pauseVideo?.();
    };
    document.addEventListener('visibilitychange', pauseHidden);
    return () => document.removeEventListener('visibilitychange', pauseHidden);
  }, [restrictSeeking]);

  useEffect(() => { maxWatchedRef.current = verified; }, [verified]);

  const showBlockedSeekWarning = () => setSeekWarning('Watch this section before seeking ahead.');

  const report = (event: Parameters<typeof handler.current>[0], el: HTMLVideoElement) => {
    handler.current(event, {
      position: el.currentTime, duration: el.duration, rate: el.playbackRate,
      seek: time => { el.currentTime = time; },
    });
  };

  // YouTube IFrame API setup when mandatory watching is active
  useEffect(() => {
    if (!youtubeId || !session || !ytHostRef.current) return;
    let running = false;
    const sample = (player: YTPlayerInstance, event: Parameters<typeof handler.current>[0]) => {
      const position = player.getCurrentTime() || 0;
      const total = player.getDuration() || 0;
      setCurrentTime(position);
      setDuration(total);
      handler.current(event, {
        position,
        duration: total,
        rate: player.getPlaybackRate() || 1,
        seek: time => player.seekTo(time, true),
      });
    };

    let cancelled = false;
    let pollId: number | null = null;

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !ytHostRef.current || !session) return;
        ytHostRef.current.innerHTML = '';
        const mountNode = document.createElement('div');
        ytHostRef.current.appendChild(mountNode);

        const player = new YT.Player(mountNode, {
          videoId: youtubeId,
          playerVars: {
            controls: 1,
            disablekb: 0,
            modestbranding: 1,
            rel: 0,
            fs: 1,
            iv_load_policy: 3,
          },
          events: {
            onPlaybackRateChange: ev => { if (!cancelled) sample(ev.target, 'rate'); },
            onReady: (ev) => {
              if (cancelled) return;
              const d = ev.target.getDuration() || 0;
              setDuration(d);
              const resume = session.progress.lastPositionSeconds;
              if (resume > 0 && !session.progress.isCompleted) ev.target.seekTo(resume, true);
            },
            onStateChange: (ev) => {
              if (cancelled) return;
              const endedState = YT.PlayerState?.ENDED ?? 0;
              const playingState = YT.PlayerState?.PLAYING ?? 1;
              const wasPlaying = running;
              running = ev.data === playingState;
              setIsPlaying(running);
              if (ev.data === endedState) sample(ev.target, 'ended');
              else if (running) sample(ev.target, 'play');
              else if (wasPlaying) sample(ev.target, 'pause');
            },
          },
        });

        ytPlayerRef.current = player;

        pollId = window.setInterval(() => {
          if (ytPlayerRef.current && running) sample(ytPlayerRef.current, 'tick');
        }, 250);
      })
      .catch(() => {
        if (!cancelled) setSeekWarning('YouTube playback is unavailable.');
      });

    return () => {
      cancelled = true;
      if (pollId !== null) window.clearInterval(pollId);
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
    };
  }, [youtubeId, session, handler]);

  const handleTogglePlay = () => {
    if (youtubeId && ytPlayerRef.current) {
      if (isPlaying) {
        ytPlayerRef.current.pauseVideo();
      } else {
        ytPlayerRef.current.playVideo();
      }
      return;
    }
    if (htmlVideoRef.current) {
      if (htmlVideoRef.current.paused) {
        void htmlVideoRef.current.play();
      } else {
        htmlVideoRef.current.pause();
      }
    }
  };

  const handleReplay = () => {
    if (youtubeId && ytPlayerRef.current) {
      ytPlayerRef.current.seekTo(0, true);
      ytPlayerRef.current.playVideo();
      setCurrentTime(0);
      return;
    }
    if (htmlVideoRef.current) {
      htmlVideoRef.current.currentTime = 0;
      void htmlVideoRef.current.play();
      setCurrentTime(0);
    }
  };

  const handleSeekBackward = () => {
    const target = Math.max(0, currentTime - 10);
    if (youtubeId && ytPlayerRef.current) {
      ytPlayerRef.current.seekTo(target, true);
      setCurrentTime(target);
      return;
    }
    if (htmlVideoRef.current) {
      htmlVideoRef.current.currentTime = target;
      setCurrentTime(target);
    }
  };

  const handleProgressBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const requestedTime = ratio * duration;

    if (restrictSeeking && requestedTime > maxWatchedRef.current) {
      showBlockedSeekWarning();
      return;
    }

    if (youtubeId && ytPlayerRef.current) {
      ytPlayerRef.current.seekTo(requestedTime, true);
      setCurrentTime(requestedTime);
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.currentTime = requestedTime;
      setCurrentTime(requestedTime);
    }
  };

  const handleToggleMute = () => {
    if (youtubeId && ytPlayerRef.current) {
      if (ytPlayerRef.current.isMuted()) {
        ytPlayerRef.current.unMute();
        setIsMuted(false);
      } else {
        ytPlayerRef.current.mute();
        setIsMuted(true);
      }
      return;
    }
    if (htmlVideoRef.current) {
      htmlVideoRef.current.muted = !htmlVideoRef.current.muted;
      setIsMuted(htmlVideoRef.current.muted);
    }
  };

  const handleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void containerRef.current.requestFullscreen?.();
    }
  };

  const percent = done ? 100 : duration > 0 ? Math.min(99, Math.floor(100 * verified / duration)) : 0;
  const notice = (
    <div className="flex flex-wrap gap-2 items-center text-xs text-slate-300" role="status">
      {done ? <><CheckCircle2 size={16} /> Completed</> : restrictSeeking ?
        <span>Full watch required · {percent}% watched · {formatSeconds(verified)}</span> : 'Free seeking enabled'}
      {warning && <><span>{warning}</span><button type="button" className="underline" onClick={retry}>Retry</button></>}
    </div>
  );
  if (!session) return warning ? notice : <p role="status">Loading video…</p>;
  if (!youtubeId && isHtml5) return (
    <div className="space-y-2">
      <video
        ref={htmlVideoRef} controls playsInline controlsList="nodownload" preload="metadata"
        crossOrigin={local ? 'use-credentials' : undefined}
        className="aspect-video w-full rounded-2xl bg-black" src={videoUrl} title={title}
        onLoadedMetadata={({currentTarget: el}) => {
          setDuration(el.duration);
          const resume = session.progress.lastPositionSeconds;
          if (!done && resume > 0) el.currentTime = resume < el.duration ? resume : Math.max(0, el.duration - 1);
        }}
        onPlaying={e => report('play', e.currentTarget)}
        onPlay={e => { if (document.hidden && restrictSeeking) e.currentTarget.pause(); }}
        onTimeUpdate={({currentTarget: el}) => {
          if (!el.seeking && !el.paused && !el.ended) report('tick', el);
        }}
        onSeeking={e => report('seek', e.currentTarget)}
        onCanPlay={() => setSeekWarning(null)}
        onSeeked={e => report('seek', e.currentTarget)}
        onRateChange={e => report('rate', e.currentTarget)}
        onWaiting={e => { if (!e.currentTarget.seeking && !e.currentTarget.ended) report('pause', e.currentTarget); }}
        onPause={e => { if (!e.currentTarget.ended && !e.currentTarget.seeking) report('pause', e.currentTarget); }}
        onEnded={e => report('ended', e.currentTarget)}
        onError={() => setSeekWarning('Unable to play this video in this browser.')}
      />
      <progress aria-label="Verified video coverage" className="block w-full h-2" value={percent} max={100} />
      {notice}
      {seekWarning && <p role="alert">{seekWarning}</p>}
    </div>
  );
  if (!youtubeId && restrictSeeking) return <p role="alert">This video provider cannot verify playback. Contact your course administrator.</p>;
  const watchedPct = duration > 0 ? Math.min(100, (maxWatchedTime / duration) * 100) : 0;
  const currentPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div ref={containerRef} className="space-y-2">
      <div className="relative aspect-video rounded-2xl bg-black border border-slate-800 overflow-hidden shadow-2xl">
        {youtubeId ? (
          <>
            <div ref={ytHostRef} className="w-full h-full [&>div]:w-full [&>div]:h-full [&_iframe]:w-full [&_iframe]:h-full" />
          </>
        ) : (
          <iframe
            src={videoUrl}
            title={title}
            className="w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        )}
      </div>

      {notice}
      {/* Custom Mandatory-Watch Control Bar */}
      {youtubeId && restrictSeeking && (
        <div className="p-3.5 rounded-2xl bg-white border border-[#E3DBD0] shadow-sm space-y-2.5">
          {/* Interactive Progress Bar (Backward seek allowed, forward seek locked) */}
          <div
            onClick={handleProgressBarClick}
            className="relative h-2 w-full rounded-full bg-[#E8E2D9] cursor-pointer overflow-hidden"
            title="You can replay or seek backward. Forward seeking is locked."
          >
            <div
              className="absolute inset-y-0 left-0 bg-[#17645F]/25 rounded-full"
              style={{ width: `${watchedPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-[#17645F] rounded-full transition-all"
              style={{ width: `${currentPct}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer shadow-xs"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                type="button"
                onClick={handleSeekBackward}
                className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#F3EEE8] border border-[#E3DBD0] text-[#162927] font-medium cursor-pointer"
                title="Rewind 10 seconds"
              >
                -10s
              </button>

              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#F3EEE8] border border-[#E3DBD0] text-[#162927] font-medium cursor-pointer"
                title="Replay from beginning"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#17645F]" />
                <span>Replay</span>
              </button>

              <span className="font-mono text-[11px] text-[#566B68] ml-1">
                {formatSeconds(currentTime)} / {formatSeconds(duration)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFF1ED] border border-[#FF6845]/35 text-[11px] font-semibold text-[var(--sp-coral-dark)]">
                <Lock className="w-3 h-3" />
                <span>Full watch required</span>
              </span>

              <button
                type="button"
                onClick={handleToggleMute}
                className="p-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#F3EEE8] border border-[#E3DBD0] text-[#17645F] cursor-pointer"
                title={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={handleFullscreen}
                className="p-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#F3EEE8] border border-[#E3DBD0] text-[#17645F] cursor-pointer"
                title="Toggle Fullscreen"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {seekWarning && (
            <p className="text-[11px] text-[var(--sp-coral-dark)] font-semibold">
              {seekWarning}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
