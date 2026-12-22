import { ThemeToggle } from '../../../src/components/theme/ThemeToggle';
import { NotificationInbox } from '../../../src/components/common/NotificationInbox';
import { useEffect, useState } from 'react';
import {LiveClasses} from './LiveClasses';
import { adminAuthService as api } from '../services/adminAuthService';
import type { Grant } from '../components/users/FacultyPermissions';

const root = '/api/v1/faculty/classes';
const button = 'rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40';
const field = 'block w-full rounded-lg border border-slate-700 bg-slate-950 p-2 mt-1 text-white';
const card = 'space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-5';
type Session = {id:string; title:string; startsAt:string; location:string; cancelled:boolean};
type Student = {enrolmentId:string; name:string; status:string|null};
type Paper = {id:string; title:string; name:string; maximum:number; text?:string; file?:string; marks?:number; feedback?:string; status?:string};
type Post = {id:string; title:string; body:string; authorName:string; replyCount:number; hidden:boolean};
type Page = {items:Post[]; nextOffset:number|null};

function message(error: unknown) {
  if (!(error instanceof Error)) return 'Request failed.';
  try {return JSON.parse(error.message)[0].msg as string;}
  catch {return error.message;}
}

function useData<T>(path:string) {
  const [data,setData] = useState<T>();
  const [notice,setNotice] = useState('');
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [revision,setRevision] = useState(0);
  const refresh = () => setRevision(v => v + 1);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setData(undefined);
    api.request<T>(path, {signal:controller.signal})
      .then(res => {if (!controller.signal.aborted) setData(res);})
      .catch(err => {if (!controller.signal.aborted) setNotice(message(err));})
      .finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  }, [path, revision]);
  async function save(url:string, method:string, body:object) {
    setBusy(true); setNotice('');
    try {
      await api.request(url,{method,body:JSON.stringify(body)});
      setNotice('Saved.');
      refresh();
    } catch (err) {setNotice(message(err));}
    finally {setBusy(false);}
  }
  return {data, save, refresh, busy, setNotice, status:<p role="status" className="text-amber-200">
    {loading ? 'Loading…' : busy ? 'Saving…' : notice}</p>};
}

function Attendance({path}:{path:string}) {
  const {data,save,status,busy} = useData<Student[]>(path);
  return <div>{status}{data && (data.length ? <form className="space-y-3" onSubmit={e => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void save(path,'PUT',{entries:data.map(s => ({enrolmentId:s.enrolmentId,status:form.get(s.enrolmentId) || null}))});
  }}>
    {data.map(s => <label className="flex items-center justify-between gap-3" key={s.enrolmentId}>{s.name}
      <select className="rounded bg-slate-950 p-2" name={s.enrolmentId} defaultValue={s.status || ''}>
        <option value="">Unmarked</option><option value="present">Present</option>
        <option value="absent">Absent</option><option value="excused">Excused</option>
      </select></label>)}
    <button disabled={busy} className={button}>Save attendance</button>
  </form> : 'No eligible students.')}</div>;
}

function Timetable({grant,path}:{grant:Grant;path:string}) {
  const {data,save,status,busy} = useData<Session[]>(path);
  const [opened,setOpened] = useState('');
  return <div className="space-y-4">{status}
    {grant.permissions.includes('schedule') && <form className={card} onSubmit={e => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      void save(path,'POST',{mappingId:grant.mappingId, academicYearId:grant.yearId, title:form.get('title'),
        location:form.get('location'), startsAt:new Date(String(form.get('start'))).toISOString(),
        endsAt:new Date(String(form.get('end'))).toISOString()});
    }}>
      <h2 className="font-bold">Schedule a class</h2>
      <label className="block">Class title<input required name="title" maxLength={160} className={field}/></label>
      <label className="block">Location<input name="location" maxLength={160} className={field}/></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Starts<input required type="datetime-local" name="start" className={field}/></label>
        <label>Ends<input required type="datetime-local" name="end" className={field}/></label>
      </div>
      <button disabled={busy} className={button}>Schedule class</button>
    </form>}
    {data?.length === 0 && <p>No classes scheduled.</p>}
    {data?.map(s => <article key={s.id} className={card}>
      <h3>{s.title} · {new Date(s.startsAt).toLocaleString()} · {s.location}</h3>
      {s.cancelled ? 'Cancelled' : grant.permissions.includes('attendance') &&
        <button className={button} onClick={() => setOpened(opened === s.id ? '' : s.id)}>
          {opened === s.id ? 'Close roster' : 'Attendance'}</button>}
      {opened === s.id && <Attendance path={path+'/'+s.id}/>}
    </article>)}
  </div>;
}

