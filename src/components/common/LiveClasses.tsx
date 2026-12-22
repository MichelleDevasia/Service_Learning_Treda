import { useStudentText } from '../../i18n/useStudentText';
import {useState} from 'react';
import {Video} from 'lucide-react';
import {authService} from '../../services/authService';
import {apiOrigin,livePath,timeRange,type LiveRow} from '../../services/live';

export function Join({row}:{row:LiveRow}) {
  const ui = useStudentText();
  if (row.state!=='live') return null;
  return <form method="post" action={apiOrigin+livePath+'/'+row.id+'/join'} target="_blank" rel="noopener noreferrer">
    <input type="hidden" name="csrf" value={authService.liveCsrf()}/>
    <button className="rounded-xl bg-teal-300 px-5 py-3 text-xs font-bold tracking-wide text-slate-950 hover:bg-teal-200">{ui("JOIN LIVE CLASS")}</button>
    <p className="mt-1 text-xs text-slate-300">{ui("Joining records attendance.")}</p>
  </form>;
}

export function LivePanel({rows,error,show}:{rows:LiveRow[];error:string;show:boolean}) {
  const ui = useStudentText();
  const [filter,setFilter]=useState('all');
  const active=rows.filter(r=>r.state==='live');
  const groups=['all','upcoming','starting soon','live','completed','cancelled'];
  const filtered=rows.filter(r=>filter==='all'||r.state===(filter==='upcoming'?'scheduled':filter));
  return <>
    <div aria-live="polite" className="sticky top-0 z-20 max-h-[45vh] overflow-auto">{active.map(r=><section key={r.id} className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-500 bg-teal-950 p-5 text-white">
      <div><p className="flex items-center gap-2 text-xs font-bold tracking-widest text-teal-300"><Video size={16}/> {ui("LIVE NOW")}</p>
        <h2 className="my-1 text-lg font-bold">{r.title}</h2><p className="text-sm">{r.teacher} | {timeRange(r)}</p></div><Join row={r}/>
    </section>)}</div>
    {show && <section className="space-y-4 text-left text-slate-100">
      <h1 className="text-2xl font-bold">{ui("Live Classes")}</h1>
      <p className="text-sm text-slate-400">{ui("Join-based attendance records your first click. Google Meet participation is not verified.")}</p>
      <nav className="flex flex-wrap gap-2">{groups.map(g=><button key={g} aria-pressed={filter===g} onClick={()=>setFilter(g)}
        className="rounded-full bg-slate-800 px-4 py-2 text-xs font-semibold capitalize aria-pressed:bg-teal-700">{ui(g)}</button>)}</nav>
      {error && <p role="alert">{ui(error)}</p>}
      {!error&&!filtered.length&&<p>{ui("No classes in this view.")}</p>}
      <div className="grid gap-4 xl:grid-cols-2">{filtered.map(r=><article key={r.id} className="space-y-2 rounded-2xl border border-slate-700 bg-slate-900 p-5 text-sm">
        <span className={r.state==='live'?'font-bold uppercase text-teal-300':'font-bold uppercase text-amber-300'}>{ui(r.state)}</span>
        <h2 className="text-lg font-semibold">{r.title}</h2>
        <p>{r.course} / {r.subject}</p><p>{r.teacher}</p><p>{timeRange(r)}</p>
        <p className="whitespace-pre-line break-words text-slate-400">{r.description}</p><Join row={r}/>
      </article>)}</div>
    </section>}
  </>;
}
