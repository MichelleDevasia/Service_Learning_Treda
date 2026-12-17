import { useEffect, useState } from 'react';
import { adminAuthService } from '../../services/adminAuthService';

const base = '/api/v1/admin/academic/exams';
const button = 'rounded-lg bg-indigo-700 text-white px-3 py-2 text-xs disabled:opacity-50';
const input = 'block mt-1 rounded-lg bg-slate-950 border border-slate-600 text-white p-2 w-full';
type Rules = { subjectId: string; maxMarks: number; passPercent: number; grades: Record<string,string>; supplementaryFor?: string };
type Exam = {
  id: string; title: string; term: string; startsAt: string; endsAt: string; yearId: string; semesterId: string;
  subjects: {id:string; name:string}[]; rules?: Rules;
  candidates: {id:string; name:string; studentId:string; status:string; resultId?:string}[];
};
type Result = { id:string; released:boolean; registrationId?:string; marksObtained:number; maxMarks:number; grade:string; resultStatus:string };

function message(error: unknown) {
  return error instanceof Error ? error.message : 'Unable to save. Please try again.';
}

export function WrittenExams({ refresh }: {refresh: () => Promise<void>}) {
  const [rows, setRows] = useState<Exam[]>([]);
  const [id, setId] = useState('');
  const [subject, setSubject] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const exam = rows.find(row => row.id === id);
  const started = exam && Date.parse(exam.startsAt) <= Date.now();
  const ended = exam && Date.parse(exam.endsAt) <= Date.now();
  async function load() {
    const data = await adminAuthService.request<Exam[]>(base);
    setRows(data);
  }
  useEffect(() => { void load().catch(err => setNotice(message(err))); }, []);
  async function run(path = '', body?: object, method = 'POST') {
    setNotice('');
    setBusy(true);
    try {
      if (path) await adminAuthService.request(base + path, { method, body: JSON.stringify(body) });
      await Promise.all([load(), refresh()]);
      setNotice(path ? 'Saved.' : 'Updated.');
    } catch (err) { setNotice(message(err)); }
    finally { setBusy(false); }
  }
  return <section className="rounded-2xl bg-slate-900 p-5 text-sm text-white space-y-4">
    <h2 className="font-bold text-lg">Written exams &amp; hall tickets</h2>
    <p>Schedule an examination in the Academic LMS calendar, then set its rules here. Registration closes at the start time. Approving a student enables their hall ticket.</p>
    <div className="flex gap-3 items-end">
      <label className="grow min-w-0">Scheduled examination
        <select className={input} value={id} disabled={busy} onChange={e => {
          setId(e.target.value); setSubject(''); setNotice('');
        }}>
          <option value="">Select examination</option>
          {rows.map(row => <option key={row.id} value={row.id}>{row.term} · {row.title} · {new Date(row.startsAt).toLocaleString()}</option>)}
        </select>
      </label>
      <button className={button} disabled={busy} onClick={() => void run()}>Refresh</button>
    </div>
    {exam && <div key={exam.id} className="space-y-3">
      {exam.rules && <p>{exam.subjects.find(s => s.id === exam.rules?.subjectId)?.name} · {exam.rules.maxMarks} marks · Pass {exam.rules.passPercent}% {exam.rules.supplementaryFor && '· Supplementary'}</p>}
      {!started && !exam.candidates.length && <form className="grid gap-3 sm:grid-cols-2" onSubmit={e => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const grades: Record<string,string> = {};
        for (const pair of String(data.get('bands')).split(',').filter(v => v.trim())) {
          const parts = pair.split('=').map(v => v.trim());
          if (parts.length !== 2 || !/^\d{1,3}$/.test(parts[0]) || !parts[1] || String(Number(parts[0])) in grades) {
            setNotice('Use unique minimum percentages and labels, for example 75=A, 60=B.'); return;
          }
          grades[String(Number(parts[0]))] = parts[1];
        }
        void run('/' + exam.id, { subjectId:data.get('subject'), maxMarks:Number(data.get('max')),
          passPercent:Number(data.get('pass')), grades, supplementaryFor:data.get('parent') || null }, 'PUT');
      }}>
        <label>Subject<select name="subject" required className={input} defaultValue={exam.rules?.subjectId || ''} onChange={e => setSubject(e.target.value)}>
          <option value="">Choose subject</option>
          {exam.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select></label>
        <label>Exam type<select key={subject} name="parent" className={input} defaultValue={exam.rules?.supplementaryFor || ''}>
          <option value="">Regular</option>
          {rows.filter(r => r.rules && !r.rules.supplementaryFor && r.rules.subjectId === (subject || exam.rules?.subjectId)
            && r.yearId === exam.yearId && r.semesterId === exam.semesterId && Date.parse(r.endsAt) <= Date.parse(exam.startsAt))
            .map(r => <option key={r.id} value={r.id}>Supplementary for {r.title}</option>)}
        </select></label>
        <label>Maximum marks<input className={input} required type="number" min="1" max="1000" name="max" defaultValue={exam.rules?.maxMarks}/></label>
        <label>Pass percentage<input className={input} required type="number" min="1" max="100" name="pass" defaultValue={exam.rules?.passPercent}/></label>
        <label>Optional grades by minimum percentage<input name="bands" className={input} placeholder="75=A, 60=B" defaultValue={Object.entries(exam.rules?.grades || {}).map(([k,v]) => k+'='+v).join(', ')}/></label>
        <button disabled={busy} className={button}>Save rules and open registration</button>
      </form>}
      <p>{exam.candidates.length} registrations {started && '· Registration closed'}</p>
      {exam.candidates.map(r => <div key={r.id} className="flex flex-wrap items-center gap-3 border-t border-slate-700 pt-3">
        <span>{r.studentId} · {r.name} · {r.status}</span>
        {!started && ['approved','rejected'].map(status => <button key={status} disabled={busy || r.status === status} className={button}
          onClick={() => void run('/registrations/'+r.id+'/'+status)}>{status === 'approved' ? 'Approve' : 'Reject'}</button>)}
        {r.resultId ? <span>See results below</span> : ended && r.status === 'approved' &&
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void run('/marks/'+r.id, {marks:Number(new FormData(e.currentTarget).get('marks'))}); }}>
            <input name="marks" className={input} aria-label={'Marks for '+r.name} type="number" required min="0" max={exam.rules?.maxMarks}/>
            <button disabled={busy} className={button}>Save draft</button>
          </form>}
      </div>)}
    </div>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}

