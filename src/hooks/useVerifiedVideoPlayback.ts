import { useEffect, useRef, useState } from 'react';
import { authService } from '../services/authService';

type Progress = {
  videoVersion?: number;
  durationSeconds?: number;
  lastPositionSeconds: number;
  maxWatchedSeconds: number;
  isCompleted: boolean;
  seekRejected?: boolean;
};
type Start = { sessionId: string; progress: Progress; playbackUrl?: string; durationSeconds?: number; videoVersion?: number };
type Event = 'play' | 'tick' | 'seek' | 'rate' | 'pause' | 'ended';
type Sample = { position: number; duration: number; rate: number; seek: (time: number) => void };

export function useVerifiedVideoPlayback(
  endpoint: string | undefined, mandatory: boolean, completed: boolean,
  onComplete: () => void, version?: number,
) {
  const [session, setSession] = useState<Start | null>(null);
  const [warning, setWarning] = useState('');
  const [verified, setVerified] = useState(0);
  const initiallyDone = useRef(!endpoint && completed);
  const [done, setDone] = useState(!endpoint && completed);
  const [attempt, setAttempt] = useState(0);
  const callback = useRef(onComplete);
  const restricted = useRef(mandatory && !completed);
  const handler = useRef<(event: Event, sample: Sample) => void>(() => {});
  useEffect(() => {
    callback.current = onComplete;
    restricted.current = mandatory && !done;
  }, [mandatory, done, onComplete]);

  useEffect(() => {
    let live = true;
    let id = '';
    let queue = Promise.resolve();
    let pendingSeek: { sequence: number } | undefined;
    let sequence = 0;
    let frontier = 0;
    let previous = 0;
    let timestamp = 0;
    let lastSent = 0;
    let playing = false;
    let visible = !document.hidden;
    let latest: Sample | undefined;
    let confirmed = initiallyDone.current;
    const close = () => authService.request(endpoint + '/session/' + id + '/end', { method: 'POST' });

    function finish() {
      if (!live || confirmed) return;
      confirmed = true;
      restricted.current = false;
      setDone(true);
      setWarning('');
      callback.current();
    }

    function save(event: Event, sample: Sample, eligible: boolean) {
      if (!id || confirmed) return;
      const payload = {
        sequence: ++sequence, event, currentPositionSeconds: sample.position,
        mediaDuration: sample.duration > 0 && Number.isFinite(sample.duration) ? sample.duration : undefined,
        playbackRate: sample.rate, isPlaying: eligible, isTabVisible: visible,
      };
      const group = event === 'seek' ? (pendingSeek ??= { sequence }) : undefined;
      if (group) group.sequence = sequence;
      else pendingSeek = undefined;
      lastSent = performance.now();
      queue = queue.then(async () => {
        // Coalesce consecutive drag updates waiting behind a network request.
        if (group && group.sequence !== payload.sequence) return;
        try {
          const progress = await authService.request<Progress>(endpoint + '/session/' + id + '/progress', {
            method: 'POST', body: JSON.stringify(payload),
          });
          if (!live) return;
          if (progress.isCompleted) finish();
          else if (progress.seekRejected) {
            frontier = previous = progress.maxWatchedSeconds;
            setVerified(frontier);
            sample.seek(frontier);
            setWarning('Resume from the last verified position.');
          } else if (event === 'ended') {
            setWarning('Completion could not be verified. Check the video duration or replay the missing portion.');
          }
        } catch {
          if (live) setWarning('Progress could not be saved. Reconnect and retry to resume verified playback.');
        }
      });
    }

    function samplePlayback(event: Event, sample: Sample) {
      if (!live || confirmed) return;
      const now = performance.now();
      const { position, duration, rate, seek } = sample;
      if (event === 'play' && !playing && position >= previous && position - previous < 0.25) {
        playing = true;
        timestamp = now;
        latest = { ...sample, position: previous };
        save('play', latest, false);
        return;
      }
      const delta = position - previous;
      const elapsed = (now - timestamp) / 1000;
      const advancing = playing && event !== 'seek' && event !== 'play' &&
        delta >= 0 && delta <= elapsed * (latest?.rate || rate) + 0.25;
      if (advancing && previous <= frontier + 0.005 && position > frontier) {
        frontier = position;
        setVerified(frontier);
      }
      if (restricted.current && position > frontier + (event === 'seek' ? 0 : 0.005)) {
        setWarning('Watch this section before seeking ahead.');
        seek(frontier);
        return;
      }
      if (event === 'seek' && latest && latest.position === position) return;
      if (event === 'seek' && latest && playing && latest.position !== position) save('tick', latest, true);
      if (event === 'tick' && !advancing && position !== previous) event = 'seek';
      previous = position;
      timestamp = now;
      latest = sample;
      if (event === 'play') playing = true;
      if (event === 'pause' || event === 'ended') playing = false;
      if (event !== 'tick' || now - lastSent >= 5000) save(event, sample, advancing);
      if (!endpoint && event === 'ended' && advancing && duration > 0 &&
          Math.abs(position - duration) < 0.05 && frontier >= duration - 0.05) finish();
    }

    async function start() {
      setSession(null);
      setWarning('');
      try {
        const result = endpoint ? await authService.request<Start>(endpoint + '/session/start', { method: 'POST' }) :
          { sessionId: '', progress: { lastPositionSeconds: 0, maxWatchedSeconds: 0, isCompleted: initiallyDone.current } };
        id = result.sessionId;
        if (!live) {
          if (id) await close();
          return;
        }
        if (version && (result.videoVersion ?? result.progress.videoVersion) !== version) throw new Error('Video changed');
        frontier = result.progress.maxWatchedSeconds;
        previous = result.progress.lastPositionSeconds;
        setVerified(frontier);
        if (endpoint && !result.progress.isCompleted && !(result.durationSeconds || result.progress.durationSeconds)) {
          setWarning('The video duration is missing. Ask the course administrator to configure it before completion.');
        }
        if (result.progress.isCompleted) finish();
        else if (restricted.current) previous = Math.min(previous, frontier);
        handler.current = samplePlayback;
        setSession(result);
      } catch {
        if (live) setWarning('Unable to start this playback session. Reload the lesson or retry.');
      }
    }
    const flush = () => {
      if (confirmed) return;
      if (latest && playing) save('tick', latest, true);
    };
    const visibilityChanged = () => {
      if (document.hidden) flush();
      visible = !document.hidden;
    };
    // Defer the POST until after React's development mount/cleanup cycle.
    void Promise.resolve().then(() => { if (live) return start(); });
    document.addEventListener('visibilitychange', visibilityChanged);
    window.addEventListener('pagehide', flush);
    return () => {
      live = false;
      handler.current = () => {};
      document.removeEventListener('visibilitychange', visibilityChanged);
      window.removeEventListener('pagehide', flush);
      flush();
      if (id) void queue.then(close).catch(() => undefined);
    };
  }, [endpoint, attempt, version]);

  return { session, verified, done, warning, retry: () => setAttempt(n => n + 1), handler };
}
