import { RetestButton } from '../../common/RetestButton';
import { useStudentText } from '../../../i18n/useStudentText';
import { CertificatePreview } from '../../common/CertificatePreview';
import { useCourseAccessExpired } from '../../../services/courseAccess';
import { useCallback, useEffect, useRef, useState } from 'react';
import { authService } from '../../../services/authService';
import { CERTIFICATES_UPDATED, downloadCourseCertificate } from '../../../services/certificateService';

export interface Certificate {
  id: string;
  learnerName: string;
  courseTitle: string;
  issuedAt: string;
}

interface Final {
  id: string;
  title: string;
  minutes: number;
  passingPercentage: number;
  questionCount: number;
  passed: boolean;
  canResume?: boolean;
  retry?: import('../../../types/assessment').RetryPolicy;
}

interface Status {
  finals: Final[];
  accessExpired?: boolean;
  accessDeadline?: string | null;
  courseworkPending: string[];
  pending: string[];
  certificate: Certificate | null;
}

interface Attempt {
  id: string;
  title: string;
  expiresAt: string;
  serverNow: string;
  incidentCount: number;
  questions: { prompt: string; options: string[] }[];
}

type IncidentKind = 'shortcut' | 'clipboard' | 'context_menu' | 'fullscreen_exit' | 'tab_hidden';
type Incident = { eventId: string; kind: IncidentKind };
const monotonicTime = () => performance.now();
const control = 'rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const errorText = (err: unknown) => err instanceof Error ? err.message : 'Unable to complete the request. Try again.';
const post = <T,>(path: string, body?: object, keepalive = false) =>
  authService.request<T>(path, { method: 'POST', body: body && JSON.stringify(body), keepalive });

