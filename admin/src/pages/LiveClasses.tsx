import {useEffect, useState} from 'react';
import {adminAuthService as api} from '../services/adminAuthService';
import {apiOrigin,ist,livePath,timeRange,useClasses,type LiveRow} from '../../../src/services/live';

type Scope={key:string;course:string;subject:string;teachers:{id:string;name:string}[];modules:string[]};
type Row=LiveRow & {key:string;teacherId:string;version:number};
type Report={total:number;present:number;absent:number;records:{studentId:string;email:string;name:string;status:string;joined:string|null}[]};
const button='inline-block rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 disabled:opacity-50';
const primary='rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-50';
const field='mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-white';
const message=(e:unknown)=>e instanceof Error?e.message:'Unable to complete this action.';

function Schedule({row,done}:{row?:Row;done:()=>void}) {
  const [options,setOptions]=useState<Scope[]>([]);
  const [key,setKey]=useState(row?.key||'');
  const [meet,setMeet]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [kind,setKind]=useState(row?.key.includes('/')?'Academic':'Community');
  const filtered=options.filter(s=>s.key.includes('/')===(kind==='Academic'));
  const scope=filtered.find(s=>s.key===key);
  useEffect(()=>{
    const controller=new AbortController();
    const config={signal:controller.signal};
    async function loadSchedule() {
      try {
        const [choices, details] = await Promise.all([
          api.request<Scope[]>(livePath+'/options',config),
          row ? api.request<{meet:string}>(livePath+'/'+row.id+'/edit',config) : null,
        ]);
        if (controller.signal.aborted) return;
        setOptions(choices);
        if (details) setMeet(details.meet);
        setError('');
      } catch (err) {
        if (!controller.signal.aborted) setError(message(err));
      }
    }
    void loadSchedule();
    return ()=>controller.abort();
  },[row]);
  return <form className="grid gap-4 rounded-2xl border border-slate-700 bg-slate-900 p-5 sm:grid-cols-2" onSubmit={async e=>{
    e.preventDefault();
    const values=Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);setError('');
    try {
      await api.request(livePath+(row?'/'+row.id:''),{method:row?'PUT':'POST',body:JSON.stringify({
        key,teacherId:values.teacher,title:values.title,description:values.description,subject:scope?.subject||values.subject,
        meet,version:row?.version||0,startsAt:values.date+'T'+values.start+':00+05:30',endsAt:values.date+'T'+values.end+':00+05:30'
      })});
      done();
    } catch(err){setError(message(err))} finally {setBusy(false)}
  }}>
    <h2 className="text-lg font-bold sm:col-span-2">{row?'Edit or reschedule':'Schedule Class'}</h2>
    <label>Audience<select className={field} disabled={!!row} value={kind} onChange={e=>{setKind(e.target.value);setKey('')}}><option>Academic</option><option>Community</option></select></label>
    <label>Course {kind==='Academic'?' / semester / cohort / subject':''}<select className={field} disabled={!!row} required value={key} onChange={e=>setKey(e.target.value)}>
      <option value="">Select course</option>{filtered.map(s=><option key={s.key} value={s.key}>{s.course} {s.subject}</option>)}</select></label>
    <label>Subject<input key={key} name="subject" list="modules" required maxLength={255} className={field} readOnly={!!scope?.subject} defaultValue={scope?.subject||row?.subject}/>
      <datalist id="modules">{scope?.modules.map(m=><option key={m} value={m}/>)}</datalist></label>
    <label>Teacher<select key={key+String(options.length)} name="teacher" className={field} required defaultValue={row?.teacherId||''}>
      <option value="">Select teacher</option>{scope?.teachers.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    <label>Class title<input name="title" className={field} required maxLength={160} defaultValue={row?.title}/></label>
    <label>Google Meet URL<input type="url" className={field} required value={meet} placeholder="https://meet.google.com/abc-defg-hij" onChange={e=>setMeet(e.target.value)}/></label>
    <label>Date (IST)<input name="date" type="date" className={field} required defaultValue={row&&ist(row.startsAt).slice(0,10)}/></label>
    <div className="grid grid-cols-2 gap-2"><label>Start (IST)<input name="start" type="time" className={field} required defaultValue={row&&ist(row.startsAt).slice(11)}/></label>
      <label>End (IST)<input name="end" type="time" className={field} required defaultValue={row&&ist(row.endsAt).slice(11)}/></label></div>
    <label className="sm:col-span-2">Description<textarea name="description" className={field} maxLength={4000} defaultValue={row?.description}/></label>
    {error&&<p role="alert" className="text-rose-300 sm:col-span-2">{error}</p>}
    <div className="sm:col-span-2"><p className="mb-3 text-slate-400">Saving sends a notification email to eligible learners.</p>
      <button className={primary} disabled={busy||!scope}>{row?'Save changes':'Schedule Class'}</button></div>
  </form>;
}