function Marking({path,exam}:{path:string;exam:boolean}) {
  const {data,save,status,busy,setNotice} = useData<Paper[]>(path);
  return <div className="space-y-4">{status}
    {exam && <p>Enter draft marks for completed exams. An administrator reviews and releases them.</p>}
    {data?.length === 0 && <p>{exam ? 'No exam marks pending.' : 'No submissions for this class.'}</p>}
    {data?.map(row => <form key={row.id} className={card} onSubmit={e => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      void save(path+'/'+row.id,exam ? 'POST' : 'PUT', {marks:Number(form.get('marks')),
        ...(!exam && {feedback:form.get('feedback')})});
    }}>
      <h3 className="font-semibold">{row.title} · {row.name} {row.status && '· '+row.status}</h3>
      {row.text && <p className="whitespace-pre-wrap break-words">{row.text}</p>}
      {row.file && <button type="button" className="text-teal-300 underline"
        onClick={() => void api.downloadSubmission(path+'/'+row.id,row.file!).catch(err => setNotice(message(err)))}>Download {row.file}</button>}
      <label className="block">Marks out of {row.maximum}
        <input type="number" required min={0} max={row.maximum} className={field} name="marks" defaultValue={row.marks ?? ''}/></label>
      {!exam && <label className="block">Feedback<textarea name="feedback" maxLength={5000} className={field} defaultValue={row.feedback ?? ''}/></label>}
      <button className={button} disabled={busy}>{exam ? 'Save draft marks' : 'Save grade and feedback'}</button>
    </form>)}
  </div>;
}

function Discussion({grant,path,parent}:{grant:Grant;path:string;parent?:string}) {
  const [offset,setOffset] = useState(0);
  const [thread,setThread] = useState('');
  const {data,save,status,busy} = useData<Page>(path+'?offset='+offset+(parent ? '&parentId='+parent : ''));
  return <div className="space-y-3">{status}
    {!parent && !data?.items.length && <p>No discussion threads.</p>}
    {data?.items.map(post => <article key={post.id} className={card}>
      <h3 className="font-semibold">{post.title} · {post.authorName} {post.hidden && '(Hidden)'}</h3>
      <p className="whitespace-pre-wrap break-words">{post.body}</p>
      <div className="flex flex-wrap gap-2">
        {!parent && <button className={button} onClick={() => setThread(thread === post.id ? '' : post.id)}>
          {thread === post.id ? 'Close' : 'Replies ('+post.replyCount+')'}</button>}
        {grant.permissions.includes('moderate') && <button className={button} disabled={busy}
          onClick={() => void save(path+'/'+post.id,'PATCH',{hidden:!post.hidden})}>{post.hidden ? 'Restore' : 'Hide'}</button>}
      </div>
      {thread === post.id && <>
        <Discussion grant={grant} path={path} parent={post.id}/>
        {!post.hidden && grant.permissions.includes('discussions') && <form className="space-y-2" onSubmit={e => {
          e.preventDefault();
          void save(path+'/'+post.id,'POST',{body:new FormData(e.currentTarget).get('body')});
        }}>
          <textarea name="body" aria-label="Reply" required maxLength={5000} className={field}/>
          <button className={button} disabled={busy}>Post reply</button>
        </form>}
      </>}
    </article>)}
    {offset > 0 && <button className={button} onClick={() => setOffset(offset-20)}>Previous</button>}
    {data?.nextOffset != null && <button className={button} onClick={() => setOffset(data.nextOffset!)}>Next</button>}
  </div>;
}

function ClassWork({grant}:{grant:Grant}) {
  const p = grant.permissions;
  const tabs = [
    {key:'sessions', label:'Classes', show:p.includes('attendance') || p.includes('schedule')},
    {key:'submissions', label:'Assignments', show:p.includes('grade')},
    {key:'posts', label:'Discussion', show:p.includes('discussions') || p.includes('moderate')},
    {key:'exams', label:'Exam marks', show:p.includes('examMarks')},
  ].filter(t => t.show);
  const [tab,setTab] = useState(tabs[0]?.key);
  const path = root+'/'+grant.id+'/'+tab;
  return <>
    <nav className="flex flex-wrap gap-2">{tabs.map(t => <button key={t.key} aria-pressed={tab===t.key}
      className={tab===t.key ? button : 'rounded-lg bg-slate-800 px-4 py-2'} onClick={() => setTab(t.key)}>{t.label}</button>)}</nav>
    {tab==='sessions' && <Timetable grant={grant} path={path}/>}
    {tab==='posts' && <Discussion grant={grant} path={path}/>}
    {(tab==='submissions' || tab==='exams') && <Marking key={tab} path={path} exam={tab==='exams'}/>}
  </>;
}

export function FacultyWorkspace({logout}:{logout:()=>Promise<void>}) {
  const {data,status,refresh} = useData<Grant[]>(root);
  const [id,setId] = useState('');
  const current = data?.find(g => g.id===id) || data?.[0];
  return <main className="min-h-screen bg-slate-950 text-slate-100 text-sm">
    <div className="mx-auto max-w-4xl space-y-5 p-5 sm:p-8">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-4">
        <div className="mr-auto w-full break-words sm:w-auto"><p className="text-xs font-bold tracking-widest text-amber-400">TREDA · FACULTY</p>
          <h1 className="mt-1 text-xl font-bold">{api.getCurrentAdmin()?.name}</h1></div>
        <ThemeToggle />
        <NotificationInbox api={api} />
        <button className={button} onClick={logout}>Sign out</button>
      </header>{status}
      <LiveClasses page="live-all" faculty/>
      <div className="flex items-end gap-3">
        <label className="min-w-0 grow">Assigned class<select className={field} value={current?.id || ''} onChange={e=>setId(e.target.value)}>
          {data?.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
        </select></label>
        <button className={button} onClick={refresh}>Refresh</button>
      </div>
      {data?.length === 0 && <p>No academic permissions assigned. Contact the Super Administrator.</p>}
      {current && <ClassWork key={current.id} grant={current}/>}
    </div>
  </main>;
}