export function ResultActions({ row, refresh }: {row:Result; refresh:()=>Promise<void>}) {
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [editing,setEditing] = useState(false);
  async function change(body?: object) {
    setBusy(true); setError('');
    try {
      await adminAuthService.request(base + '/results/' + row.id + (body ? '' : '/release'),
        {method:body ? 'PATCH' : 'POST', body:JSON.stringify(body)});
      setEditing(false);
      await refresh();
    } catch (err) { setError(message(err)); }
    finally { setBusy(false); }
  }
  return <div className="mt-2 space-y-2 text-xs">
    <p>{row.released ? 'Released' : 'Draft'} {row.registrationId && ' / '+row.resultStatus}</p>
    {!row.released && !editing && <button disabled={busy} className={button} onClick={() => {
      if (window.confirm('Release this result to the student?')) void change();
    }}>Release</button>}
    <button className="ml-2 underline" onClick={() => setEditing(!editing)}>{editing ? 'Cancel' : 'Correct'}</button>
    {editing && <form className="space-y-2" onSubmit={e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      void change({marks:Number(data.get('marks')), reason:data.get('reason'), ...(!row.registrationId && {
        maximum:Number(data.get('maximum')), grade:data.get('grade')})});
    }}>
      <label>Marks<input className={input} type="number" min="0" required name="marks" defaultValue={row.marksObtained}/></label>
      {!row.registrationId && <>
        <label>Maximum<input className={input} type="number" min="1" required name="maximum" defaultValue={row.maxMarks}/></label>
        <label>Grade<input className={input} required name="grade" defaultValue={row.grade}/></label>
      </>}
      <label>Reason<input className={input} required minLength={3} name="reason"/></label>
      <p>Saving hides this result until you release it again.</p>
      <button disabled={busy} className={button}>Save correction</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
