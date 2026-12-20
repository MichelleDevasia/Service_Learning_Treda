import { manipulate, fitImage, edges, type Edge } from './certificateGeometry';
import { useEffect, useRef, useState } from 'react';
import { adminAuthService as api } from '../../services/adminAuthService';

const root = '/api/v1/admin/certificate-templates';
const control = 'rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white hover:border-teal-400 disabled:opacity-50';
const primary = 'rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-600 disabled:opacity-50';
const input = 'w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white';
const labels = {student:'Student name', course:'Course name', date:'Completion date', id:'Certificate ID',
  institution:'Institution name', instructor:'Instructor name', text:'Static text', qr:'QR code', signature:'Signature', logo:'Logo'};
type Kind = keyof typeof labels;
const automatic: Kind[] = ['student', 'course', 'date', 'id', 'institution', 'instructor'];
type Styles = {groups:Record<string,string[]>; suggestions:{style:string; fonts:Partial<Record<Kind,string>>}; portal:string; api:string; prefix:string};
const dateFormats = {
  long:'19 December 2026', longUS:'December 19, 2026', short:'19 Dec 2026', shortUS:'Dec 19, 2026',
  dmy:'19/12/2026', mdy:'12/19/2026', dash:'19-12-2026', iso:'2026-12-19', ordinal:'19th December 2026',
};
type Box = {dateFormat?:keyof typeof dateFormats; cleanup?:number; fieldId?:string; italic?:boolean; lockAspect?:boolean; ink?:string; background?:string;
  opacity?:number; correction?:string; verification?:string; kind:Kind; x:number; y:number; w:number; h:number; size:number; font:string; color:string;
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
    <input ref={ref} hidden type="file" accept={image?'.png,.jpg,.jpeg,.svg':'.pdf,.png,.jpg,.jpeg'} onChange={e=>{
      const file=e.target.files?.[0];
      e.target.value='';
      if(file) onFile(file);
    }} />
    <button type="button" className={control} onClick={()=>ref.current?.click()}>{title}</button>
  </>;
}

function SignatureComparison({path,field}:{path:string;field:Box}) {
  const [url,setUrl]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const blob=await api.request(path,{method:'POST',body:JSON.stringify(field),signal:controller.signal},'blob');
        if (!controller.signal.aborted) {
          setUrl(URL.createObjectURL(blob));
          setError('');
        }
      } catch(e) { if (!controller.signal.aborted) {setUrl('');setError(message(e));} }
    },220);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[path,field]);
  useEffect(()=>()=>{if(url) URL.revokeObjectURL(url);},[url]);
  return <div className="text-center text-xs">
    <div className="grid grid-cols-2"><span>Original</span><span>Processed</span></div>
    {error ? <p role="alert">{error}</p> : url ? <img src={url} alt="Original signature on the left and processed signature on the right"
      className="w-full rounded border border-slate-600" style={{background:'repeating-conic-gradient(#94a3b8 0 25%,#64748b 0 50%) 0 0 / 12px 12px'}}/> : 'Preparing comparison...'}
  </div>;
}