export function CourseFinals({ courseId, showCertificate }: { courseId: string; showCertificate: boolean }) {
  const ui = useStudentText();
  const base = '/api/v1/courses/' + courseId;
  const path = base + '/final-assessments';
  const [status, setStatus] = useState<Status | null>(null);
  const expired = useCourseAccessExpired(status || {});
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [unsent, setUnsent] = useState(false);
  const pending = useRef<Incident[]>([]);
  const sending = useRef(false);
  const lastEvent = useRef<{ kind: IncidentKind; time: number } | null>(null);
  const screen = useRef<HTMLDivElement>(null);
  const questionHeading = useRef<HTMLHeadingElement>(null);
  const deadline = useRef(0);
  const ended = useRef(false);

  const refresh = useCallback(async () => {
    try { setStatus(await authService.request<Status>(path)); }
    catch (err) { setError(errorText(err)); }
  }, [path]);

  useEffect(() => {
    let active = true;
    authService.request<Status>(path)
      .then(async data => {
        if (!active) return;
        if (!data.certificate && !data.pending.length) {
          try {
            data.certificate = await post<Certificate>(base + '/certificate');
            window.dispatchEvent(new Event(CERTIFICATES_UPDATED));
          } catch (err) {
            if (active) setError(errorText(err));
          }
        }
        if (active) setStatus(data);
      })
      .catch(err => { if (active) setError(errorText(err)); });
    return () => { active = false; };
  }, [base, path]);

  useEffect(() => {
    if (!attempt || warning || unsent) return;
    screen.current?.scrollTo({ top: 0 });
    questionHeading.current?.focus({ preventScroll: true });
  }, [attempt, questionIndex, warning, unsent]);

  const enterFullscreen = async () => {
    if (!screen.current?.requestFullscreen) throw new Error('This browser does not support fullscreen exams. Use a supported browser.');
    if (document.fullscreenElement !== screen.current) await screen.current.requestFullscreen();
  };

  const finish = useCallback((message: string) => {
    ended.current = true;
    setAttempt(null);
    setAnswers({});
    lastEvent.current = null;
    pending.current = [];
    setUnsent(false);
    setWarning(false);
    setNotice(message);
    if (document.fullscreenElement === screen.current) void document.exitFullscreen().catch(() => {});
    void refresh();
  }, [refresh]);

  const report = useCallback(async () => {
    if (!attempt || sending.current) return;
    sending.current = true;
    try {
      while (pending.current.length) {
        const incident = pending.current[0];
        const result = await post<{ status: string; incidentCount: number }>(path + '/attempts/' + attempt.id + '/incidents', incident, true);
        pending.current.shift();
        if (result.status === 'invalidated') {
          finish('This attempt ended after a second detected malpractice incident. Start a new attempt to retake the final.');
          return;
        }
        if (result.status === 'expired') {
          finish('Time expired. Start a new attempt to retake the final.');
          return;
        }
        if (result.incidentCount === 1) setWarning(true);
      }
      setUnsent(false);
      setError('');
    } catch (err) {
      setUnsent(true);
      setError('The incident could not be recorded. Retry reporting before continuing. ' + errorText(err));
    } finally {
      sending.current = false;
    }
  }, [attempt, finish, path]);

  useEffect(() => {
    if (!attempt) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline.current - monotonicTime()) / 1000));
      setSeconds(remaining);
      if (!remaining) finish('Time expired. Start a new attempt to retake the final.');
    };
    const timer = window.setInterval(tick, 500);
    const detect = (kind: IncidentKind) => {
      if (ended.current) return;
      const now = Date.now();
      const previous = lastEvent.current;
      // A tab switch can also exit fullscreen. Treat those paired events as one incident.
      if (previous && now - previous.time < 750 &&
          (previous.kind === kind || [previous.kind, kind].every(value => value === 'fullscreen_exit' || value === 'tab_hidden'))) return;
      lastEvent.current = { kind, time: now };
      pending.current.push({ kind, eventId: crypto.randomUUID() });
      setUnsent(true);
      void report();
    };
    const key = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.key === 'PrintScreen' || event.key === 'F12') {
        event.preventDefault();
        if (!event.repeat && !['Control', 'Meta', 'Shift', 'Alt'].includes(event.key)) detect('shortcut');
      }
    };
    const clipboard = (event: Event) => { event.preventDefault(); detect('clipboard'); };
    const menu = (event: MouseEvent) => { event.preventDefault(); detect('context_menu'); };
    const visibility = () => { if (document.hidden) detect('tab_hidden'); };
    const pageHide = () => detect('tab_hidden');
    const fullscreen = () => { if (document.fullscreenElement !== screen.current) detect('fullscreen_exit'); };
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    document.addEventListener('keydown', key, true);
    document.addEventListener('copy', clipboard);
    document.addEventListener('cut', clipboard);
    document.addEventListener('paste', clipboard);
    document.addEventListener('contextmenu', menu);
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('fullscreenchange', fullscreen);
    window.addEventListener('beforeunload', unload);
    window.addEventListener('pagehide', pageHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('copy', clipboard);
      document.removeEventListener('cut', clipboard);
      document.removeEventListener('paste', clipboard);
      document.removeEventListener('contextmenu', menu);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('fullscreenchange', fullscreen);
      window.removeEventListener('beforeunload', unload);
      window.removeEventListener('pagehide', pageHide);
    };
  }, [attempt, finish, report]);

  async function start(exam: Final) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await enterFullscreen();
      const current = await post<Attempt>(path + '/' + exam.id + '/start');
      lastEvent.current = null;
      setWarning(current.incidentCount > 0 || document.fullscreenElement !== screen.current);
      const remaining = Date.parse(current.expiresAt) - Date.parse(current.serverNow);
      deadline.current = monotonicTime() + remaining;
      ended.current = false;
      setSeconds(Math.max(0, Math.ceil(remaining / 1000)));
      setQuestionIndex(0);
      setAttempt(current);
    } catch (err) {
      if (document.fullscreenElement === screen.current) void document.exitFullscreen().catch(() => {});
      setError(errorText(err));
    } finally { setBusy(false); }
  }

  async function submit() {
    if (!attempt || busy || !seconds || firstUnanswered !== -1 ||
        pending.current.length || document.fullscreenElement !== screen.current) return;
    setBusy(true);
    setError('');
    try {
      const result = await post<{ status: string; percentage: number; certificate: Certificate | null }>(path + '/attempts/' + attempt.id + '/submit', { answers });
      if (result.certificate) window.dispatchEvent(new Event(CERTIFICATES_UPDATED));
      finish(result.status === 'passed' ? 'Passed with ' + result.percentage + '%.' : 'Scored ' + result.percentage + '%. You can retake this final.');
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  async function issue() {
    setBusy(true);
    setError('');
    try {
      await post<Certificate>(base + '/certificate');
      window.dispatchEvent(new Event(CERTIFICATES_UPDATED));
      await refresh();
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  async function download() {
    setBusy(true);
    setError('');
    try {
      if (status?.certificate) await downloadCourseCertificate(courseId, status.certificate.id);
    } catch (err) { setError(errorText(err)); }
    finally { setBusy(false); }
  }

  const requirements = showCertificate ? status?.pending : status?.courseworkPending;
  const questionCount = attempt?.questions.length ?? 0;
  const question = attempt?.questions[questionIndex];
  const firstUnanswered = attempt?.questions.findIndex((_, index) => answers[index] === undefined) ?? -1;
  const lastQuestion = questionIndex === questionCount - 1;
  return (
    <div ref={screen} className="course-final-screen space-y-4 rounded-2xl border border-slate-800 bg-slate-950 p-4 text-slate-200 sm:p-6">
      {error && <p role="alert" className="text-rose-300">{ui(error)}</p>}
      {notice && <p role="status">{ui(notice)}</p>}
      {attempt ? (
        <>
          <header className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-white">{attempt.title}</h2>
            <span>{ui("Time remaining")} {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
          </header>
          {unsent ? <button type="button" className={control} onClick={() => void report()}>{ui("Retry or check incident report")}</button> :
            warning ? (
              <div role="alert" className="space-y-3 rounded-xl bg-amber-950 p-4">
                <p>{ui("Malpractice warning. A second detected incident will end this attempt and require a retake.")}</p>
                <button type="button" className={control} onClick={() => {
                  void enterFullscreen().then(() => setWarning(false)).catch(err => setError(errorText(err)));
                }}>{ui("Return to exam")}</button>
              </div>
            ) : question && (
              <section aria-label={ui("Exam question")} className="mx-auto max-w-4xl space-y-5">
                <div className="flex flex-wrap justify-between gap-2 text-sm text-slate-300">
                  <h3 ref={questionHeading} tabIndex={-1} className="font-semibold outline-none">
                    {ui("Question")} {questionIndex + 1} {ui("of")} {questionCount}
                  </h3>
                  <span>{Object.keys(answers).length} {ui("of")} {questionCount} {ui("answered")}</span>
                </div>
                <fieldset className="min-w-0 space-y-3 rounded-xl border border-slate-700 p-4" disabled={busy}>
                  <legend className="max-w-full break-words px-1 font-semibold">{question.prompt}</legend>
                  {question.options.map((option, index) => (
                    <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-700 p-3" key={index}>
                      <input type="radio" className="mt-1 shrink-0" name={'final-question-' + questionIndex}
                        checked={answers[questionIndex] === index}
                        onChange={() => setAnswers(previous => ({ ...previous, [questionIndex]: index }))} />
                      <span className="min-w-0 break-words">{option}</span>
                    </label>
                  ))}
                </fieldset>
                {lastQuestion && firstUnanswered !== -1 && (
                  <p className="text-sm text-amber-300">{ui("Answer each question before submitting.")}</p>
                )}
                <nav aria-label={ui("Exam navigation")} className="flex flex-wrap justify-between gap-3">
                  <button type="button" className={control} disabled={busy || questionIndex === 0}
                    onClick={() => setQuestionIndex(index => index - 1)}>{ui("Previous")}</button>
                  {lastQuestion ? (
                    <div className="flex flex-wrap gap-3">
                      {firstUnanswered !== -1 && firstUnanswered !== questionIndex && (
                        <button type="button" className={control} disabled={busy}
                          onClick={() => setQuestionIndex(firstUnanswered)}>{ui("Go to unanswered question")}</button>
                      )}
                      <button type="button" className={control} disabled={busy || !seconds || firstUnanswered !== -1}
                        onClick={() => void submit()}>{ui("Submit final assessment")}</button>
                    </div>
                  ) : (
                    <button type="button" className={control} disabled={busy}
                      onClick={() => setQuestionIndex(index => index + 1)}>{ui("Next")}</button>
                  )}
                </nav>
              </section>
            )}
        </>
      ) : (
        <>
          <h2 className="text-xl font-bold text-white">{showCertificate ? 'Course certificate' : ui('Final assessments')}</h2>
          {!status && !error && <p role="status">{ui("Loading requirements?")}</p>}
          {(!showCertificate || !status?.certificate) && !!requirements?.length && (
            <div className="rounded-xl border border-amber-700/60 p-4">
              <h3 className="font-semibold">{ui("Pending requirements")}</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5">{requirements.map((item, i) => <li key={i}>{item}</li>)}</ul>
            </div>
          )}
          {!showCertificate && status && (
            <>
              {expired && <p className="text-sm text-amber-300">{ui("Course access has ended. A final started before expiry can still be resumed within its original timer.")}</p>}
              {!status.finals.length && <p>{ui("No final assessment is published for this course.")}</p>}
              {!!status.finals.length && <p className="text-sm text-slate-400">
                {ui("The exam opens in fullscreen. Turn on Do Not Disturb on your device before starting. Leaving fullscreen, switching tabs, or using restricted shortcuts may trigger an incident warning.")}
              </p>}
              {status.finals.map(exam => (
                <article className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700 p-4" key={exam.id}>
                  <div>
                    <h3 className="font-semibold">{exam.title}</h3>
                    <p className="text-sm">{exam.questionCount} {ui("questions ?")} {exam.minutes} {ui("min ? Pass at")} {exam.passingPercentage}%</p>
                  </div>
                  {exam.passed ? <span className="text-emerald-300">{ui("Passed")}</span> :
                    <RetestButton className={control} policy={exam.retry} title={exam.title}
                      disabled={busy || (!exam.canResume && (expired || !!status.courseworkPending.length))}
                      onStart={() => void start(exam)} label={exam.canResume ? ui('Resume final') : ui('Start or resume final')} />}
                </article>
              ))}
            </>
          )}
          {showCertificate && status?.certificate && (
            <div className="space-y-3">
              <p>Issued to {status.certificate.learnerName} for {status.certificate.courseTitle}.</p>
              <p className="break-all text-sm">Certificate ID {status.certificate.id}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={control} disabled={busy} onClick={() => void download()}>{ui("Download PDF")}</button>
                <CertificatePreview courseId={courseId} />
                <a className={control} href={'/certificates/verify/' + status.certificate.id}>Verify certificate</a>
              </div>
            </div>
          )}
          {showCertificate && status && !status.certificate && !status.pending.length && (
            <button type="button" className={control} disabled={busy} onClick={() => void issue()}>Retry certificate generation</button>
          )}
        </>
      )}
    </div>
  );
}
