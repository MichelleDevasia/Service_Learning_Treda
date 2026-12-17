import { useEffect, useRef, useState } from 'react';
import { adminAuthService as api } from '../../services/adminAuthService';

const root = '/api/v1/admin/certificate-templates';
const control = 'rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white hover:border-teal-400 disabled:opacity-50';
const primary = 'rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-600 disabled:opacity-50';
const input = 'w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white';
const labels = {student:'Student name', course:'Course name', date:'Completion date', id:'Certificate ID',
  institution:'Institution name', instructor:'Instructor name', text:'Static text', qr:'QR code', signature:'Signature', logo:'Logo'};
type Kind = keyof typeof labels;
type Box = {kind:Kind; x:number; y:number; w:number; h:number; size:number; font:string; color:string;
  align:string; bold:boolean; visible:boolean; text:string; asset:string|null};
type Template = {id:string; name:string; versionId:string; version:number; type:string; width:number; height:number;
  filename:string; orientation:string; uploadedBy:string; uploadedAt:string; active:boolean; fields:Box[]};
type Setting = Template & {override:Box[]|null; revision:string};
type Course = {courseId:string; title:string};
const settingsPath = (course:Course) => '/api/v1/admin/courses/' + course.courseId + '/certificate-settings';
const versionPath = (template:Template) => root + '/versions/' + template.versionId;
const message = (e:unknown) => e instanceof Error ? e.message : 'Could not save. Please retry.';

export function CertificateSettings(course:Course) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return <div className="my-4">
    <button type="button" className={control} onClick={() => { setOpen(true); dialog.current?.showModal(); }}>Certificate Settings</button>
    <dialog aria-label="Certificate Settings" className="m-auto max-h-[92vh] w-[96vw] overflow-auto rounded-2xl bg-slate-950 p-5 text-white backdrop:bg-black/75"
      ref={dialog} onClose={() => setOpen(false)}>
      <button type="button" className={control + ' float-right'} onClick={() => dialog.current?.close()}>Close</button>
      {open && <CertificateLibrary course={course} />}
    </dialog>
  </div>;
}

