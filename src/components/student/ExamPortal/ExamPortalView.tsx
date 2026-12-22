import { useStudentText } from '../../../i18n/useStudentText';
import React, { useEffect, useState } from 'react';
import {
  FileCheck2,
  Calendar,
  Clock,
  MapPin,
  Eye,
  FileText,
  X,
} from 'lucide-react';
import {
  SCHEDULED_EXAMINATIONS,
  STUDENT_EXAM_RESULTS,
} from '../../../data/studentData';
import { useStudentPortal } from '../../../context/StudentPortalContext';
import { authService } from '../../../services/authService';
import type { ExamResultRecord } from '../../../types/student';

const examPath = '/api/v1/student/academic/exams';
type Registration = {
  eligible: boolean; status: string | null; subject: string;
  rules: { supplementaryFor?: string; passPercent: number; maxMarks: number };
};

interface BackendExamResult {
  id: string;
  examName: string;
  subjectCode: string;
  subjectName: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  grade: string;
  resultStatus: string;
  evaluatedDate: string;
  teacherRemark?: {
    remarkText: string;
    positiveFeedback?: string | null;
    areasForImprovement?: string | null;
    generalComments?: string | null;
    authorName?: string | null;
    status: 'draft' | 'published';
    publishedAt?: string | null;
  } | null;
}

interface ExamPortalProps {
  openQuiz?: (subjectId: string, quizId: string) => void;
  resultsOnly?: boolean;
}

