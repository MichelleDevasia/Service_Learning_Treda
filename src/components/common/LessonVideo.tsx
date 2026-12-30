import { useRef, useState, type RefObject, type VideoHTMLAttributes } from 'react';

interface Props extends VideoHTMLAttributes<HTMLVideoElement> {
  element?: RefObject<HTMLVideoElement | null>;
  allowForwardSeek?: boolean;
  watchedUntil?: number;
  resume?: number;
}

// Native controls preserve mobile fullscreen, keyboard operation and captions.
// Guard the media element itself, including seeks from OS media controls.
export default function LessonVideo({
  element, allowForwardSeek, watchedUntil = 0, resume = 0, ...props
}: Props) {
  const own = useRef<HTMLVideoElement>(null);
  const video = element ?? own;
  const frontier = useRef(watchedUntil);
  const [speed, setSpeed] = useState(1);
  const [blocked, setBlocked] = useState(false);

  function guard(el: HTMLVideoElement) {
    if (allowForwardSeek) return;
    // Only continuous playback extends the allowed range. A timeupdate
    // after a native seek may already contain the untrusted destination.
    const played = el.played;
    for (let i = 0; i < played.length; i++) {
      if (played.start(i) <= frontier.current + 0.05) {
        frontier.current = Math.max(frontier.current, played.end(i));
      }
    }
    if (el.currentTime > frontier.current + 0.05) {
      el.currentTime = frontier.current;
      setBlocked(true);
    }
  }

  return (
    <div className="relative w-full h-full bg-black">
      <video {...props} ref={video} controls playsInline preload="metadata"
        controlsList="nodownload noplaybackrate" className="h-full w-full"
        onLoadedMetadata={({ currentTarget: el }) => {
          if (resume > 0 && resume < el.duration) el.currentTime = resume;
        }}
        onSeeking={({ currentTarget }) => guard(currentTarget)}
        onRateChange={({ currentTarget: el }) => {
          const rate = Math.max(0.5, Math.min(2, el.playbackRate));
          if (el.playbackRate !== rate) el.playbackRate = rate;
          setSpeed(rate);
        }}
        onTimeUpdate={event => {
          const el = event.currentTarget;
          if (el.seeking) return;
          if (blocked && !el.paused && el.currentTime > frontier.current + 0.8) setBlocked(false);
          props.onTimeUpdate?.(event);
        }}
      />
      <select aria-label="Playback speed" value={speed}
        onChange={e => { if (video.current) video.current.playbackRate = Number(e.target.value); }}
        className="absolute right-2 top-2 rounded-lg border border-white/20 bg-slate-950/90 px-2 py-2 text-xs font-semibold text-white focus:ring-2 focus:ring-teal-400">
        {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(rate =>
          <option key={rate} value={rate}>{rate}&times;</option>)}
      </select>
      {blocked && <span role="status" className="pointer-events-none absolute top-2 left-2 right-24 w-fit rounded-lg bg-slate-950/90 p-2 text-xs text-amber-200">
        Forward skipping into unwatched sections is disabled.
      </span>}
    </div>
  );
}
