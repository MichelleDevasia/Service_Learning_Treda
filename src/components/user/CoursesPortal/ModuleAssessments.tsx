import { useEffect, useState } from 'react';
import { authService } from '../../../services/authService';

import type { Activities, Activity, Assignment, Quiz } from './useModuleActivities';

type Attempt = {
  attemptId: string; expiresAt: string;
  questions: { questionId: string; questionText: string; options: { key: string; text: string }[] }[];
};
type Controls = { base: string; refresh: () => void };
const button = 'rounded-xl bg-teal-600 px-4 py-2 font-semibold text-white hover:bg-teal-500 disabled:opacity-50';
const field = 'w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-white';
const panel = 'rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4 text-sm text-slate-300';
const message = (e: unknown) => e instanceof Error ? e.message : 'Request failed. Please try again.';

function Heading({ item }: { item: Activity }) {
  return <>
    <div className="flex flex-wrap justify-between gap-2">
      <h3 className="text-base font-bold text-white">{item.title}</h3>
      <span className="text-xs text-teal-300">{item.isRequired ? 'Required' : 'Optional'} · {item.maxMarks} marks</span>
    </div>
    <p className="text-xs text-slate-400">
      {item.availability === 'available' ? 'Open' : item.availability === 'closed' ? 'Closed' :
        'Opens ' + (item.publicationAt ? new Date(item.publicationAt).toLocaleString() : 'later')}
      {item.deadlineAt && ' · Deadline ' + new Date(item.deadlineAt).toLocaleString()}
    </p>
    {item.instructions && <p className="whitespace-pre-wrap">{item.instructions}</p>}
  </>;
}

function AssignmentCard({ item, base, refresh }: Controls & { item: Assignment }) {
  const [format, setFormat] = useState(item.formats[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const work = item.submission;
  const url = base + '/assignments/' + item.id;
  const closed = work && ['evaluated', 'under_review'].includes(work.status);
  const accept: Record<string, string> = {pdf: '.pdf', word: '.doc,.docx', editable_document: '.doc,.docx',
    video: '.mp4,.webm,.mov', audio: '.mp3,.wav,.m4a'};
  return <section className={panel}>
    <Heading item={item} />
    {item.description && <p>{item.description}</p>}
    {item.content && <p className="whitespace-pre-wrap">{new DOMParser().parseFromString(item.content, 'text/html').body.innerText}</p>}
    {item.attachment && item.availability === 'available' &&
      <a className="block text-teal-300 underline" href={(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '') + url + '/attachment'}>
        Download {item.attachment}
      </a>}
    {work && <div role="status" className="rounded-xl bg-slate-950 p-4 space-y-2 break-words">
      <p className="text-teal-300">Submitted {new Date(work.submittedAt).toLocaleString()} · {work.status.replace('_', ' ')}</p>
      <p>{work.fileName || work.text}</p>
      {work.marks != null && <p className="font-semibold text-white">Marks: {work.marks} / {item.maxMarks}</p>}
      {work.feedback && <p>Feedback: {work.feedback}</p>}
    </div>}
    {!closed && item.availability === 'available' && <form className="space-y-3" onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const body = new FormData(form);
      setBusy(true);
      setError('');
      try {
        await authService.request(url + '/submit', { method: 'POST', body });
        form.reset();
        setFormat(item.formats[0]);
        refresh();
      } catch (e) { setError(message(e)); }
      finally { setBusy(false); }
    }}>
      <label className="block">Submission format
        <select className={field} name="submissionType" value={format} onChange={e => setFormat(e.target.value)}>
          {item.formats.map(f => <option key={f} value={f}>{f.replace('_', ' ').toUpperCase()}</option>)}
        </select>
      </label>
      {format === 'text'
        ? <textarea aria-label="Your response" className={field} name="textContent" required rows={4} placeholder="Write your response" />
        : <input aria-label="Your file" className={field} key={format} required name="file" type="file" accept={accept[format]} />}
      <button className={button} disabled={busy}>{busy ? 'Submitting...' : work ? 'Replace submission' : 'Submit assignment'}</button>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
    </form>}
  </section>;
}

