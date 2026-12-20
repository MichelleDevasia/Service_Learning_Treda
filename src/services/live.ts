import { createContext, useEffect, useState } from 'react';

export const livePath = '/api/v1/live-classes';
export const apiOrigin = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
export type LiveRow = {
  id:string; title:string; subject:string; course:string; teacher:string;
  startsAt:string; endsAt:string; sessionId:string|null; description:string;
  state:'scheduled'|'starting soon'|'live'|'completed'|'cancelled';
};
export const LiveContext=createContext<LiveRow[]>([]);
export function ist(value:string) {
  return new Date(Date.parse(value)+330*60000).toISOString().slice(0,16);
}
export function timeRange(row:LiveRow) {
  const start = ist(row.startsAt), end = ist(row.endsAt);
  return start.replace('T',' ')+' - '+(start.slice(0,10)===end.slice(0,10)?end.slice(11):end.replace('T',' '))+' IST';
}
export function useClasses<T extends LiveRow>(api:{request:<R>(path:string, options?:RequestInit)=>Promise<R>}) {
  const [rows,setRows] = useState<T[]>([]);
  const [error,setError] = useState('');
  const [revision,setRevision] = useState(0);
  useEffect(()=>{
    if (!apiOrigin) return;
    const controller = new AbortController();
    let timer:number;
    let sequence=0;
    let previous='';
    const stream=typeof EventSource==='undefined'?null:new EventSource(apiOrigin+livePath+'/events',{withCredentials:true});
    async function refresh() {
      const request=++sequence;
      window.clearTimeout(timer);
      try {
        const result = await api.request<T[]>(livePath,{signal:controller.signal,cache:'no-store'});
        if (!controller.signal.aborted && request===sequence) {
          const snapshot=JSON.stringify(result);
          if(previous && previous!==snapshot) window.dispatchEvent(new Event('treda-inbox'));
          previous=snapshot;
          setRows(old=>JSON.stringify(old)===JSON.stringify(result)?old:result);
          setError('');
        }
      } catch {
        if (!controller.signal.aborted && request===sequence) {
          setRows([]);
          setError('Unable to refresh live classes. Retrying automatically.');
        }
      } finally {
        if (!controller.signal.aborted && request===sequence) timer=window.setTimeout(refresh,5000);
      }
    }
    if (stream) stream.onmessage = ({data}) => {
      if (data === 'academic' || data === 'community') {
        window.dispatchEvent(new Event('treda-enrolled-' + data));
      }
      void refresh();
    };
    void refresh();
    return ()=>{stream?.close();controller.abort();window.clearTimeout(timer)};
  },[api,revision]);
  return {rows,error,reload:()=>setRevision(n=>n+1)};
}