function Attendance({id}:{id:string}) {
  const [data,setData]=useState<Report>();
  const [error,setError]=useState('');
  const path=livePath+'/'+id+'/attendance';
  useEffect(()=>{
    const controller=new AbortController();
    const refresh=async()=>{
      const {signal}=controller;
      try {
        const report=await api.request<Report>(path,{signal});
        if (!signal.aborted) {setData(report);setError('')}
      } catch (err) {
        if (!signal.aborted) {setData(undefined);setError(message(err))}
      }
    };
    void refresh();
    const timer=window.setInterval(refresh,10000);
    return ()=>{controller.abort();clearInterval(timer)};
  },[path]);
  return <section className="mt-4 space-y-3 border-t border-slate-700 pt-4">
    <p>Join-based attendance. Google Meet participation is not verified.</p>
    {error&&<p role="alert">{error}</p>}
    {data&&<><p className="font-semibold">Enrolled {data.total} | Present {data.present} | Absent {data.absent}</p>
      {['xlsx','pdf'].map(ext=><button className={button} key={ext} onClick={()=>void api.downloadSubmission(path+'?format='+ext,'attendance-'+id+'.'+ext).catch(e=>setError(message(e)))}>Download {ext==='xlsx'?'Excel':'PDF'}</button>)}
      <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-left text-xs [&_td]:p-2 [&_th]:p-2"><thead><tr>{['Student','Student ID','Registered email','Status','Joined (IST)'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{data.records.map(r=><tr className="border-t border-slate-700" key={r.email}><td>{r.name}</td><td>{r.studentId}</td><td>{r.email}</td><td>{r.status}</td><td>{r.joined?ist(r.joined).replace('T',' '):'-'}</td></tr>)}</tbody></table></div></>}
  </section>;
}

export function LiveClasses({page,faculty=false}:{page:string;faculty?:boolean}) {
  const {rows,error,reload}=useClasses<Row>(api);
  const [editing,setEditing]=useState<Row>();
  const [report,setReport]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  async function action(row:Row,cmd:string) {
    if(!window.confirm(cmd+' class "'+row.title+'"?'))return;
    setBusy(true);
    try{
      await api.request(livePath+'/'+row.id+'/'+cmd,{method:'POST'});
      setNotice('Class updated.');reload();
    }catch(e){setNotice(message(e))}finally{setBusy(false)}
  }
  const shown=rows.filter(r=>page==='live-now'?r.state==='live':page==='live-overview'?['live','starting soon','scheduled'].includes(r.state):true);
  return <section className="min-w-0 space-y-4 text-left text-sm text-slate-100">
    <h1 className="text-xl font-bold">{faculty?'My Live Classes':page==='live-now'?'Live Now':'Live Classes'}</h1>
    {(notice||error)&&<p role="status" className="text-amber-300">{error||notice}</p>}
    {page==='live-overview'&&<div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{['scheduled','starting soon','live','completed','cancelled'].map(state=>
      <div key={state} className="rounded-xl bg-slate-800 p-4 capitalize">{state}<strong className="block text-2xl text-amber-300">{rows.filter(r=>r.state===state).length}</strong></div>)}</div>}
    {page==='live-schedule'||editing?<>{editing&&<button className={button} onClick={()=>setEditing(undefined)}>Back to classes</button>}
      <Schedule key={editing?.id||notice} row={editing} done={()=>{setNotice('Saved at '+new Date().toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})+' IST');setEditing(undefined);reload()}}/></>:
      <>{!shown.length&&<p>No classes in this view.</p>}{shown.map(r=>{
        const pending=['scheduled','starting soon'].includes(r.state);
        return <article key={r.id} className="rounded-2xl border border-slate-700 bg-slate-900 p-5">
          <p className={r.state==='live'?'font-bold uppercase text-teal-300':'font-bold uppercase text-amber-300'}>{r.state}</p>
          <h2 className="my-2 text-lg font-bold">{r.title}</h2><p>{r.course} / {r.subject}</p>
          <p>{r.teacher} | {timeRange(r)}</p><p className="my-2 break-words text-slate-400">{r.description}</p>
          <div className="flex flex-wrap gap-2">
            {(pending||r.state==='live')&&<a className={button} target="_blank" rel="noreferrer" href={apiOrigin+livePath+'/'+r.id+'/open'}>Open Google Meet</a>}
            {pending&&<button className={primary} disabled={busy} onClick={()=>void action(r,'start')}>Start Live Class</button>}
            {pending&&!faculty&&<><button className={button} onClick={()=>setEditing(r)}>Edit / Reschedule</button>
              <button className={button} disabled={busy} onClick={()=>void action(r,'cancel')}>Cancel class</button></>}
            {r.state==='live'&&<button className={primary} disabled={busy} onClick={()=>void action(r,'end')}>End Live Class</button>}
            {['live','completed'].includes(r.state)&&<button className={button} onClick={()=>setReport(report===r.id?'':r.id)}>Attendance report</button>}
          </div>
          {report===r.id&&<Attendance id={r.id}/>}
        </article>
      })}</>}
  </section>;
}
