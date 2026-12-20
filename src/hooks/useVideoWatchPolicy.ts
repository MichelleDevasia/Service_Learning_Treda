import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchVideoWatchPolicy } from '../services/videoPolicyService';

export function useVideoWatchPolicy(scope: string) {
  const requestId = useRef(0);
  const [loadedScope, setLoadedScope] = useState('');
  const [mandatoryWatchEnabled, setMandatoryWatchEnabled] = useState(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const policy = await fetchVideoWatchPolicy();
      if (id !== requestId.current) return;
      setError(null);
      setLoadedScope(scope);
      setMandatoryWatchEnabled(policy.mandatoryFullVideoWatch);
    } catch (err) {
      if (id !== requestId.current) return;
      setMandatoryWatchEnabled(true);
      setError(
        err instanceof Error ? err.message : 'Unable to load video policy.',
      );
    } finally {
      if (id === requestId.current) setIsLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0);
    const handleFocus = () => void refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30000);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      window.removeEventListener('focus', handleFocus);
    };
  }, [refresh, scope]);

  return { mandatoryWatchEnabled: loadedScope !== scope || isLoading || !!error || mandatoryWatchEnabled, isLoading, error, refresh };
}