const formatExamDate = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const ExamPortalView: React.FC<ExamPortalProps> = ({ openQuiz, resultsOnly = false }) => {
  const ui = useStudentText();
  const useBackend = authService.isBackendConfigured();
  const { calendarEntries, calendarError, calendarLoading } = useStudentPortal();
  const [activeTab, setActiveTab] = useState<'exams' | 'results'>(resultsOnly ? 'results' : 'exams');
  const liveExams = calendarEntries.filter((entry) => entry.kind === 'exam')
    .sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? ''));
  const [viewingResult, setViewingResult] = useState<ExamResultRecord | null>(null);
  const [viewingBackendResult, setViewingBackendResult] = useState<BackendExamResult | null>(null);
  const [resultState, setResultState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [backendResults, setBackendResults] = useState<BackendExamResult[]>([]);
  const [registrations, setRegistrations] = useState<Record<string, Registration>>({});
  const [examError, setExamError] = useState('');
  const [busy, setBusy] = useState(false);

  async function examAction(id?: string, register = false) {
    setBusy(true);
    setExamError('');
    try {
      if (register) {
        await authService.request(examPath + '/' + id + '/register', {method:'POST'});
        setRegistrations(await authService.request<Record<string, Registration>>(examPath));
      } else {
        const file = await authService.download(examPath + (id ? '/' + id + '/ticket' : '/transcript'));
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = id ? 'hall-ticket.pdf' : 'academic-transcript.pdf';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
    } catch (err) { setExamError(err instanceof Error ? err.message : 'Exam request failed.'); }
    finally { setBusy(false); }
  }

  const [viewingHallTicket, setViewingHallTicket] = useState(false);

  useEffect(() => {
    if (!useBackend) return;
    let current = true;
    setExamError('');
    if (activeTab === 'exams') authService.request<Record<string, Registration>>(examPath)
      .then(rows => { if (current) setRegistrations(rows); })
      .catch(err => { if (current) setExamError(err.message); });
    authService
      .request<BackendExamResult[]>('/api/v1/student/assessments/final-results')
      .then((results) => {
        if (!current) return;
        setBackendResults(results);
        setResultState('ready');
      })
      .catch(() => { if (current) setResultState('error'); });
    return () => { current = false; };
  }, [useBackend, activeTab]);

  return (
    <div className="space-y-6 text-left">
      {/* Header */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <FileCheck2 className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
                {resultsOnly ? ui('Academic Achievement & Results') : ui('Academic Examination & Assessment Portal')}
              </h1>
              <p className="text-xs text-slate-400">
                {useBackend ? ui('Academic exam schedules and published semester results.') : ui('Official programme examinations, hall tickets, and semester scorecards.')}
              </p>
            </div>
          </div>
        </div>

        {/* 2 Main Sections Tab Navigation */}
        {!resultsOnly && (
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 self-start md:self-auto">
          {[
            { id: 'exams', label: 'A. Examinations' },
            { id: 'results', label: 'B. Examination Results' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as 'exams' | 'results')}
              className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {ui(tab.label)}
            </button>
          ))}
        </div>
        )}
      </div>

      {examError && <p role="alert" className="text-rose-300">{examError}</p>}
      {useBackend && activeTab === 'results' && backendResults.length > 0 && (
        <button className="rounded-lg bg-emerald-700 px-4 py-2 text-sm text-white" disabled={busy}
          onClick={() => void examAction()}>{ui("Download transcript and semester totals")}</button>
      )}
      {/* SECTION A: EXAMINATIONS */}
      {activeTab === 'exams' && !useBackend && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {ui("Scheduled University Examinations")}
            </span>
            <button
              onClick={() => setViewingHallTicket(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-emerald-500 text-emerald-400 text-xs font-semibold cursor-pointer transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{ui("View Examination Hall Ticket")}</span>
            </button>
          </div>

          <div className="space-y-4">
            {SCHEDULED_EXAMINATIONS.map((exam) => (
              <div
                key={exam.id}
                className="p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                  <div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      {exam.subjectCode}
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-white mt-1">
                      {exam.title}
                    </h3>
                  </div>

                  <span
                    className={`px-3 py-1 rounded-xl text-xs font-semibold self-start sm:self-auto ${
                      exam.status === 'Completed'
                        ? 'bg-slate-800 text-slate-400'
                        : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    }`}
                  >
                    {ui(exam.status)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-300">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{ui("Date:")} <strong className="text-white">{exam.date}</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>{ui("Timing:")} <strong className="text-white">{exam.time}</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-blue-400 shrink-0" />
                    <span className="truncate">{exam.venue}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/80">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    {ui("Candidate Instructions & Regulatory Guidelines:")}
                  </span>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {exam.instructions.map((inst, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                        <span>{inst}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'exams' && useBackend && (
        <section aria-label={ui("Academic examination schedule")} className="space-y-3">
          {calendarError && <p role="alert" className="text-rose-300">{ui(calendarError)}</p>}
          {calendarLoading && <p role="status" className="text-slate-400">{ui("Loading examinations...")}</p>}
          {!calendarLoading && !calendarError && !liveExams.length && <p className="text-slate-400">{ui("No scheduled examinations for your current semester.")}</p>}
          {liveExams.map((exam) => {
            const registration = registrations[exam.id];
            const isQuiz = Boolean(exam.quizId);
            const start = isQuiz ? exam.quizOpensAt : exam.startsAt;
            const end = isQuiz ? exam.quizClosesAt : exam.endsAt;
            const closed = exam.quizClosed || (end && Date.parse(end) <= Date.now());
            const upcoming = start && Date.parse(start) > Date.now();
            return (
              <article key={exam.id} className="space-y-2 rounded-2xl border border-slate-800 bg-slate-900 p-5">
                <p className="text-xs text-emerald-300">{isQuiz ? ui('Online academic quiz') : ui('Scheduled examination')}{exam.subjectCode && ' / ' + exam.subjectCode}</p>
                <h2 className="font-semibold text-white">{exam.title}</h2>
                {exam.details && <p className="text-sm text-slate-300">{exam.details}</p>}
                {start && <p className="text-sm text-slate-300">{ui("Starts")} {formatExamDate(start)}</p>}
                {end && <p className="text-sm text-slate-300">{ui("Ends")} {formatExamDate(end)}</p>}
                {exam.location && <p className="text-sm text-slate-300">{ui("Location:")} {exam.location}</p>}
                {registration && <div className="space-y-2 text-sm">
                  <p>{registration.subject} / {registration.rules.maxMarks} {ui("marks / Pass")} {registration.rules.passPercent}%
                    {registration.rules.supplementaryFor && ' / Supplementary'}</p>
                  {!registration.eligible ? <p>{ui("Only students with a released failing result in the original exam can register.")}</p>
                    : registration.status ? <p>{ui("Registration")} {ui(registration.status)}</p>
                    : upcoming ? <button disabled={busy} className="rounded-lg bg-emerald-700 px-3 py-2 text-white"
                      onClick={() => void examAction(exam.id, true)}>{ui("Register for exam")}</button> : <p>{ui("Registration closed")}</p>}
                  {registration.eligible && registration.status === 'approved' && !closed &&
                    <button disabled={busy} className="rounded-lg bg-emerald-700 px-3 py-2 text-white"
                      onClick={() => void examAction(exam.id)}>{ui("Download hall ticket")}</button>}
                </div>}
                {openQuiz && exam.subjectId && exam.quizId && (
                  <button type="button" className="rounded-lg bg-slate-800 px-3 py-2 text-sm text-emerald-300"
                    onClick={() => openQuiz(exam.subjectId!, exam.quizId!)}>
                    {closed ? ui('View quiz and attempts') : upcoming ? ui('View upcoming quiz') : ui('Open quiz')}
                  </button>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* SECTION B: EXAMINATION RESULTS */}
      {activeTab === 'results' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-800/50 text-xs text-emerald-200">
            {ui("Official semester grade sheet released under authority of the Controller of Examinations, TREDA / MLCU.")}
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 shadow">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3.5">{ui("Subject")}</th>
                  <th className="px-4 py-3.5">{ui("Term")}</th>
                  <th className="px-4 py-3.5">{ui("Marks Obtained")}</th>
                  <th className="px-4 py-3.5">{ui("Percentage")}</th>
                  <th className="px-4 py-3.5">{ui("Grade")}</th>
                  <th className="px-4 py-3.5">{ui("Status")}</th>
                  <th className="px-4 py-3.5 text-right">{ui("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-slate-300">
                {useBackend && backendResults.length === 0 && (
                  <tr><td colSpan={7} role="status" className="px-4 py-6 text-center">
                    {resultState === 'loading' ? ui('Loading results...') : resultState === 'error'
                      ? ui('Results could not be loaded. Refresh to try again.')
                      : ui('No examination results have been published for you yet.')}
                  </td></tr>
                )}
                {useBackend
                  ? backendResults.map((res) => (
                      <tr key={res.id} className="hover:bg-slate-850/60 transition-colors">
                        <td className="px-4 py-3.5">
                          <span className="font-mono text-emerald-400 font-bold block">
                            {res.subjectCode}
                          </span>
                          <span className="text-white font-medium line-clamp-1">
                            {res.subjectName}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-400 whitespace-nowrap">
                          {res.examName}
                        </td>
                        <td className="px-4 py-3.5 font-bold text-white whitespace-nowrap">
                          {res.marksObtained} / {res.maxMarks}
                        </td>
                        <td className="px-4 py-3.5 font-bold text-emerald-400 whitespace-nowrap">
                          {res.percentage}%
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="font-semibold text-white">{res.grade}</span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            {res.resultStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <button
                            onClick={() => setViewingBackendResult(res)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 text-emerald-400" />
                            <span>{res.teacherRemark ? ui('View & Remarks') : ui('Detailed View')}</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  : STUDENT_EXAM_RESULTS.map((res) => {
                  const pct = Math.round((res.marksObtained / res.maxMarks) * 100);
                  return (
                    <tr key={res.id} className="hover:bg-slate-850/60 transition-colors">
                      <td className="px-4 py-3.5">
                        <span className="font-mono text-emerald-400 font-bold block">
                          {res.subjectCode}
                        </span>
                        <span className="text-white font-medium line-clamp-1">
                          {res.subjectName}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-400 whitespace-nowrap">
                        {res.semester}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-white whitespace-nowrap">
                        {res.marksObtained} / {res.maxMarks}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-emerald-400 whitespace-nowrap">
                        {pct}%
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="font-semibold text-white">{res.grade}</span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            res.status === 'Distinction'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                          }`}
                        >
                          {ui(res.status)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          onClick={() => setViewingResult(res)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{ui("Detailed View")}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Backend Examination Result + Published Teacher Remarks Modal */}
      {viewingBackendResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 text-left relative space-y-4">
            <button
              onClick={() => setViewingBackendResult(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 inline-block mb-1">
                {ui("Official Examination Result")}
              </span>
              <h3 className="text-base font-bold text-white">
                {viewingBackendResult.subjectCode}: {viewingBackendResult.subjectName}
              </h3>
              <span className="text-xs text-slate-400 block">
                {viewingBackendResult.examName} {ui("• Evaluated")} {viewingBackendResult.evaluatedDate}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 grid grid-cols-3 gap-2 text-center text-xs">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">{ui("Marks")}</span>
                <strong className="text-white text-sm">
                  {viewingBackendResult.marksObtained} / {viewingBackendResult.maxMarks}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">{ui("Percentage")}</span>
                <strong className="text-emerald-400 text-sm">{viewingBackendResult.percentage}%</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">{ui("Grade")}</span>
                <strong className="text-white text-sm">{viewingBackendResult.grade}</strong>
              </div>
            </div>

            {viewingBackendResult.teacherRemark &&
              viewingBackendResult.teacherRemark.status === 'published' && (
                <div className="p-4 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-300 uppercase tracking-wider text-[10px]">
                      {ui("Teacher Remarks")} ({viewingBackendResult.teacherRemark.authorName || ui('Faculty')})
                    </span>
                    <span className="text-[10px] text-emerald-400 font-semibold">{ui("Published")}</span>
                  </div>
                  <p className="text-slate-200 leading-relaxed">
                    {viewingBackendResult.teacherRemark.remarkText}
                  </p>
                  {viewingBackendResult.teacherRemark.positiveFeedback && (
                    <div className="text-emerald-300/90">
                      <strong>{ui("Positive Feedback:")}</strong>{' '}
                      {viewingBackendResult.teacherRemark.positiveFeedback}
                    </div>
                  )}
                  {viewingBackendResult.teacherRemark.areasForImprovement && (
                    <div className="text-amber-300/90">
                      <strong>{ui("Areas for Improvement:")}</strong>{' '}
                      {viewingBackendResult.teacherRemark.areasForImprovement}
                    </div>
                  )}
                  {viewingBackendResult.teacherRemark.generalComments && (
                    <div className="text-slate-300">
                      <strong>{ui("Comments:")}</strong>{' '}
                      {viewingBackendResult.teacherRemark.generalComments}
                    </div>
                  )}
                </div>
              )}

            <div className="flex justify-end">
              <button
                onClick={() => setViewingBackendResult(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer hover:bg-slate-700"
              >
                {ui("Close")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Result Scorecard Modal */}
      {viewingResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 text-left relative">
            <button
              onClick={() => setViewingResult(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 inline-block mb-1">
              {ui("Official University Transcript Entry")}
            </span>
            <h3 className="text-base font-bold text-white mb-1">
              {viewingResult.subjectCode}: {viewingResult.subjectName}
            </h3>
            <span className="text-xs text-slate-400 block mb-4">
              {viewingResult.examName} {ui("• Evaluated")} {viewingResult.date}
            </span>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 grid grid-cols-3 gap-2 text-center text-xs mb-4">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">{ui("Marks")}</span>
                <strong className="text-white text-sm">{viewingResult.marksObtained} / {viewingResult.maxMarks}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">{ui("Percentage")}</span>
                <strong className="text-emerald-400 text-sm">
                  {Math.round((viewingResult.marksObtained / viewingResult.maxMarks) * 100)}%
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">{ui("Grade")}</span>
                <strong className="text-white text-sm">{viewingResult.grade.split(' ')[0]}</strong>
              </div>
            </div>

            <div className="text-xs text-slate-300 space-y-1 mb-4">
              <span className="font-bold text-slate-400 text-[10px] uppercase tracking-wider block">
                {ui("Evaluator Observations:")}
              </span>
              <p className="leading-relaxed bg-slate-950/70 p-3 rounded-xl border border-slate-850">
                {viewingResult.remarks}
              </p>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setViewingResult(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer hover:bg-slate-700"
              >
                {ui("Close Transcript")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hall Ticket Modal */}
      {viewingHallTicket && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 text-left shadow-2xl relative">
            <button
              onClick={() => setViewingHallTicket(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="text-center pb-4 border-b border-slate-800">
              <span className="text-xs font-bold tracking-tight text-white uppercase block">
                TREDA BANGALORE & MLCU
              </span>
              <span className="text-[11px] text-emerald-400 font-semibold block">
                University Examination Admission Hall Ticket (Nov 2026)
              </span>
            </div>

            <div className="py-4 space-y-2 text-xs text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">{ui("Candidate Name:")}</span>
                <strong className="text-white">Priya Sharma</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{ui("Assigned Student ID:")}</span>
                <strong className="font-mono text-emerald-400">MSW-2026-042</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{ui("Programme:")}</span>
                <span className="text-white">Master of Social Work (MSW)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">{ui("Examination Centre:")}</span>
                <span className="text-white">TREDA Main Campus Hall 2, Desk #42</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 text-center">
              {ui("Candidate must produce physical photo ID along with this hall ticket at the examination desk.")}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => alert('Printing Official Examination Admission Ticket...')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
              >
                {ui("Print Ticket")}
              </button>
              <button
                onClick={() => setViewingHallTicket(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {ui("Close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
