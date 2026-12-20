import { useEffect, useState } from 'react';
import { adminAuthService } from '../../services/adminAuthService';
import { calendarLabels, toAcademicEvent, type CalendarEntry, type CalendarKind } from '../../../../src/types/academicCalendar';
import { localDateField } from '../../../../src/types/classSession';

type WritableKind = Exclude<CalendarKind, 'assignment'>;
interface Draft {
  id?: string; kind: WritableKind; title: string; details: string; location: string;
  date: string; publishOn: string; start: string; end: string;
}
const kinds: WritableKind[] = ['semester_start', 'semester_end', 'exam', 'holiday', 'announcement'];
const field = 'mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-white';
const button = 'rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-white disabled:opacity-50';

export function AcademicCalendarManager({ semesterId, yearId, canEdit }: { semesterId: string; yearId: string; canEdit: boolean }) {
  const path = '/api/v1/admin/academic/calendar';
  const scope = '?' + new URLSearchParams({ semesterId, academicYearId: yearId });
  const [entries, setEntries] = useState<CalendarEntry[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    adminAuthService.request<CalendarEntry[]>(path + scope, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setEntries(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Could not load calendar entries.'); });
    return () => controller.abort();
  }, [scope, revision]);

  async function mutate(url: string, options: RequestInit, message: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminAuthService.request(url, options);
      setDraft(null);
      setNotice(message);
      setRevision(value => value + 1);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save the calendar entry.'); }
    finally { setBusy(false); }
  }

  function save() {
    if (!draft) return;
    const exam = draft.kind === 'exam';
    const url = path + (draft.id ? '/' + draft.id : '') + scope;
    void mutate(url, {
      method: draft.id ? 'PUT' : 'POST',
      body: JSON.stringify({
        kind: draft.kind, title: draft.title, details: draft.details, location: draft.location,
        eventDate: exam ? null : draft.date,
        publishOn: draft.kind === "announcement" ? draft.publishOn || null : null,
        startsAt: exam ? new Date(draft.start).toISOString() : null,
        endsAt: exam ? new Date(draft.end).toISOString() : null,
      }),
    }, 'Calendar entry saved.');
  }

  return (
    <section aria-label="Academic calendar manager" className="space-y-3 text-sm text-slate-200">
      <div className="flex flex-wrap gap-2">
        {canEdit && <button type="button" className={button} disabled={busy} onClick={() => {
          setDraft({ kind: 'announcement', title: '', details: '', location: '', date: '', publishOn: '', start: '', end: '' });
          setError(''); setNotice('');
        }}>Add calendar entry</button>}
        <button type="button" className={button} disabled={busy} onClick={() => {
          setError(''); setRevision(value => value + 1);
        }}>Refresh calendar</button>
      </div>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-emerald-300">{notice}</p>}
      {!entries && !error && <p role="status" className="text-slate-400">Loading calendar entries...</p>}
      {entries?.length === 0 && <p className="text-slate-400">No calendar entries have been added for this cohort and semester.</p>}
      {draft && <form onSubmit={event => { event.preventDefault(); save(); }}>
        <fieldset disabled={busy} className="space-y-3 rounded-xl border border-slate-700 p-3">
          <legend className="px-1 font-semibold">{draft.id ? 'Edit calendar entry' : 'New calendar entry'}</legend>
          <label className="block">Entry type<select className={field} value={draft.kind}
            onChange={e => setDraft({ ...draft, kind: e.target.value as WritableKind })}>
            {kinds.map(kind => <option key={kind} value={kind}>{calendarLabels[kind]}</option>)}
          </select></label>
          <label className="block">Entry title<input className={field} required maxLength={160} value={draft.title}
            onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
          {draft.kind === 'exam' ? <>
            <div className="grid gap-3 sm:grid-cols-2">
              <label>Exam starts (local time)<input className={field} required type="datetime-local" value={draft.start}
                onChange={e => setDraft({ ...draft, start: e.target.value })} /></label>
              <label>Exam ends (local time)<input className={field} required type="datetime-local" value={draft.end}
                onChange={e => setDraft({ ...draft, end: e.target.value })} /></label>
            </div>
            <label className="block">Location (optional)<input className={field} maxLength={160} value={draft.location}
              onChange={e => setDraft({ ...draft, location: e.target.value })} /></label>
          </> : <label className="block">
            Calendar date
            <input className={field} required type="date" value={draft.date}
              onChange={e => setDraft({ ...draft, date: e.target.value })} />
          </label>}
          {draft.kind === 'announcement' && <>
            <label className="block">Publish on (optional, TREDA campus time)
              <input className={field} type="date" value={draft.publishOn}
                onChange={e => setDraft({ ...draft, publishOn: e.target.value })} />
            </label>
            <p className="text-xs text-slate-400">Leave the publication date blank to show this announcement to students as soon as you save it, on the calendar date above.</p>
          </>}
          <label className="block">Details (optional)<textarea className={field} rows={3} maxLength={2000} value={draft.details}
            onChange={e => setDraft({ ...draft, details: e.target.value })} /></label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={button}>Save calendar entry</button>
            <button type="button" className={button} onClick={() => setDraft(null)}>Close editor</button>
          </div>
        </fieldset>
      </form>}
      {entries?.map(entry => {
        const event = toAcademicEvent(entry);
        return <article key={entry.id} className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3">
          <h3 className="break-words font-semibold">{entry.title}</h3>
          <p className="text-slate-400">{calendarLabels[entry.kind]} / {event.date} / {event.time}</p>
          {entry.kind === 'announcement' && <p className="text-xs text-teal-300">
            {entry.published ? 'Visible to students' : 'Scheduled for publication on ' + entry.publishOn + ' (TREDA campus time)'}
          </p>}
          {entry.details && <p className="whitespace-pre-wrap break-words">{entry.details}</p>}
          <div className="flex gap-2">
            {canEdit && <button type="button" className={button} disabled={busy} onClick={() => {
              setError(''); setNotice('');
              setDraft({ id: entry.id, kind: entry.kind as WritableKind, title: entry.title, details: entry.details,
                location: entry.location || '', date: entry.eventDate || '', publishOn: entry.publishOn || '', start: entry.startsAt ? localDateField(entry.startsAt) : '',
                end: entry.endsAt ? localDateField(entry.endsAt) : '' });
            }}>Edit entry</button>}
            <button type="button" className={button} disabled={busy} onClick={() => {
              if (window.confirm('Remove this entry from the student calendar?')) {
                void mutate(path + '/' + entry.id + '/remove' + scope, { method: 'POST' }, 'Calendar entry removed.');
              }
            }}>Remove entry</button>
          </div>
        </article>;
      })}
    </section>
  );
}
