import { useStudentText } from '../../i18n/useStudentText';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { UserProfile } from '../../types/auth';

type Entry = { at: string; actor: string | null; details: string };
type ProfileResponse = { user: UserProfile; history?: Entry[]; message?: string };
type Props = {
  client: { request<T>(endpoint: string, options?: RequestInit): Promise<T> };
  adminTarget?: string;
  onSaved: (user: UserProfile) => void;
  onClose: () => void;
};

const labels = {
  name: 'Full name', studentId: 'Student ID', department: 'Department',
  email: 'Email address', phone: 'Phone number', dateOfBirth: 'Date of birth',
  address: 'Residence address', qualification: 'Academic qualification',
};
type Field = keyof typeof labels;
const fields = Object.keys(labels) as Field[];
const limits = { name: 200, studentId: 100, department: 200, email: 255, phone: 30,
  address: 500, qualification: 255, dateOfBirth: 10 };
const input = 'mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white read-only:text-slate-400';

function errorMessage(error: unknown) {
  if (!(error instanceof Error)) return 'Unable to reach the server. Please try again.';
  try {
    const details = JSON.parse(error.message);
    if (Array.isArray(details)) return details.map(item => {
      const key = item.loc?.at(-1) as Field;
      return (labels[key] || 'Profile') + ' — ' + item.msg;
    }).join(' ');
  } catch { /* Standard server message */ }
  return error.message;
}

export function ProfileEditor({ client, adminTarget, onSaved, onClose }: Props) {
  const ui = useStudentText();
  const dialog = useRef<HTMLDialogElement>(null);
  const path = adminTarget ? '/api/v1/admin/users/' + adminTarget + '/profile' : '/api/v1/auth/me';
  const [data, setData] = useState<ProfileResponse>();
  const [changes, setChanges] = useState<Partial<Record<Field, string>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const controller = new AbortController();
    client.request<ProfileResponse>(path, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setData(result); })
      .catch(err => { if (!controller.signal.aborted) setError(errorMessage(err)); });
    return () => { controller.abort(); element.close(); };
  }, [client, path]);

  const student = data?.user.role === 'student';
  const changingEmail = changes.email !== undefined &&
    changes.email.trim().toLowerCase() !== data?.user.email.toLowerCase();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !data) return;
    const patch: Record<string, string> = {};
    for (const key of fields) {
      const value = changes[key]?.trim();
      if (value !== undefined && value !== (data.user[key] ?? '')) patch[key] = value;
    }
    if (!Object.keys(patch).length) { setError('No details have changed.'); return; }
    if (changingEmail) patch.currentPassword = String(new FormData(event.currentTarget).get('password'));
    setSaving(true);
    setError('');
    try {
      const result = await client.request<ProfileResponse>(path, { method: 'PATCH', body: JSON.stringify(patch) });
      onSaved(result.user);
      setMessage(result.message || 'Profile saved.');
      dialog.current?.scrollTo(0, 0);
    } catch (err) {
      setError(errorMessage(err));
    } finally { setSaving(false); }
  }

  return <dialog ref={dialog} aria-labelledby="profile-heading" onCancel={event => {
    event.preventDefault();
    if (!saving) onClose();
  }} className="m-auto w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 text-left text-sm text-white backdrop:bg-black/75">
    <div className="flex items-center justify-between gap-4">
      <h2 id="profile-heading" className="font-bold text-lg">{adminTarget ? ui('Learner profile') : ui('Edit profile')}</h2>
      <button type="button" disabled={saving} className="text-teal-300" onClick={onClose}>{ui("Close")}</button>
    </div>
    {message ? <p role="status" className="mt-4 text-emerald-300">{ui(message)}</p> : !data ?
      <p role="status" className="mt-4">{error || ui('Loading profile…')}</p> :
      <form onSubmit={save} className="mt-4 space-y-4">
        <p className="text-slate-300">{adminTarget ? 'Email changes require verification by the learner.' :
          ui('Your current email stays active until you verify a new address.')}</p>
        {student && <p className="text-slate-400">
          {[data.user.programme, data.user.academicYear, data.user.currentSemester].filter(Boolean).join(' · ')}
          {adminTarget ? ' — Manage programme and semester through academic enrolment.' : ' — Contact administration for official record corrections.'}
        </p>}
        <fieldset disabled={saving} className="space-y-3">
          {fields.map(key => {
            if (student ? key === 'qualification' : key === 'studentId' || key === 'department') return null;
            const locked = adminTarget ? key === 'email' : student && !['email', 'phone', 'address'].includes(key);
            return <label key={key} className="block text-xs text-slate-300">{ui(labels[key])}{locked && ui(' (read only)')}
              <input className={input} readOnly={locked} maxLength={limits[key]}
                required={['name', 'email', 'studentId'].includes(key)}
                type={key === 'dateOfBirth' ? 'date' : key === 'phone' ? 'tel' : key === 'email' ? 'email' : 'text'}
                value={changes[key] ?? data.user[key] ?? ''}
                onChange={e => setChanges({ ...changes, [key]: e.target.value })}/>
            </label>;
          })}
          {changingEmail && <label className="block text-xs">{ui("Current password to confirm email change")}
            <input type="password" autoComplete="current-password" name="password" required className={input}/>
          </label>}
        </fieldset>
        {error && <p role="alert" className="text-rose-300">{ui(error)}</p>}
        <div className="flex justify-end gap-4">
          <button type="button" disabled={saving} onClick={onClose}>{ui("Cancel")}</button>
          <button type="submit" disabled={saving} className="rounded-xl bg-teal-700 px-4 py-2 font-semibold disabled:opacity-50">
            {saving ? ui('Saving…') : ui('Save Changes')}
          </button>
        </div>
        {data.history && <details className="border-t border-slate-700 pt-4">
          <summary className="cursor-pointer">Profile history (latest 50)</summary>
          {!data.history.length && <p>No changes recorded yet.</p>}
          {data.history.map((entry, i) => <div key={i} className="mt-3 text-xs">
            <p className="text-slate-400">{new Date(entry.at).toLocaleString()} · {entry.actor || 'Former account'}</p>
            <p>{entry.details}</p>
          </div>)}
        </details>}
      </form>}
  </dialog>;
}
