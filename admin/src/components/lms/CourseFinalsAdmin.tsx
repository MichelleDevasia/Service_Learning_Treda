import { useCallback, useEffect, useState } from 'react';
import { adminAuthService } from '../../services/adminAuthService';

interface Question { prompt: string; options: string[]; correctIndex: number | null }
interface FinalDraft {
  title: string;
  questionCount: number;
  passingPercentage: number;
  minutes: number;
  published: boolean;
  questions: Question[];
}
interface Final extends FinalDraft { id: string; hasAttempts: boolean }
interface Attempt { id: string; name: string; percentage: number | null; status: string; incidents: number; createdAt: string }
interface AttemptPage { items: Attempt[]; nextOffset: number | null }
interface ImportedBank {
  detected: number;
  questions: Question[];
  skipped: { number: number; reason: string | null }[];
}
const emptyQuestion = (): Question => ({ prompt: '', options: ['', '', ''], correctIndex: 0 });
const field = 'mt-1 block w-full rounded-lg border border-slate-600 bg-slate-950 p-2 text-white';
const button = 'rounded-lg bg-slate-800 px-3 py-2 text-sm text-white disabled:opacity-50';

export function CourseFinalsAdmin({ courseId }: { courseId: string }) {
  const path = '/api/v1/admin/courses/' + courseId + '/final-assessments';
  const [exams, setExams] = useState<Final[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState<FinalDraft | null>(null);
  const [attempts, setAttempts] = useState<AttemptPage | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [importNotes, setImportNotes] = useState<string[]>([]);
  const [importMessage, setImportMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const refresh = useCallback(async () => {
    try { setExams(await adminAuthService.request<Final[]>(path)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load course finals.'); }
    finally { setLoading(false); }
  }, [path]);

  useEffect(() => {
    let active = true;
    adminAuthService.request<Final[]>(path)
      .then(data => { if (active) setExams(data); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Could not load course finals.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [path]);

  function edit(exam?: Final) {
    setActiveId(exam?.id ?? null);
    setDraft(exam ?? { title: '', questionCount: 1, passingPercentage: 70, minutes: 20, published: false, questions: [emptyQuestion()] });
    setAttempts(null);
    setImportNotes([]);
    setImportMessage(null);
    setError('');
    setNotice('');
  }

  function changeQuestion(index: number, change: Partial<Question>) {
    setDraft(current => current && ({ ...current, questions: current.questions.map((q, i) => i === index ? { ...q, ...change } : q) }));
  }

  async function importBank(file: File) {
    if (!draft || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    setImportNotes([]);
    setImportMessage(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const bank = await adminAuthService.request<ImportedBank>(path + '/question-bank/import', { method: 'POST', body: form });
      const existing = draft.questions.filter(question => question.prompt.trim() || question.options.some(option => option.trim()));
      const prompts = new Set(existing.map(question => question.prompt.trim().toLowerCase()));
      const notes = bank.skipped.map(item => 'Detected question ' + item.number + ': ' + (item.reason || 'Could not read this question.'));
      const added = [];
      for (const question of bank.questions) {
        const key = question.prompt.trim().toLowerCase();
        if (prompts.has(key)) {
          notes.push('Already in this bank: ' + question.prompt);
        } else {
          added.push(question);
          prompts.add(key);
        }
      }
      if (existing.length + added.length > 300) {
        setImportMessage({ error: true, text: 'This upload would take the final bank above 300 questions. Remove questions or upload a smaller file.' });
        return;
      }
      setImportNotes(notes);
      if (!added.length) {
        setImportMessage({ text: 'No new questions were added. Check the import details.' });
        return;
      }
      setDraft({ ...draft, questions: [...existing, ...added] });
      const needsAnswer = added.filter(question => question.correctIndex === null).length;
      setImportMessage({ text: 'Added ' + added.length + ' of ' + bank.detected + ' detected questions from ' + file.name +
        (needsAnswer ? '. Choose the correct answer for ' + needsAnswer + ' before saving.' : '. Review the questions before saving.') });
    } catch (err) {
      setImportMessage({ error: true, text: err instanceof Error ? err.message : 'Could not import questions.' });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!draft) return;
    if (draft.questions.some(question => question.correctIndex === null)) {
      setError('Choose the correct answer for every question before saving.');
      return;
    }
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await adminAuthService.request<Final>(activeId ? path + '/' + activeId : path, {
        method: activeId ? 'PUT' : 'POST', body: JSON.stringify(draft),
      });
      setDraft(null);
      setNotice(draft.published ? 'Final assessment published.' : 'Final assessment draft saved.');
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save the final.'); }
    finally { setBusy(false); }
  }

  async function removeFinal(exam: Final) {
    const verb = exam.hasAttempts ? 'Archive' : 'Delete';
    const impact = exam.hasAttempts
      ? 'Learners will no longer see this final or need to pass it for certification. Attempt history will remain available.'
      : 'This permanently deletes the final and its dedicated question bank.';
    if (!window.confirm(verb + ' "' + exam.title + '"? ' + impact)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const endpoint = path + '/' + exam.id;
      await adminAuthService.request(endpoint + (exam.hasAttempts ? '/archive' : ''), {
        method: exam.hasAttempts ? 'POST' : 'DELETE',
      });
      if (activeId === exam.id) {
        setDraft(null);
        setAttempts(null);
        setActiveId(null);
      }
      setNotice(exam.title + (exam.hasAttempts ? ' was archived.' : ' was deleted.'));
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove the final.');
      await refresh();
    } finally { setBusy(false); }
  }

  async function loadAttempts(examId: string, offset = 0) {
    setBusy(true);
    setDraft(null);
    setActiveId(examId);
    setError('');
    try {
      const page = await adminAuthService.request<AttemptPage>(path + '/' + examId + '/attempts?offset=' + offset);
      setAttempts(previous => offset && previous ? { ...page, items: [...previous.items, ...page.items] } : page);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load attempts.'); }
    finally { setBusy(false); }
  }

  return (
    <section className="space-y-4 text-slate-200" aria-label="Course final assessments">
      <p className="text-sm text-slate-400">Each final uses its own question bank. Every published final must be passed to earn a certificate.</p>
      {error && <p role="alert" className="text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-emerald-300">{notice}</p>}
      {loading && <p role="status">Loading final assessments?</p>}
      <button type="button" className={button} disabled={busy} onClick={() => edit()}>New final assessment</button>
      {exams.map(exam => (
        <div key={exam.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-700 p-3">
          <span>{exam.title} ? {exam.published ? 'Published' : exam.hasAttempts ? 'Archived' : 'Draft'} ? {exam.questions.length} bank questions</span>
          <div className="flex flex-wrap gap-2">
            {!exam.hasAttempts && <button type="button" className={button} disabled={busy} onClick={() => edit(exam)}>Edit final</button>}
            {(exam.published || !exam.hasAttempts) && (
              <button type="button" className={button + ' text-rose-300'} disabled={busy} onClick={() => void removeFinal(exam)}>
                {exam.hasAttempts ? 'Archive final' : 'Delete final'}
              </button>
            )}
            <button type="button" className={button} disabled={busy} onClick={() => void loadAttempts(exam.id)}>View attempts</button>
          </div>
        </div>
      ))}
      {draft && (
        <form className="space-y-3" onSubmit={e => { e.preventDefault(); void save(); }}>
          <fieldset className="space-y-3" disabled={busy}>
            <legend className="font-bold text-white">{activeId ? 'Edit final' : 'New final'}</legend>
            <label className="block">Title<input className={field} required maxLength={160} value={draft.title}
              onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label>Questions to present<input className={field} required type="number" min={1} max={Math.min(draft.questions.length, 100)}
                value={draft.questionCount} onChange={e => setDraft({ ...draft, questionCount: e.target.valueAsNumber })} /></label>
              <label>Pass percentage<input className={field} required type="number" min={1} max={100} value={draft.passingPercentage}
                onChange={e => setDraft({ ...draft, passingPercentage: e.target.valueAsNumber })} /></label>
              <label>Time limit (minutes)<input className={field} required type="number" min={1} max={240} value={draft.minutes}
                onChange={e => setDraft({ ...draft, minutes: e.target.valueAsNumber })} /></label>
            </div>
            <div className="space-y-2 rounded-lg border border-slate-700 p-3">
              <h3 className="font-semibold">Dedicated final question bank</h3>
              <label className="block text-sm">
                Upload question bank (PDF or TXT)
                <input type="file" accept=".pdf,.txt,application/pdf,text/plain" className={field} onChange={event => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = '';
                  if (file) void importBank(file);
                }} />
              </label>
              <p className="text-sm text-slate-400">
                Use numbered questions with lettered options. Answer keys can be inline or in an Answer Key section.
                Imported questions are added to this editor. Review them before saving.
              </p>
              <p className="text-sm">{draft.questions.length} questions in editor</p>
              {importMessage && (
                <p role={importMessage.error ? 'alert' : 'status'} className={importMessage.error ? 'text-rose-300' : 'text-emerald-300'}>
                  {importMessage.text}
                </p>
              )}
              {importNotes.length > 0 && (
                <details className="text-sm text-amber-300">
                  <summary className="cursor-pointer">{importNotes.length} skipped questions</summary>
                  <ul className="mt-2 max-h-48 list-disc space-y-1 overflow-auto pl-5">
                    {importNotes.map((note, i) => <li key={i}>{note}</li>)}
                  </ul>
                </details>
              )}
            </div>
            {draft.questions.map((question, index) => (
              <fieldset key={index} className="space-y-2 rounded-lg border border-slate-700 p-3">
                <legend className="px-1">Question {index + 1}</legend>
                {question.correctIndex === null && <p className="text-sm text-amber-300">Choose the correct answer.</p>}
                <label className="block">Prompt<textarea className={field} required maxLength={2000} value={question.prompt}
                  onChange={e => changeQuestion(index, { prompt: e.target.value })} /></label>
                {question.options.map((option, choice) => (
                  <div key={choice} className="flex flex-wrap items-center gap-2">
                    <label className="min-w-40 flex-1">Option {choice + 1}<input className={field} required maxLength={250} value={option}
                      onChange={e => changeQuestion(index, { options: question.options.map((o, i) => i === choice ? e.target.value : o) })} /></label>
                    <label className="flex items-center gap-2">
                      <input type="radio" name={'correct-' + index} checked={question.correctIndex === choice}
                        onChange={() => changeQuestion(index, { correctIndex: choice })} /> Correct
                    </label>
                  </div>
                ))}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={button} disabled={question.options.length >= 8}
                    onClick={() => changeQuestion(index, { options: [...question.options, ''] })}>Add option</button>
                  <button type="button" className={button} disabled={question.options.length <= 2}
                    onClick={() => changeQuestion(index, { options: question.options.slice(0, -1),
                      correctIndex: question.correctIndex === question.options.length - 1 ? 0 : question.correctIndex })}>Remove last option</button>
                  <button type="button" className={button} disabled={draft.questions.length <= 1}
                    onClick={() => setDraft({ ...draft, questions: draft.questions.filter((_, i) => i !== index) })}>Remove question</button>
                </div>
              </fieldset>
            ))}
            <button type="button" className={button} disabled={draft.questions.length >= 300}
              onClick={() => setDraft({ ...draft, questions: [...draft.questions, emptyQuestion()] })}>Add question</button>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={draft.published} onChange={e => setDraft({ ...draft, published: e.target.checked })} /> Publish final
            </label>
            <div className="flex gap-2">
              <button className={button}>Save final</button>
              <button type="button" className={button} onClick={() => setDraft(null)}>Cancel</button>
            </div>
          </fieldset>
        </form>
      )}
      {attempts && (
        <div className="space-y-2">
          <h3 className="font-semibold">{exams.find(exam => exam.id === activeId)?.title} attempts</h3>
          {!attempts.items.length && <p>No attempts have been recorded.</p>}
          <ul className="space-y-1">
            {attempts.items.map(a => <li key={a.id}>{a.name} ? {a.status.replaceAll('_', ' ')}{a.percentage === null ? '' : ' ? ' + a.percentage + '%'} ? {a.incidents} incidents ? {new Date(a.createdAt).toLocaleString()}</li>)}
          </ul>
          {attempts.nextOffset !== null && activeId && <button type="button" className={button} disabled={busy}
            onClick={() => void loadAttempts(activeId, attempts.nextOffset ?? 0)}>Load more attempts</button>}
        </div>
      )}
    </section>
  );
}
