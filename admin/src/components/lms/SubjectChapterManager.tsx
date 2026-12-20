import { useEffect, useState, type FormEvent } from 'react';
import { adminAuthService } from '../../services/adminAuthService';

interface Chapter {
  id: string;
  chapterNumber: number;
  title: string;
  topics: string[];
  learningOutcomes: string[];
  recommendedHours: number | null;
}

const base = '/api/v1/admin/academic';
const field = 'mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-white';
const button = 'rounded-lg bg-slate-800 px-3 py-2 text-sm text-white disabled:opacity-50';
const lines = (value: string) => value.split('\n').map((line) => line.trim()).filter(Boolean);

export function SubjectChapterManager({ subjectId }: { subjectId: string }) {
  const [open, setOpen] = useState(false);
  const [chapters, setChapters] = useState<Chapter[] | null>(null);
  const [draft, setDraft] = useState<Chapter | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const path = base + '/subjects/' + subjectId + '/chapters';

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    adminAuthService.request<Chapter[]>(path, { signal: controller.signal }).then(setChapters)
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [open, path]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    const data = new FormData(event.currentTarget);
    const hours = String(data.get('hours'));
    const chapterNumber = Number(data.get('chapterNumber'));
    const existing = Boolean(draft.id);
    setBusy(true);
    setError('');
    try {
      const chapter = await adminAuthService.request<Chapter>(existing ? base + '/chapters/' + draft.id : path, {
        method: existing ? 'PATCH' : 'POST',
        body: JSON.stringify({
          ...(!existing && { chapterNumber, sortOrder: chapterNumber }),
          title: String(data.get('title')).trim(),
          recommendedHours: hours === '' ? null : Number(hours),
          topics: lines(String(data.get('topics'))),
          learningOutcomes: lines(String(data.get('outcomes'))),
        }),
      });
      setChapters((items) => [...(items ?? []).filter((row) => row.id !== chapter.id), chapter]
        .sort((a, b) => a.chapterNumber - b.chapterNumber));
      setDraft(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <details className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950 p-4"
    onToggle={(event) => { setOpen(event.currentTarget.open); setError(''); }}>
    <summary className="cursor-pointer font-semibold text-white">Syllabus units and topics</summary>
    {open && (
      <div className="space-y-3 text-sm text-slate-300">
        {error && <p role="alert" className="text-rose-300">{error}</p>}
        {!chapters && !error && <p role="status">Loading units...</p>}
        {chapters?.length === 0 && <p>No syllabus units have been added.</p>}
        {chapters?.map((chapter) => <div key={chapter.id} className="flex items-center justify-between gap-2">
          <span>Unit {chapter.chapterNumber} / {chapter.title}</span>
          <button className={button} disabled={busy} type="button" onClick={() => setDraft(chapter)}>Edit unit {chapter.chapterNumber}</button>
        </div>)}
        <button type="button" className={button} disabled={busy || !chapters} onClick={() => {
          const next = (chapters?.at(-1)?.chapterNumber ?? 0) + 1;
          setDraft({ id: '', chapterNumber: Math.min(next, 100), title: '', topics: [], learningOutcomes: [], recommendedHours: null });
        }}>Add syllabus unit</button>
        {draft && (
          <form onSubmit={save} key={draft.id} className="border-t border-slate-800 pt-3">
            <fieldset disabled={busy} className="space-y-3">
              <legend className="font-semibold text-white">{draft.id ? 'Edit syllabus unit' : 'New syllabus unit'}</legend>
              <label className="block">Unit number
                <input className={field} type="number" min={1} max={100} name="chapterNumber" defaultValue={draft.chapterNumber} readOnly={Boolean(draft.id)} required />
              </label>
              <label className="block">Title
                <input className={field} name="title" minLength={2} maxLength={255} defaultValue={draft.title} required />
              </label>
              <label className="block">Teaching hours
                <input className={field} type="number" min={0} name="hours" defaultValue={draft.recommendedHours ?? ''} />
              </label>
              <label className="block">Topics (one per line)
                <textarea className={field} name="topics" rows={3} defaultValue={draft.topics.join('\n')} />
              </label>
              <label className="block">Learning outcomes (one per line)
                <textarea className={field} name="outcomes" rows={3} defaultValue={draft.learningOutcomes.join('\n')} />
              </label>
              <div className="flex gap-2">
                <button className={button} type="submit">{busy ? 'Saving...' : 'Save syllabus unit'}</button>
                <button className={button} type="button" onClick={() => setDraft(null)}>Cancel</button>
              </div>
            </fieldset>
          </form>
        )}
      </div>
    )}
  </details>;
}
