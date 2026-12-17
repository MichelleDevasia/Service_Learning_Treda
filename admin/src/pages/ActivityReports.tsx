import { useState } from 'react';
import { adminAuthService } from '../services/adminAuthService';

type Row = {
  date: string; name: string; username: string; item: string; status: string;
  cohort: string | null; score: number | null; maximum: number | null;
};
const reports = {
  Attendance: 'Class date · Recorded attendance only',
  Assignments: 'Submission date · Latest submission and review status',
  Quizzes: 'Submission date · Each submitted attempt',
  Exams: 'Result creation date · Released results only, including supplementary sittings',
  Enrolments: 'Enrolment date · Current course enrolment status',
  Finals: 'Attempt start date · Graded and invalidated course final attempts',
  Certificates: 'Issue date · Awarded certificates',
};
type Kind = keyof typeof reports;
const control = 'rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white';
const day = (ago: number) => new Date(Date.now() + 330 * 60000 - ago * 86400000).toISOString().slice(0, 10);
const pageSize = 25;

function download(rows: Row[], filename: string) {
  const cell = (v: unknown) => {
    const value = String(v ?? '');
    const prefix = /^[\s\uFEFF]*[=+@-]/.test(value) ? "'" : '';
    return '"' + prefix + value.replaceAll('"', '""') + '"';
  };
  const table = [['Date (IST)', 'Name', 'Username', 'Cohort', 'Activity', 'Status', 'Score', 'Maximum'],
    ...rows.map(r => [r.date, r.name, r.username, r.cohort, r.item, r.status, r.score, r.maximum])];
  const csv = table.map(row => row.map(cell).join(',')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = filename + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function ActivityReports() {
  const [kind, setKind] = useState<Kind>('Exams');
  const [start, setStart] = useState(day(89));
  const [end, setEnd] = useState(day(0));
  const [rows, setRows] = useState<Row[] | null>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setBusy(true);
    setError('');
    setRows(null);
    setQuery('');
    setPage(0);
    try {
      setRows(await adminAuthService.request<Row[]>('/api/v1/admin/reports/' + kind + '?' + new URLSearchParams({ start, end })));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Report unavailable.');
    } finally {
      setBusy(false);
    }
  }

  const matches = (rows || []).filter(row => [row.name, row.username, row.item, row.status, row.cohort]
    .some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));
  const months = new Map<string, Row[]>();
  for (const row of matches) {
    const month = row.date.slice(0, 7);
    if (!months.has(month)) months.set(month, []);
    months.get(month)!.push(row);
  }
  return <details className="rounded-2xl border border-slate-800 bg-slate-900 p-5 text-sm text-slate-200">
    <summary className="cursor-pointer font-bold text-white">Academic and course reports</summary>
    <form onSubmit={e => { e.preventDefault(); void load(); }}>
      <fieldset disabled={busy} className="my-4 flex flex-wrap items-end gap-3" onChange={() => { setRows(null); setError(''); }}>
        <label>Report<br /><select className={control} value={kind} onChange={e => setKind(e.target.value as Kind)}>
          {Object.keys(reports).map(k => <option key={k}>{k}</option>)}</select></label>
        <label>From (IST)<br /><input type="date" className={control} required value={start} max={end} onChange={e => setStart(e.target.value)} /></label>
        <label>Through (IST)<br /><input type="date" className={control} required value={end} min={start} onChange={e => setEnd(e.target.value)} /></label>
        <button className="rounded-lg bg-teal-700 px-4 py-2 text-white">{busy ? 'Loading…' : 'Run report'}</button>
      </fieldset>
    </form>
    <p className="text-xs text-slate-400">{reports[kind]} · Up to 366 days</p>
    {error && <p role="alert" className="mt-2 text-rose-300">{error}</p>}
    {rows && <>
      <div className="my-4 flex flex-wrap items-center gap-3">
        <input className={control} type="search" aria-label="Filter records" placeholder="Name, cohort, activity, status" value={query}
          onChange={e => { setQuery(e.target.value); setPage(0); }} />
        <span>{matches.length} records · {new Set(matches.map(r => r.username)).size} learners</span>
        <button type="button" disabled={!matches.length} className="text-teal-300 disabled:opacity-50"
          onClick={() => download(matches, ['TREDA', kind, start, end].join('-'))}>Export filtered CSV</button>
      </div>
      {!matches.length ? <p>No matching records.</p> : <>
        <div className="mb-4 flex gap-3 overflow-x-auto">
          {[...months].map(([month, group]) => {
            const counts = new Map<string, number>();
            for (const r of group) counts.set(r.status, (counts.get(r.status) || 0) + 1);
            const graded = group.filter(r => r.score !== null && r.maximum);
            return <div className="shrink-0 rounded-xl bg-slate-950 p-3" key={month}>
              <strong>{month} · {group.length} records</strong>
              <p>{[...counts].map(([s, n]) => n + ' ' + s).join(' · ')}</p>
              {!!graded.length && <p>Mean score {Math.round(100 * graded.reduce((sum, r) => sum + r.score! / r.maximum!, 0) / graded.length)}%</p>}
            </div>;
          })}
        </div>
        <div className="overflow-x-auto"><table className="w-full text-left text-xs">
          <thead><tr>{['Date', 'Learner', 'Cohort', 'Activity', 'Status', 'Score'].map(h => <th key={h} className="p-2">{h}</th>)}</tr></thead>
          <tbody>{matches.slice(page * pageSize, (page + 1) * pageSize).map((r, i) =>
            <tr className="border-t border-slate-800" key={i}>
              <td className="p-2">{r.date}</td><td className="p-2">{r.name} ({r.username})</td>
              <td className="p-2">{r.cohort || '—'}</td><td className="p-2">{r.item}</td>
              <td className="p-2">{r.status}</td><td className="p-2">{r.score === null ? '—' : r.score + '/' + r.maximum}</td>
            </tr>)}</tbody>
        </table></div>
        <div className="mt-3 flex gap-4">
          <button disabled={!page} className="disabled:opacity-40" onClick={() => setPage(page - 1)}>Previous</button>
          Page {page + 1} of {Math.ceil(matches.length / pageSize)}
          <button disabled={(page + 1) * pageSize >= matches.length} className="disabled:opacity-40" onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </>}
    </>}
  </details>;
}
