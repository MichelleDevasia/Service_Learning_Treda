export interface VideoWatchPolicyState {
  mandatoryFullVideoWatch: boolean;
  updatedAt: string | null;
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const CSRF_COOKIE_NAME = 'treda_csrf_token';

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function validated(data: VideoWatchPolicyState) {
  if (typeof data?.mandatoryFullVideoWatch !== 'boolean') throw new Error('Invalid playback policy.');
  return data;
}

export async function fetchVideoWatchPolicy(): Promise<VideoWatchPolicyState> {
  if (!API_BASE_URL) {
    return { mandatoryFullVideoWatch: true, updatedAt: null };
  }
  const response = await fetch(
    `${API_BASE_URL}/api/v1/portal-settings/video-watch-policy`,
    { credentials: 'include', cache: 'no-store' },
  );
  if (!response.ok) {
    throw new Error(`Failed to load video watch policy (status ${response.status}).`);
  }
  const data = (await response.json()) as VideoWatchPolicyState;
  return validated(data);
}

export async function updateVideoWatchPolicy(
  mandatoryFullVideoWatch: boolean,
): Promise<VideoWatchPolicyState> {
  if (!API_BASE_URL) {
    throw new Error('Backend connection required.');
  }
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const csrf = readCookie(CSRF_COOKIE_NAME);
  if (csrf) {
    headers['X-CSRF-Token'] = csrf;
  }
  const response = await fetch(
    `${API_BASE_URL}/api/v1/admin/portal-settings/video-watch-policy`,
    {
      method: 'PUT',
      headers,
      credentials: 'include',
      body: JSON.stringify({ mandatoryFullVideoWatch }),
    },
  );
  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as { detail?: string };
    throw new Error(
      err.detail || `Failed to update video watch policy (status ${response.status}).`,
    );
  }
  const data = (await response.json()) as VideoWatchPolicyState;
  return validated(data);
}