function QuizCard({ item, base, refresh }: Controls & { item: Quiz }) {
  const [attempt, setAttempt] = useState<Attempt>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const active = item.attempts[0]?.status === 'in_progress';
  const limited = !!item.maxAttempts && item.attempts.length >= item.maxAttempts && !active;
  useEffect(() => {
    if (!attempt) return;
    const timer = window.setInterval(() => {
      const left = Math.ceil((Date.parse(attempt.expiresAt) - Date.now()) / 1000);
      setSeconds(Math.max(0, left));
      if (left <= 0) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  }, [attempt]);
  async function start() {
    setBusy(true);
    setError('');
    try {
      const result = await authService.request<Attempt>(base + '/quizzes/' + item.id + '/generate', {method:'POST'});
      setSeconds(Math.max(0, Math.ceil((Date.parse(result.expiresAt) - Date.now()) / 1000)));
      setAttempt(result);
    } catch (e) { setError(message(e)); refresh(); }
    finally { setBusy(false); }
  }
  return <section className={panel}>
    <Heading item={item} />
    <p>{item.count} questions · {item.minutes} min · Pass at {item.passingPercentage}% · {item.maxAttempts || 'Unlimited'} attempts</p>
    {attempt ? seconds > 0 ? <form className="space-y-5" onSubmit={async event => {
      event.preventDefault();
      const answers = Object.fromEntries(new FormData(event.currentTarget));
      setBusy(true);
      setError('');
      try {
        await authService.request(base + '/attempts/' + attempt.attemptId + '/submit',
          {method:'POST', body:JSON.stringify({answers})});
        setAttempt(undefined);
        refresh();
      } catch (e) { setError(message(e)); }
      finally { setBusy(false); }
    }}>
      <p className="font-mono text-amber-300">Time left {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</p>
      {attempt.questions.map((q, i) => <fieldset key={q.questionId} className="space-y-2">
        <legend className="font-semibold text-white">{i + 1}. {q.questionText}</legend>
        {q.options.map(o => <label key={o.key} className="block p-3 bg-slate-950 rounded-xl cursor-pointer">
          <input required type="radio" name={q.questionId} value={o.key} className="mr-3"/>{o.text}
        </label>)}
      </fieldset>)}
      <button disabled={busy} className={button}>Submit quiz</button>
    </form> : <button className={button} onClick={() => { setAttempt(undefined); refresh(); }}>Time expired · Show attempts</button>
      : item.availability === 'available' && (limited ? <p>Attempt limit reached.</p> :
        <button disabled={busy} className={button} onClick={start}>{active ? 'Resume quiz' : 'Start quiz'}</button>)}
    {error && <p role="alert" className="text-rose-300">{error}</p>}
    <div role="status" className="space-y-2">
      {item.attempts.map(a => <p key={a.number}>Attempt {a.number} · {a.status === 'submitted'
        ? (a.passed ? 'Passed' : 'Failed') + ' · ' + a.score + '/' + a.maxScore + ' (' + a.percentage + '%)'
        : a.status.replace('_',' ')}</p>)}
    </div>
  </section>;
}

export function ModuleAssessments({ type, data, error, base, refresh }: Controls & {
  type: 'quiz' | 'assignment'; data?: Activities; error?: string;
}) {
  if (error) return <div role="alert" className={panel}>{error} <button onClick={refresh}>Retry</button></div>;
  if (!data) return <p role="status" className={panel}>Loading activities...</p>;
  const cards = type === 'assignment'
    ? data.assignments.map(item => <AssignmentCard key={item.id} item={item} base={base} refresh={refresh}/>)
    : data.quizzes.map(item => <QuizCard key={item.id} item={item} base={base} refresh={refresh}/>);
  return cards.length ? <div className="space-y-4">{cards}</div> :
    <p className={panel}>No {type === 'quiz' ? 'quizzes' : 'assignments'} published for this module.</p>;
}