function Editor({template, fields, change, run}:{template:Template; fields:Box[]; change:(fields:Box[])=>void; run:(fn:()=>Promise<void>)=>Promise<void>}) {
  const [index, focus] = useState(0);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [guides, setGuides] = useState(true);
  const drag = useRef<{x:number;y:number; box:Box; edge:Edge; pointer:number}|null>(null);
  const [styles,setStyles]=useState<Styles|null>(null);
  const [styleError,setStyleError]=useState('');
  const [rendered,setRendered]=useState<Box[]|null>(null);
  const board = useRef<HTMLDivElement>(null);
  const current = fields[index] ? index : 0;
  const field = fields[current];
  const path = versionPath(template)+'/preview';
  const isImage=field.kind==='logo'||field.kind==='signature';
  const locked=isImage && field.lockAspect!==false;
  const recommendation=styles?.suggestions.fonts[field.kind];
  const stylesPath=versionPath(template)+'/styles';
  useEffect(()=>{
    const controller=new AbortController();
    api.request<Styles>(stylesPath,{signal:controller.signal})
      .then(setStyles).catch(e=>{if(!controller.signal.aborted) setStyleError(message(e));});
    return ()=>controller.abort();
  },[stylesPath]);

  function recommendAll() {
    if (!styles || !window.confirm('Replace the fonts for all dynamic fields in this draft with the recommendations?')) return;
    change(fields.map(box=>({...box,font:styles.suggestions.fonts[box.kind]??box.font})));
  }
  useEffect(()=>{
    if(rendered===fields) return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const blob=await api.request(path,{method:'POST',body:JSON.stringify({fields}),signal:controller.signal},'blob');
        if (!controller.signal.aborted) {
          setUrl(URL.createObjectURL(blob)); setRendered(fields);
          setError('');
        }
      } catch(e) { if(!controller.signal.aborted) {setUrl("");setError(message(e));} }
    },rendered===null ? 0 : 220);
    return ()=>{ clearTimeout(timer); controller.abort(); };
  },[fields,path,rendered]);
  useEffect(()=>()=>{if(url) URL.revokeObjectURL(url);},[url]);

  function patch(values:Partial<Box>, at=current) {
    const next={...fields[at],...values};
    next.x=Math.max(0,Math.min(1-next.w,next.x));
    next.y=Math.max(0,Math.min(1-next.h,next.y));
    change(fields.map((box,i)=>i===at?next:box));
  }
  function add(kind:Kind) {
    const i=automatic.indexOf(kind);
    const box:Box={fieldId:crypto.randomUUID(),kind,x:.08,y:[.32,.46,.62,.86,.08,.73][i]??.2,
      w:.84,h:.09,size:[32,23,16,12,20,16][i]??18,font:'Helvetica',color:'#163E39',align:'center',
      bold:kind==='student',visible:true,text:kind==='text'?'Additional text':'',asset:null};
    if (['signature','logo','qr'].includes(kind)) Object.assign(box,{x:kind==='signature' ? .6 : .05,
      y:kind==='logo' ? .05 : .74,w:.22,h:.16,lockAspect:true});
    if (kind==='signature') Object.assign(box,{ink:'auto',background:'auto'});
    if (kind==='qr') box.correction='Q';
    change([...fields,box]);
    focus(fields.length);
    setGuides(true);
  }
  function uploadImage(file:File) {
    void run(async()=>{
      const body=new FormData();
      body.append('file',file);
      const result=await api.request<{id:string;aspect:number}>(root+'/images',{method:'POST',body});
      const geometry=locked ? fitImage(field,result.aspect,template.width/template.height) : {};
      patch({...geometry,...(field.kind==='signature' ? {background:'auto',ink:'auto',opacity:1,cleanup:38} : {}),asset:result.id,visible:true});
    });
  }
  function numberChange(key:'x'|'y'|'w'|'h', value:number) {
    if (key==='x'||key==='y') patch({[key]:value});
    else patch(manipulate(field,key==='w'?'e':'s',value-field.w,value-field.h,locked));
  }
  const missing = automatic.filter(kind => !fields.some(box => box.kind === kind));
  const lastVisible = field.visible && automatic.includes(field.kind) &&
    !fields.some((box, i) => i !== current && box.visible && automatic.includes(box.kind));

  function removeField(target:Box) {
    const at = fields.findIndex(box=>target.fieldId ? box.fieldId===target.fieldId : box===target);
    if (at<0 || (at===current && lastVisible)) return;
    drag.current=null;
    const next=fields.filter((_,i)=>i!==at);
    setUrl('');
    setRendered(null);
    setError('');
    change(next);
    focus(at===current ? 0 : current - Number(at<current));
  }

  function restoreField(kind: Kind) {
    if (!missing.includes(kind)) return;
    add(kind);
  }
  return <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
    <div className="min-w-0 space-y-3 self-start lg:sticky lg:top-20">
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
      <div className="h-4 text-xs text-teal-300">{url && rendered!==fields && 'Updating preview...'}</div>
      <div ref={board} className="relative mx-auto select-none bg-white" style={{aspectRatio:template.width/template.height,maxWidth:Math.min(1100,650*template.width/template.height)}}>
        {url ? <img src={url} alt="Certificate with sample details" draggable={false} className="absolute inset-0 h-full w-full" /> : <p className="text-slate-800">{error ? 'Preview unavailable. Correct the field settings above.' : 'Rendering preview...'}</p>}
        {guides && fields.map((box,i)=>box.visible && <button type="button" key={box.fieldId??box.kind+i} aria-label={'Move '+labels[box.kind]}
          title={labels[box.kind]} style={{position:'absolute',left:box.x*100+'%',top:box.y*100+'%',width:box.w*100+'%',height:box.h*100+'%',
            touchAction:'none',cursor:'move',border:i===current?'2px solid #0d9488':'1px dashed #64748b',zIndex:i===current?2:1}}
          onPointerDown={e=>{
            if(!e.isPrimary || e.button!==0 || !board.current) return;
            e.preventDefault();
            focus(i);
            const bounds=board.current.getBoundingClientRect();
            drag.current={x:(e.clientX-bounds.left)/bounds.width,y:(e.clientY-bounds.top)/bounds.height,
              box,edge:((e.target as HTMLElement).dataset.edge as Edge)||'move',pointer:e.pointerId};
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onLostPointerCapture={e=>{if(drag.current?.pointer===e.pointerId) drag.current=null;}}
          onPointerMove={e=>{
            const start=drag.current;
            if(!start || start.pointer!==e.pointerId || !board.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const bounds=board.current.getBoundingClientRect();
            const dx=(e.clientX-bounds.left)/bounds.width-start.x;
            const dy=(e.clientY-bounds.top)/bounds.height-start.y;
            const keep=['logo','signature'].includes(start.box.kind) && start.box.lockAspect!==false;
            patch(manipulate(start.box,start.edge,dx,dy,keep),i);
          }}>
          {i===current && edges.map(edge=><span key={edge} data-edge={edge}
            className="absolute h-3 w-3 rounded-sm border border-white bg-teal-600 shadow"
            style={{touchAction:'none',cursor:edge+'-resize',transform:'translate(-50%, -50%)',
              left:edge.includes('w')?'0%':edge.includes('e')?'100%':'50%',
              top:edge.includes('n')?'0%':edge.includes('s')?'100%':'50%'}} />)}
        </button>)}
      </div>
      <p className="text-xs text-slate-400">Drag to move. Use the eight handles to resize. Longer names shrink to fit. The QR code opens public verification on issued certificates.</p>
    </div>
    <div className="space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-4">
      <label>Field<select className={input} value={current} onChange={e=>focus(Number(e.target.value))}>
        {fields.map((box,i)=><option key={i} value={i}>{labels[box.kind]} {automatic.includes(box.kind) ? '' : fields.slice(0,i+1).filter(b=>b.kind===box.kind).length} {box.visible?'':'(hidden)'}</option>)}
      </select></label>
      <div className="flex items-center justify-between gap-2">
        <label><input type="checkbox" disabled={lastVisible} checked={field.visible} onChange={e=>patch({visible:e.target.checked})}/> Visible</label>
        <button type="button" disabled={lastVisible} className="text-rose-300 disabled:opacity-50" onClick={()=>removeField(field)}>Delete field</button>
      </div>
      {fields.some(box=>!automatic.includes(box.kind)) && <div className="space-y-1 text-xs">
        <strong>Added elements</strong>
        {fields.map((box,i)=>{
          if(automatic.includes(box.kind)) return null;
          const name=labels[box.kind]+' '+fields.slice(0,i+1).filter(b=>b.kind===box.kind).length;
          return <div key={box.fieldId??i} className={'flex items-center gap-2 rounded px-2 py-1 '+(i===current?'bg-teal-950':'bg-slate-950')}>
            <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={()=>{focus(i);setGuides(true);}}>
              {name}{box.text?' - '+box.text:''}
            </button>
            <button type="button" aria-label={'Delete '+name} className="p-1 text-rose-300" onClick={()=>removeField(box)}>Delete</button>
          </div>;
        })}
      </div>}
      {lastVisible && <p className="text-xs text-slate-400">Keep one automatic field visible.</p>}
      {missing.length > 0 && <select aria-label="Add field" className={input} value="" disabled={fields.length >= 25}
        onChange={e=>restoreField(e.target.value as Kind)}>
        <option value="" disabled>+ Add field</option>
        {missing.map(kind=><option key={kind} value={kind}>{labels[kind]}</option>)}
      </select>}
      <div className="grid grid-cols-2 gap-2">
        {(['x','y','w','h'] as const).map((key,i)=><label key={key}>{['Left','Top','Width','Height'][i]} %
          <input className={input} type="number" step=".1" min={i<2?0:1} max={100} value={Number((field[key]*100).toFixed(2))}
            onChange={e=>numberChange(key,Number(e.target.value)/100)} /></label>)}
      </div>
      {field.kind==='date' && <label className="block">Completion date format
        <select className={input} value={field.dateFormat??'long'} onChange={e=>patch({dateFormat:e.target.value as keyof typeof dateFormats})}>
          {Object.entries(dateFormats).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
      </label>}
      {field.kind==='text' && <input aria-label="Static text" className={input} value={field.text} maxLength={350} onChange={e=>patch({text:e.target.value})}/>}
      {isImage && <>
        {!field.asset && <p className="text-amber-300">Upload a {field.kind} image to finish this field.</p>}
        <FileButton title={(field.asset?'Replace ':'Upload ')+field.kind} image onFile={uploadImage}/>
        <p className="text-xs text-slate-400">PNG, JPG, JPEG or simple SVG. Paper scans and photos are supported.</p>
        {field.kind==='signature' && field.asset && <>
          <SignatureComparison key={field.asset} path={versionPath(template)+'/signature-preview'} field={field}/>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={control} onClick={()=>patch({background:'auto',ink:'auto',cleanup:38,opacity:1})}>Remove paper</button>
            <button type="button" className={control} onClick={()=>patch({background:'keep',ink:'original',opacity:1})}>Use original</button>
          </div>
          {field.background==='auto' && <label className="block">Paper cleanup ({field.cleanup??38})
            <input className="w-full" type="range" min="0" max="100" value={field.cleanup??38} onChange={e=>patch({cleanup:Number(e.target.value)})}/>
            <span className="text-xs text-slate-400">Lower for faint strokes. Raise to remove shadows and specks.</span>
          </label>}
        </>}
        <label className="block"><input type="checkbox" checked={locked} onChange={e=>patch({lockAspect:e.target.checked})}/> Maintain aspect ratio</label>
        <label className="block">Opacity<input className="w-full" type="range" min=".05" max="1" step=".05" value={field.opacity??1} onChange={e=>patch({opacity:Number(e.target.value)})}/></label>
        <label className="block">Background<select className={input} value={field.background??'keep'} onChange={e=>patch(e.target.value==='keep' ? {background:'keep',ink:'original'} : {background:e.target.value})}>
          <option value="auto">Remove paper automatically</option><option value="keep">Keep</option><option value="white">Remove white</option>
        </select></label>
        <label className="block">Image colour<select className={input} value={field.ink??'original'} onChange={e=>patch({ink:e.target.value,...(field.kind==='signature' && e.target.value!=='original' && (field.background??'keep')==='keep' ? {background:'auto'} : {})})}>
          <option value="auto">Automatic contrast</option><option value="original">Original</option><option value="black">Black</option>
          <option value="grey">Dark grey</option><option value="white">White</option><option value="custom">Custom</option>
        </select></label>
        {field.ink==='custom' && <input aria-label="Image colour" type="color" value={field.color} onChange={e=>patch({color:e.target.value})}/>}
      </>}
      {field.kind==='qr' && <>
        <label>Verification URL<select className={input} value={field.verification??'portal'} onChange={e=>patch({verification:e.target.value})}>
          <option value="portal">Public verification page</option>
          {styles?.api && <option value="api">Verification API</option>}
        </select></label>
        <p className="break-all text-xs">{field.verification==='api'?String(styles?.api)+styles?.prefix+'/certificates/{id}/verify':(styles?.portal??'')+'/certificates/verify/{id}'}</p>
        <label>Error correction<select className={input} value={field.correction??'L'} onChange={e=>patch({correction:e.target.value})}>
          {['L','M','Q','H'].map(level=><option key={level}>{level}</option>)}</select></label>
      </>}
      {styleError && <p role="alert">{styleError}</p>}
      {!isImage && field.kind!=='qr' && <>
        <label className="block">Font<select className={input} value={field.font} onChange={e=>patch({font:e.target.value})}>
          {Object.entries(styles?.groups??{Current:[field.font]}).map(([group,names])=>
            <optgroup key={group} label={group}>{names.map(font=><option key={font} value={font} style={{fontFamily:font}}>{font}</option>)}</optgroup>)}</select></label>
        {recommendation && <div className="space-y-2 text-xs">
          <p>{styles?.suggestions.style} style. Suggested for {labels[field.kind]}</p>
          <button type="button" className={control} onClick={()=>patch({font:recommendation})}>Use {recommendation}</button>
          <button type="button" className="block text-teal-300 underline" onClick={recommendAll}>Apply recommended fonts to all fields</button>
        </div>}
        <label className="block"><input type="checkbox" checked={!!field.italic} onChange={e=>patch({italic:e.target.checked})}/> Italic</label>
        <div className="grid grid-cols-2 gap-3">
          <label>Size (pt)<input className={input} type="number" min={4} max={240} value={field.size} onChange={e=>patch({size:Math.max(4,Math.min(240,Number(e.target.value)))})}/></label>
          <label>Colour<input className="block h-9 w-full" type="color" value={field.color} onChange={e=>patch({color:e.target.value})}/></label>
          <label><input type="checkbox" checked={field.bold} onChange={e=>patch({bold:e.target.checked})}/> Bold</label>
          <select aria-label="Alignment" className={input} value={field.align} onChange={e=>patch({align:e.target.value})}>
            {['left','center','right'].map(a=><option key={a}>{a}</option>)}</select>
        </div>
      </>}
      {fields.length<25 && <div className="flex flex-wrap gap-2 border-t border-slate-700 pt-3">
        <button type="button" className={control} onClick={()=>add('text')}>+ Text</button>
        <button type="button" className={control} onClick={()=>add('qr')}>+ QR code</button>
        <button type="button" className={control} onClick={()=>add('logo')}>+ Logo</button>
        <button type="button" className={control} onClick={()=>add('signature')}>+ Signature</button>
      </div>}
    </div>
  </div>;
}
