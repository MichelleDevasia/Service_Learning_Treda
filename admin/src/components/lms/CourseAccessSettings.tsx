import { useState } from 'react';
import { adminAuthService } from '../../services/adminAuthService';
import { bookingInputTime, bookingZone } from '../../../../src/types/booking';

export interface AccessPolicy {
  accessEndsAt?: string | null;
  accessDays?: number | null;
}

export function CourseAccessSettings({ courseId, policy, onSaved }: {
  courseId: string; policy: AccessPolicy; onSaved: (policy: AccessPolicy) => void;
}) {
  const [mode, setMode] = useState(policy.accessEndsAt ? 'fixed' : policy.accessDays ? 'relative' : 'unlimited');
  const [closing, setClosing] = useState(policy.accessEndsAt ? bookingInputTime(policy.accessEndsAt) : '');
  const [days, setDays] = useState(policy.accessDays?.toString() || '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const field = 'mt-1 block w-full rounded-lg border border-slate-600 bg-slate-900 p-2 text-white';

  async function save() {
    setMessage('');
    setError('');
    setBusy(true);
    try {
      const accessEndsAt = mode === 'fixed' ? new Date(closing).toISOString() : null;
      const accessDays = mode === 'relative' ? Number(days) : null;
      const saved = await adminAuthService.request<AccessPolicy>('/api/v1/admin/courses/' + courseId, {
        method: 'PATCH', body: JSON.stringify({ accessEndsAt, accessDays }),
      });
      onSaved(saved);
      setMessage('Course access policy saved.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save the access policy.'); }
    finally { setBusy(false); }
  }

  return (
    <form className="space-y-3" onSubmit={event => { event.preventDefault(); void save(); }}>
      <label className="block text-sm text-slate-200">Access policy
        <select className={field} value={mode} disabled={busy} onChange={event => setMode(event.target.value)}>
          <option value="unlimited">No expiry</option>
          <option value="fixed">Fixed closing date</option>
          <option value="relative">Days from first enrolment</option>
        </select>
      </label>
      {mode === 'fixed' && <label className="block text-sm text-slate-200">Closing date and time ({bookingZone})
        <input className={field} type="datetime-local" required value={closing} disabled={busy} onChange={e => setClosing(e.target.value)} />
      </label>}
      {mode === 'relative' && <label className="block text-sm text-slate-200">Access days
        <input className={field} type="number" min={1} max={3650} step={1} required value={days} disabled={busy} onChange={e => setDays(e.target.value)} />
      </label>}
      <p className="text-xs text-slate-400">Changes apply to existing enrolments. Progress and earned certificates are retained.</p>
      {message && <p role="status" className="text-sm text-emerald-300">{message}</p>}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      <button type="submit" disabled={busy} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
        Save access policy
      </button>
    </form>
  );
}