export function CertificateLibrary({course}:{course?:Course}) {
  const [library, setLibrary] = useState<Template[]>([]);
  const [setting, setSetting] = useState<Setting|null>(null);
  const [selected, select] = useState<Template|null>(null);
  const [fields, setFields] = useState<Box[]>([]);
  const [query, search] = useState('');
  const [name, rename] = useState('');
  const [uploadName, setUploadName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);
  const [revision, reload] = useState(0);

  function choose(item:Template|null, layout?:Box[]|null) {
    select(item);
    setFields(layout ?? item?.fields ?? []);
    rename(item?.name ?? '');
    setNotice('');
    setError('');
  }

  useEffect(() => {
    const controller = new AbortController();
    const options = {signal:controller.signal};
    Promise.all([api.request<Template[]>(root, options), course ? api.request<Setting|null>(settingsPath(course), options) : null])
      .then(([items, current]) => {
        if (controller.signal.aborted) return;
        setLibrary(items);
        setSetting(current);
        choose(current, current?.override);
        setReady(true);
      }).catch(e => { if (!controller.signal.aborted) setError(message(e)); });
    return () => controller.abort();
  }, [course, revision]);

  async function run(action:()=>Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); } catch (e) { setError(message(e)); } finally { setBusy(false); }
  }
  function remember(item:Template) {
    setLibrary(prev => [item, ...prev.filter(t => t.id !== item.id)]);
    choose(item);
  }
  function upload(file:File, replacing=false) {
    void run(async () => {
      const body = new FormData();
      body.append('file', file);
      body.append('name', uploadName.trim() || file.name);
      remember(await api.request<Template>(replacing && selected ? versionPath(selected) + '/replace' : root, {method:'POST', body}));
      setUploadName('');
      setNotice('Saved to the library. Review the layout below.');
    });
  }
  function update(item:Template, change:Partial<Template>) {
    void run(async () => {
      await api.request(root + '/' + item.id, {method:'PATCH', body:JSON.stringify(change)});
      setLibrary(prev => prev.map(t => t.id === item.id ? {...t,...change} : t));
      if (selected?.id === item.id) select({...selected,...change});
      setNotice('Library updated.');
    });
  }
  async function assign(item:Template|null, override:Box[]|null) {
    if (!course) return;
    const saved = await api.request<Setting|null>(settingsPath(course), {method:'PUT', body:JSON.stringify({
      versionId:item?.versionId ?? null, revision:setting?.revision ?? null, override:override ? {fields:override} : null,
    })});
    setSetting(saved);
    choose(saved, saved?.override);
    setNotice('Certificate settings saved for ' + course.title + '.');
  }
  const matches = library.filter(t => (!course || t.active) && t.name.toLowerCase().includes(query.trim().toLowerCase()));
  const changed = selected && JSON.stringify(fields) !== JSON.stringify(selected.fields);
  return <fieldset disabled={busy} className="min-w-0 space-y-4 text-left text-sm text-slate-200">
    <h2 className="text-xl font-bold text-white">{course ? 'Certificate Settings · ' + course.title : 'Certificate Template Library'}</h2>
    {course && ready && <p>Assigned · {setting ? setting.name + ' v' + setting.version + (setting.override ? ' · Course layout' : ' · Library layout') : 'TREDA default'}
      {setting && <button type="button" className="ml-4 underline" onClick={() => void run(() => assign(null,null))}>Restore TREDA default</button>}</p>}
    <div className="flex flex-wrap items-center gap-3">
      <input className={input + ' max-w-xs'} type="search" placeholder="Search templates" aria-label="Search templates" value={query} onChange={e=>search(e.target.value)} />
      <button type="button" className={control} onClick={() => { setReady(false); reload(v=>v+1); }}>Refresh</button>
      <input className={input + ' max-w-xs'} placeholder="New template name" aria-label="New template name" maxLength={150} value={uploadName} onChange={e=>setUploadName(e.target.value)} />
      <FileButton title="Upload template" onFile={upload} />
    </div>
    <p className="text-xs text-slate-400">Single-page PDF, PNG or JPEG · 10 MB maximum. Archived designs stay available to existing courses.</p>
    {ready && <div className="grid max-h-60 gap-2 overflow-auto md:grid-cols-2 xl:grid-cols-3">
      {!matches.length && <span>No matching templates.</span>}
      {matches.map(item => <div key={item.id} className={'rounded-xl border p-3 ' + (selected?.versionId===item.versionId ? 'border-teal-400 bg-teal-950' : 'border-slate-700 bg-slate-900')}>
        <button type="button" className="block w-full break-words text-left" onClick={() => choose(item)}>
          <strong>{item.name} · v{item.version}</strong>
          <span className="block text-xs text-slate-300">{item.type.toUpperCase()} · {item.orientation} · {Math.round(item.width)} × {Math.round(item.height)} pt</span>
          <span className="block text-xs text-slate-400">{item.uploadedBy} · {new Date(item.uploadedAt).toLocaleDateString()}</span>
          <span className="text-teal-300">{item.active ? 'Select and preview' : 'Archived · Preview'}</span>
        </button>
        {!course && <button type="button" className="mt-2 underline" onClick={()=>update(item,{active:!item.active})}>{item.active?'Archive':'Reactivate'}</button>}
      </div>)}
    </div>}
    {busy && <p role="status">Saving…</p>}
    {error && <p role="alert" className="text-rose-300">{error}</p>}
    {notice && <p role="status" className="text-emerald-300">{notice}</p>}
    {ready && selected && <>
      <div className="flex flex-wrap items-center gap-2">
        <strong>{selected.name} · v{selected.version}</strong>
        {!course && <>
          <input className={input+' max-w-xs'} aria-label="Template name" value={name} maxLength={150} onChange={e=>rename(e.target.value)} />
          <button type="button" className={control} onClick={()=>update(selected,{name:name.trim()})}>Rename</button>
          {selected.active && <FileButton title="Replace background as new version" onFile={file=>upload(file,true)} />}
        </>}
      </div>
      <Editor key={selected.versionId} template={selected} fields={fields} change={setFields} run={run} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={control} onClick={()=>setFields(selected.fields)}>Reset to library layout</button>
        {course ? <button type="button" className={primary} onClick={()=>void run(()=>assign(selected,changed?fields:null))}>
          {changed ? 'Save layout for this course only' : 'Assign this library version'}</button>
        : <button type="button" disabled={!selected.active || !changed} className={primary} onClick={()=>void run(async()=>{
          remember(await api.request<Template>(versionPath(selected)+'/layout',{method:'POST',body:JSON.stringify({fields})}));
          setNotice('Shared version saved. Existing course assignments keep their selected version.');
        })}>Save new shared version</button>}
      </div>
      <p className="text-xs text-slate-400">{course ? 'Edits here apply only to this course. Edit shared defaults in Certificate Template Library.' :
        'For a course-specific layout, open Courses LMS → Certificate Settings. Shared changes create a new version for future assignments.'}</p>
    </>}
  </fieldset>;
}

