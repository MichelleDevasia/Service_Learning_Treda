import { AcademicCalendarManager } from './AcademicCalendarManager';
import { useEffect, useState } from 'react';
import { adminAuthService } from '../../services/adminAuthService';
import { localDateField, type AttendanceMark, type ClassSession } from '../../../../src/types/classSession';

interface Year { id: string; label: string; isCurrent: boolean; isActive: boolean }
interface Mapping { id: string; subjectCode: string; subjectName: string }
interface RosterRow { enrolmentId: string; name: string; status: AttendanceMark | null }
interface SessionDraft { id?: string; mappingId: string; title: string; location: string; start: string; end: string }
const path = '/api/v1/admin/academic/class-sessions';
const emptyDraft = { mappingId: '', title: '', location: '', start: '', end: '' };
const field = 'mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-white';
const button = 'rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm text-white disabled:opacity-50';

export function AcademicSessionManager({ semesterId }: { semesterId: string }) {
  const [years, setYears] = useState<Year[]>([]);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [yearId, setYearId] = useState('');
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [draft, setDraft] = useState<SessionDraft | null>(null);
  const [roster, setRoster] = useState<{ session: ClassSession; rows: RosterRow[]; changes: Record<string, AttendanceMark | null> } | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      adminAuthService.request<Year[]>('/api/v1/admin/academic/years', { signal: controller.signal }),
      adminAuthService.request<Mapping[]>('/api/v1/admin/academic/semesters/' + semesterId + '/subjects', { signal: controller.signal }),
    ]).then(([activeYears, subjects]) => {
      if (controller.signal.aborted) return;
      setYears(activeYears);
      setMappings(subjects);
      const initial = activeYears.find(year => year.isCurrent) || activeYears.find(year => year.isActive) || activeYears[0];
      setYearId(initial?.id || '');
      if (!initial) setLoading(false);
    }).catch(err => {
      if (!controller.signal.aborted) { setError(err instanceof Error ? err.message : 'Could not load academic settings.'); setLoading(false); }
    });
    return () => controller.abort();
  }, [semesterId]);

  useEffect(() => {
    if (!yearId) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ semesterId, academicYearId: yearId });
    adminAuthService.request<ClassSession[]>(path + '?' + params, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setSessions(data); })
      .catch(err => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Could not load class sessions.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [semesterId, yearId, revision]);

  async function action(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await work(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not update academic records.'); }
    finally { setBusy(false); }
  }

  function saveSession() {
    if (!draft) return;
    void action(async () => {
      await adminAuthService.request(path + (draft.id ? '/' + draft.id : ''), {
        method: draft.id ? 'PUT' : 'POST',
        body: JSON.stringify({
          mappingId: draft.mappingId, academicYearId: yearId, title: draft.title, location: draft.location,
          startsAt: new Date(draft.start).toISOString(), endsAt: new Date(draft.end).toISOString(),
        }),
      });
      setDraft(null);
      setNotice('Class session saved.');
      setRevision(value => value + 1);
    });
  }

  function openRoster(session: ClassSession) {
    void action(async () => {
      const rows = await adminAuthService.request<RosterRow[]>(path + '/' + session.id + '/attendance');
      setDraft(null);
      setRoster({ session, rows, changes: {} });
    });
  }

  function saveAttendance() {
    if (!roster || !Object.keys(roster.changes).length) return;
    void action(async () => {
      const rows = await adminAuthService.request<RosterRow[]>(path + '/' + roster.session.id + '/attendance', {
        method: 'PUT', body: JSON.stringify({ entries: Object.entries(roster.changes).map(([enrolmentId, status]) => ({ enrolmentId, status })) }),
      });
      setRoster({ ...roster, rows, changes: {} });
      setNotice('Attendance saved.');
      setRevision(value => value + 1);
    });
  }

  return (
    <div className="space-y-4 text-sm text-slate-200">
      <div className="flex flex-wrap items-end gap-3">
        <label>Academic cohort
          <select className={field} value={yearId} disabled={busy || !years.length} onChange={event => {
            setYearId(event.target.value); setDraft(null); setRoster(null); setSessions([]); setLoading(true); setError(''); setNotice('');
          }}>
            {years.map(year => <option key={year.id} value={year.id}>{year.label}</option>)}
          </select>
        </label>
        <button type="button" className={button} disabled={busy || !mappings.length || !years.some(year => year.id === yearId && year.isActive)}
          onClick={() => { setRoster(null); setDraft({ ...emptyDraft, mappingId: mappings[0].id }); }}>Schedule class</button>
        <button type="button" className={button} disabled={busy || !yearId} onClick={() => {
          setLoading(true); setError(''); setRevision(value => value + 1);
        }}>Refresh timetable</button>
      </div>
      {yearId && <details className="space-y-3 rounded-xl border border-slate-700 p-3">
        <summary className="cursor-pointer font-semibold">Semester dates, exams and announcements</summary>
        <AcademicCalendarManager key={semesterId + yearId} semesterId={semesterId} yearId={yearId}
          canEdit={years.some(year => year.id === yearId && year.isActive)} />
      </details>}
      {loading && <p role="status" className="text-slate-400">Loading class sessions...</p>}
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-emerald-300">{notice}</p>}
      {!loading && !error && !sessions.length && <p className="text-slate-400">
        {years.length ? (mappings.length ? 'No class sessions for this cohort and semester.' : 'Assign a subject to this semester before scheduling sessions.') : 'Create an academic cohort before scheduling sessions.'}
      </p>}
      {draft && <form className="space-y-3 rounded-xl border border-slate-700 p-3" onSubmit={event => { event.preventDefault(); saveSession(); }}>
        <fieldset className="space-y-3" disabled={busy}>
          <legend className="font-semibold">{draft.id ? 'Edit class session' : 'New class session'}</legend>
          <label className="block">Subject<select className={field} required value={draft.mappingId} onChange={e => setDraft({ ...draft, mappingId: e.target.value })}>
            {mappings.map(subject => <option key={subject.id} value={subject.id}>{subject.subjectCode} / {subject.subjectName}</option>)}
          </select></label>
          <label className="block">Session title<input className={field} required maxLength={160} value={draft.title}
            onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
          <label className="block">Location (optional)<input className={field} maxLength={160} value={draft.location}
            onChange={e => setDraft({ ...draft, location: e.target.value })} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Starts (local time)<input className={field} required type="datetime-local" value={draft.start}
              onChange={e => setDraft({ ...draft, start: e.target.value })} /></label>
            <label>Ends (local time)<input className={field} required type="datetime-local" value={draft.end}
              onChange={e => setDraft({ ...draft, end: e.target.value })} /></label>
          </div>
          <div className="flex gap-2">
            <button type="submit" className={button}>Save class session</button>
            <button type="button" className={button} onClick={() => setDraft(null)}>Close editor</button>
          </div>
        </fieldset>
      </form>}
      {roster && <form className="space-y-3 rounded-xl border border-slate-700 p-3" aria-label="Class attendance"
        onSubmit={event => { event.preventDefault(); saveAttendance(); }}>
        <h3 className="font-semibold">{roster.session.title} attendance</h3>
        {!roster.rows.length && <p className="text-slate-400">No matching learners on the roster.</p>}
        <div className="space-y-2">
          {roster.rows.map(row => <label key={row.enrolmentId} className="flex flex-wrap items-center justify-between gap-2">
            <span>{row.name}</span>
            <select className="rounded-lg border border-slate-700 bg-slate-950 p-2" disabled={busy}
              value={(row.enrolmentId in roster.changes ? roster.changes[row.enrolmentId] : row.status) || ''}
              onChange={event => setRoster({ ...roster, changes: {
                ...roster.changes, [row.enrolmentId]: (event.target.value || null) as AttendanceMark | null,
              } })}>
              <option value="">Unmarked</option><option value="present">Present</option>
              <option value="absent">Absent</option><option value="excused">Excused</option>
            </select>
          </label>)}
        </div>
        <div className="flex gap-2">
          <button type="submit" className={button} disabled={busy || !Object.keys(roster.changes).length}>Save attendance</button>
          <button type="button" className={button} disabled={busy} onClick={() => setRoster(null)}>Close attendance</button>
        </div>
      </form>}
      <div className="space-y-2">
        {sessions.map(session => <article key={session.id} className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3">
          <h3 className="font-semibold text-white">{session.title}</h3>
          <p className="text-xs text-slate-400">{session.subjectName} / {new Date(session.startsAt).toLocaleString()}{session.location && ' / ' + session.location}</p>
          <p className="text-xs text-slate-400">{session.cancelled ? 'Cancelled' : (session.markedCount || 0) + ' marked'}</p>
          {!session.cancelled && <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={busy} onClick={() => openRoster(session)}>Open attendance</button>
            {!session.markedCount && <>
              <button type="button" className={button} disabled={busy} onClick={() => {
                setRoster(null);
                setDraft({ id: session.id, mappingId: session.mappingId, title: session.title, location: session.location,
                  start: localDateField(session.startsAt), end: localDateField(session.endsAt) });
              }}>Edit session</button>
              <button type="button" className={button} disabled={busy} onClick={() => {
                if (!window.confirm('Cancel this class session?')) return;
                void action(async () => {
                  await adminAuthService.request(path + '/' + session.id + '/cancel', { method: 'POST' });
                  setDraft(null); setRoster(null); setNotice('Class session cancelled.'); setRevision(value => value + 1);
                });
              }}>Cancel session</button>
            </>}
          </div>}
        </article>)}
      </div>
    </div>
  );
}
