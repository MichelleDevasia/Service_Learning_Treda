import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Publication } from '../../../../src/types/publication';
import { adminAuthService } from '../../services/adminAuthService';

const path = '/api/v1/admin/publications';
const empty: Publication = { id: '', kind: 'Journal', title: '', issue: '', description: '', filename: null, published_at: null };
const field = 'block w-full mt-1 bg-slate-950 border border-slate-700 rounded-lg p-2 text-white';
const button = 'px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white disabled:opacity-50';

export function PublicationsCMS() {
  const [items, setItems] = useState<Publication[] | null>(null);
  const [draft, setDraft] = useState<Publication | null>(null);
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      setError('');
      setItems(await adminAuthService.request<Publication[]>(path, { signal }));
    } catch (err) {
      if (!signal?.aborted) setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    if (adminAuthService.isBackendConfigured()) void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  function edit(item: Publication) {
    setFile(undefined);
    setDraft(item);
    setNotice('');
    setError('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    const { id, kind, issue, title, description, published_at } = draft;
    const form = new FormData();
    form.set('data', JSON.stringify({ kind, issue, title, description, published: Boolean(published_at) }));
    if (file) form.set('file', file);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await adminAuthService.request<Publication>(id ? path + '/' + id : path, {
        method: id ? 'PUT' : 'POST', body: form,
      });
      setItems((previous) => [saved, ...(previous ?? []).filter((item) => item.id !== saved.id)]);
      setDraft(null);
      setFile(undefined);
      setNotice(saved.published_at ? 'Publication is visible in the Student Portal.' : 'Publication saved as a draft.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!adminAuthService.isBackendConfigured()) {
    return <p>Connect the TREDA backend to manage publications.</p>;
  }

  return (
    <section className="space-y-6 text-left text-slate-200">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-white">Journals &amp; Newsletters</h1>
        <button className={button} disabled={busy || items === null} onClick={() => edit(empty)}>New publication</button>
      </header>
      {notice && <p role="status" className="text-emerald-300">{notice}</p>}
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      {items === null && (error
        ? <button className={button} onClick={() => void load()}>Retry</button>
        : <p role="status">Loading publications...</p>)}
      {draft && (
        <form onSubmit={save} className="rounded-xl border border-slate-700 bg-slate-900 p-5">
          <fieldset disabled={busy} className="space-y-4">
            <legend className="text-lg font-semibold">{draft.id ? 'Edit publication' : 'New publication'}</legend>
            <label className="block">Type
              <select className={field} value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as Publication['kind'] })}>
                <option>Journal</option>
                <option>Newsletter</option>
              </select>
            </label>
            <label className="block">Title
              <input className={field} required maxLength={160} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            </label>
            <label className="block">Issue
              <input className={field} maxLength={80} value={draft.issue} onChange={(e) => setDraft({ ...draft, issue: e.target.value })} />
            </label>
            <label className="block">Publication text or abstract
              <textarea className={field} rows={6} maxLength={12000} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </label>
            <label className="block" key={draft.id}>PDF attachment
              <input className={field} type="file" accept=".pdf,application/pdf" onChange={(e) => setFile(e.target.files?.[0])} />
            </label>
            {draft.filename && <p className="text-sm text-slate-400">Attached PDF: {draft.filename}</p>}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={Boolean(draft.published_at)} onChange={(e) => setDraft({ ...draft, published_at: e.target.checked ? draft.published_at ?? new Date().toISOString() : null })} />
              Published in the Student Portal
            </label>
            <div className="flex gap-2">
              <button className={button} type="submit">{busy ? 'Saving...' : 'Save publication'}</button>
              <button className={button} type="button" onClick={() => setDraft(null)}>Cancel</button>
            </div>
          </fieldset>
        </form>
      )}
      {items?.length === 0 && <p>No publications have been created.</p>}
      <ul className="space-y-3">
        {items?.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-700 bg-slate-900 p-4">
            <div>
              <h2 className="font-semibold text-white">{item.title}</h2>
              <p className="text-sm text-slate-400">{[item.kind, item.issue, item.published_at ? 'Published' : 'Draft', item.filename].filter(Boolean).join(' / ')}</p>
            </div>
            <button className={button} disabled={busy} onClick={() => edit(item)}>Edit<span className="sr-only"> {item.title}</span></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
