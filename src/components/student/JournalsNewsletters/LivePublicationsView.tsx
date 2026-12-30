import { useStudentText } from '../../../i18n/useStudentText';
import { useEffect, useState } from 'react';
import { Download, Newspaper } from 'lucide-react';
import { authService } from '../../../services/authService';
import { downloadAuthenticatedFile } from '../../../services/browserDownload';
import type { Publication } from '../../../types/publication';

const path = '/api/v1/student/publications';

export function LivePublicationsView() {
  const ui = useStudentText();
  const [items, setItems] = useState<Publication[] | null>(null);
  const [error, setError] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    authService.request<Publication[]>(path, { signal: controller.signal })
      .then(setItems)
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [retry]);

  async function download(item: Publication) {
    setDownloadError('');
    try {
      await downloadAuthenticatedFile(path + '/' + item.id + '/download', item.filename || 'publication.pdf');
    } catch (err) {
      setDownloadError((err as Error).message);
    }
  }

  const shown = items?.filter((item) => (!kind || kind === item.kind) &&
    [item.title, item.description, item.issue].some((value) => value.toLowerCase().includes(search.trim().toLowerCase())));

  return (
    <section className="space-y-5 text-left">
      <header className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
        <h1 className="flex items-center gap-2 text-lg font-bold text-white"><Newspaper className="w-5 h-5 text-emerald-400" /> {ui("Journals & Newsletters")}</h1>
        <div className="mt-4 flex flex-wrap gap-3">
          <input aria-label={ui("Search publications")} placeholder={ui("Search publications")} type="search" className="rounded-lg border border-slate-700 bg-slate-950 p-2 text-white"
            value={search} onChange={(e) => setSearch(e.target.value)} />
          <select aria-label={ui("Publication type")} className="rounded-lg border border-slate-700 bg-slate-950 p-2 text-white" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">{ui("All publications")}</option>
            <option value="Journal">{ui("Journals")}</option>
            <option value="Newsletter">{ui("Newsletters")}</option>
          </select>
        </div>
      </header>
      {error && <div role="alert" className="text-rose-300">{ui(error)} <button className="underline" onClick={() => { setError(''); setRetry(retry + 1); }}>{ui("Retry")}</button></div>}
      {downloadError && <p role="alert" className="text-rose-300">{downloadError}</p>}
      {items === null && !error && <p role="status">{ui("Loading publications...")}</p>}
      {shown?.length === 0 && <p className="text-slate-400">{items?.length ? ui('No publications match your search.') : ui('No journals or newsletters have been published yet.')}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {shown?.map((item) => (
          <article key={item.id} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-emerald-300">{[item.kind, item.issue, item.published_at && new Date(item.published_at).toLocaleDateString()].filter(Boolean).join(' / ')}</p>
            <h2 className="font-bold text-white">{item.title}</h2>
            {item.description && <details className="text-sm text-slate-300">
              <summary className="cursor-pointer text-white">{ui("Read publication text")}</summary>
              <p className="mt-2 whitespace-pre-wrap break-words">{item.description}</p>
            </details>}
            {item.filename && <button className="flex items-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm text-emerald-300" onClick={() => void download(item)}>
              <Download className="w-4 h-4" /> {ui("Download PDF")}
            </button>}
          </article>
        ))}
      </div>
    </section>
  );
}
