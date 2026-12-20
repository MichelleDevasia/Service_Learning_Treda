import { useEffect, useRef, useState } from 'react';
import type { UserAccount } from '../../types/admin';
import { adminAuthService as api } from '../../services/adminAuthService';

export const permissions = {
  schedule: 'Schedule classes', attendance: 'Record and correct attendance',
  grade: 'Read and grade submissions', discussions: 'Read and reply to discussions',
  moderate: 'Review, hide and restore posts', examMarks: 'Enter draft written exam marks',
};
type Option = {id: string; label: string};
export type Grant = Option & {mappingId:string; yearId:string; permissions:(keyof typeof permissions)[]};
type Settings = {isFaculty:boolean; grants:Grant[]; years:Option[]; subjects:Option[]};
const control = 'w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 mt-1';
const button = 'rounded-lg bg-teal-700 px-4 py-2 font-semibold disabled:opacity-50';

export function FacultyPermissions({account, close, refresh}: {
  account:UserAccount; close:()=>void; refresh:()=>Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const base = '/api/v1/admin/users/' + account.id + '/faculty';
  const [settings,setSettings] = useState<Settings>();
  const [subject,setSubject] = useState('');
  const [year,setYear] = useState('');
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const existing = settings?.grants.find(g => g.mappingId === subject && g.yearId === year);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    api.request<Settings>(base).then(setSettings).catch(e => setNotice(e.message));
    return () => el.close();
  },[base]);

  async function save(body?: object) {
    setBusy(true); setNotice('');
    try {
      await api.request(body ? base : base + '/restrict', {method:body ? 'PUT' : 'POST', body:JSON.stringify(body)});
      setSettings(await api.request<Settings>(base));
      setSubject(''); setYear('');
      await refresh();
      setNotice('Permissions updated.');
    } catch (error) {setNotice(error instanceof Error ? error.message : 'Update failed.');}
    finally {setBusy(false);}
  }

  return <dialog ref={dialog} onCancel={e => {e.preventDefault(); if (!busy) close();}}
    className="m-auto max-h-[90dvh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 text-sm text-white backdrop:bg-black/70">
    <div className="flex justify-between gap-3"><h2 className="text-lg font-bold">Faculty permissions · {account.fullName}</h2>
      <button disabled={busy} onClick={close}>Close</button></div>
    <p className="text-slate-300">{account.email}</p>
    {notice && <p role="status" className="text-amber-200">{notice}</p>}
    {!settings ? !notice && 'Loading…' : !settings.isFaculty ? <>
      <p>This account currently has administrator access. Converting it to faculty removes all general administrator permissions and signs it out on every device. This screen cannot restore administrator access.</p>
      <button className={button} disabled={busy} onClick={() => {
        if (window.confirm('Remove administrator access for ' + account.email + ' and restrict this account to faculty?')) void save();
      }}>Convert to restricted faculty</button>
    </> : <>
      <p className="text-slate-300">Only the selected permissions apply to each class. Revoke access to remove a class immediately.</p>
      {settings.grants.length === 0 && <p>No classes assigned.</p>}
      {settings.grants.map(g => <div key={g.id} className="space-y-2 rounded-xl border border-slate-700 p-3">
        <p>{g.label}</p><p className="text-xs text-slate-300">{g.permissions.map(p => permissions[p]).join(' · ')}</p>
        <button className="mr-4 text-teal-300" onClick={() => {setSubject(g.mappingId);setYear(g.yearId);setNotice('');}}>Edit</button>
        <button disabled={busy} className="text-rose-300" onClick={() => {
          if (window.confirm('Revoke access to ' + g.label + '?')) void save({mappingId:g.mappingId, yearId:g.yearId, permissions:[]});
        }}>Revoke access</button>
      </div>)}
      <form className="space-y-3" onSubmit={e => {
        e.preventDefault();
        const checked = new FormData(e.currentTarget).getAll('permission');
        if (!checked.length) {setNotice('Select at least one permission or use Revoke access.');return;}
        void save({mappingId:subject, yearId:year, permissions:checked});
      }}>
        <label className="block">Programme, semester and subject
          <select className={control} required value={subject} onChange={e => setSubject(e.target.value)}>
            <option value="">Select subject</option>{settings.subjects.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select></label>
        <label className="block">Academic cohort<select className={control} required value={year} onChange={e => setYear(e.target.value)}>
          <option value="">Select cohort</option>{settings.years.map(y => <option key={y.id} value={y.id}>{y.label}</option>)}
        </select></label>
        <fieldset key={subject + year} className="space-y-2" disabled={!subject || !year || busy}>
          {Object.entries(permissions).map(([key,label]) => <label key={key} className="block">
            <input type="checkbox" name="permission" value={key} defaultChecked={existing?.permissions.some(p => p === key)}/> {label}
          </label>)}
          <button className={button}>{existing ? 'Save changes' : 'Assign permissions'}</button>
        </fieldset>
      </form>
    </>}
  </dialog>;
}