function FileButton({title,onFile,image=false}:{title:string; onFile:(file:File)=>void; image?:boolean}) {
  const ref = useRef<HTMLInputElement>(null);
  return <>
    <input ref={ref} hidden type="file" accept={image?'.png,.jpg,.jpeg':'.pdf,.png,.jpg,.jpeg'} onChange={e=>{
      const file=e.target.files?.[0];
      e.target.value='';
      if(file) onFile(file);
    }} />
    <button type="button" className={control} onClick={()=>ref.current?.click()}>{title}</button>
  </>;
}

function Editor({template, fields, change, run}:{template:Template; fields:Box[]; change:(fields:Box[])=>void; run:(fn:()=>Promise<void>)=>Promise<void>}) {
  const [index, focus] = useState(0);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [guides, setGuides] = useState(true);
  const drag = useRef<{x:number;y:number}|null>(null);
  const board = useRef<HTMLDivElement>(null);
  const current = fields[index] ? index : 0;
  const field = fields[current];
  const path = versionPath(template)+'/preview';

  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const blob=await api.request(path,{method:'POST',body:JSON.stringify({fields}),signal:controller.signal},'blob');
        if (!controller.signal.aborted) {
          setUrl(URL.createObjectURL(blob));
          setError('');
        }
      } catch(e) { if(!controller.signal.aborted) setError(message(e)); }
    },220);
    return ()=>{ clearTimeout(timer); controller.abort(); };
  },[fields,path]);
  useEffect(()=>()=>{if(url) URL.revokeObjectURL(url);},[url]);

  function patch(values:Partial<Box>, at=current) {
    const next={...fields[at],...values};
    next.x=Math.max(0,Math.min(1-next.w,next.x));
    next.y=Math.max(0,Math.min(1-next.h,next.y));
    change(fields.map((box,i)=>i===at?next:box));
  }
  function add(kind:Kind,asset:string|null=null) {
    change([...fields,{...fields[0],kind,asset,x:.1,y:.1,w:.25,h:.15,visible:true,text:kind==='text'?'Additional text':''}]);
    focus(fields.length);
    setGuides(true);
  }
  function addImage(kind:Kind,file:File) {
    void run(async()=>{
      const body=new FormData();
      body.append('file',file);
      const result=await api.request<{id:string}>(root+'/images',{method:'POST',body});
      add(kind,result.id);
    });
  }
  const extra=['text','logo','signature','qr'].includes(field.kind);
  return <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <strong>Sample preview</strong>
        <button type="button" className={control} onClick={()=>setGuides(!guides)}>{guides?'Hide guides':'Show guides'}</button>
        <button type="button" className={control} onClick={()=>void run(async()=>{
          const blob=await api.request(path+'?pdf=true',{method:'POST',body:JSON.stringify({fields})},'blob');
          const link=document.createElement('a');
          link.href=URL.createObjectURL(blob);
          link.download='TREDA-sample.pdf';
          link.click();
          setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        })}>Sample PDF</button>
      </div>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      <div ref={board} className="relative mx-auto select-none bg-white" style={{aspectRatio:template.width/template.height,maxWidth:Math.min(1100,650*template.width/template.height)}}>
        {url ? <img src={url} alt="Certificate with sample details" draggable={false} className="absolute inset-0 h-full w-full" /> : <p className="text-slate-800">Rendering preview…</p>}
        {guides && fields.map((box,i)=>box.visible && <button type="button" key={i} aria-label={'Move '+labels[box.kind]}
          title={labels[box.kind]} style={{position:'absolute',left:box.x*100+'%',top:box.y*100+'%',width:box.w*100+'%',height:box.h*100+'%',
            touchAction:'none',cursor:'move',border:i===current?'2px solid #0d9488':'1px dashed #64748b',zIndex:i===current?2:1}}
          onPointerDown={e=>{
            focus(i);
            const rect=e.currentTarget.getBoundingClientRect();
            drag.current={x:e.clientX-rect.left,y:e.clientY-rect.top};
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onLostPointerCapture={()=>{drag.current=null;}}
          onPointerMove={e=>{
            if(!drag.current || !board.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const bounds=board.current.getBoundingClientRect();
            patch({x:(e.clientX-bounds.left-drag.current.x)/bounds.width,y:(e.clientY-bounds.top-drag.current.y)/bounds.height},i);
          }} />)}
      </div>
      <p className="text-xs text-slate-400">Drag a field or adjust its box in percent. Longer names shrink to fit. The QR code opens public verification on issued certificates.</p>
    </div>
    <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-4">
      <label>Field<select className={input} value={current} onChange={e=>focus(Number(e.target.value))}>
        {fields.map((box,i)=><option key={i} value={i}>{labels[box.kind]} {i>=6?i-5:''} {box.visible?'':'(hidden)'}</option>)}
      </select></label>
      <label className="block"><input type="checkbox" checked={field.visible} onChange={e=>patch({visible:e.target.checked})}/> Visible</label>
      <div className="grid grid-cols-2 gap-2">
        {(['x','y','w','h'] as const).map((key,i)=><label key={key}>{['Left','Top','Width','Height'][i]} %
          <input className={input} type="number" step=".1" min={i<2?0:1} max={100} value={Number((field[key]*100).toFixed(2))}
            onChange={e=>patch({[key]:Math.min(1,Math.max(i<2?0:.01,Number(e.target.value)/100))})} /></label>)}
      </div>
      {field.kind==='text' && <input aria-label="Static text" className={input} value={field.text} maxLength={350} onChange={e=>patch({text:e.target.value})}/>}
      {!field.asset && field.kind!=='qr' && <>
        <label className="block">Font<select className={input} value={field.font} onChange={e=>patch({font:e.target.value})}>
          {['Helvetica','Times','Courier'].map(font=><option key={font}>{font}</option>)}</select></label>
        <div className="grid grid-cols-2 gap-3">
          <label>Size (pt)<input className={input} type="number" min={4} max={240} value={field.size} onChange={e=>patch({size:Math.max(4,Math.min(240,Number(e.target.value)))})}/></label>
          <label>Colour<input className="block h-9 w-full" type="color" value={field.color} onChange={e=>patch({color:e.target.value})}/></label>
          <label><input type="checkbox" checked={field.bold} onChange={e=>patch({bold:e.target.checked})}/> Bold</label>
          <select aria-label="Alignment" className={input} value={field.align} onChange={e=>patch({align:e.target.value})}>
            {['left','center','right'].map(a=><option key={a}>{a}</option>)}</select>
        </div>
      </>}
      {extra && <button type="button" className="text-rose-300" onClick={()=>{change(fields.filter((_,i)=>i!==current)); focus(0);}}>Remove element</button>}
      {fields.length<25 && <div className="flex flex-wrap gap-2 border-t border-slate-700 pt-3">
        <button type="button" className={control} onClick={()=>add('text')}>+ Text</button>
        <button type="button" className={control} onClick={()=>add('qr')}>+ QR code</button>
        <FileButton title="+ Logo" image onFile={file=>addImage('logo',file)}/>
        <FileButton title="+ Signature" image onFile={file=>addImage('signature',file)}/>
      </div>}
    </div>
  </div>;
}
