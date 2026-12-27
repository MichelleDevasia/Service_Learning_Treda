import { RetestButton } from '../../common/RetestButton';
import { useStudentText } from '../../../i18n/useStudentText';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileAudio,
  FileText,
  FileVideo,
  HelpCircle,
  Lock,
  Play,
  PlayCircle,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { QuizItem, Subject } from '../../../types/student';
import type {
  AssessmentAssignment,
  AssessmentQuiz,
  DemoAssignmentSubmission,
  StudentGeneratedQuiz,
  StudentQuizResult,
  SubmissionFormat,
} from '../../../types/assessment';
import { downloadAuthenticatedFile } from '../../../services/browserDownload';
import { authService } from '../../../services/authService';
import { STUDENT_QUIZZES } from '../../../data/studentData';
import { QuizRunner } from '../ExamPortal/QuizRunner';
import { useStudentPortal } from '../../../context/StudentPortalContext';
import { DEMO_STUDENT_IDENTITY } from '../../../data/assessmentDemoData';
import {
  type AssessmentDemoState,
  loadAssessmentDemoState,
  saveAssessmentDemoState,
} from '../../../services/assessmentDemoStore';

interface StudentAssessmentsPanelProps {
  subject: Subject;
  initialTab?: 'assignments' | 'quizzes';
  submissionsOnly?: boolean;
  highlightedQuizId?: string;
}

const FORMAT_LABELS: Record<SubmissionFormat, string> = {
  text: 'Online Text Response',
  pdf: 'PDF Document (.pdf)',
  word: 'Word Document (.doc/.docx)',
  editable_document: 'Editable Worksheet',
  video: 'Video Upload (.mp4/.mov)',
  audio: 'Audio Upload (.mp3/.wav)',
};

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Not set';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function getDeadlineCountdown(deadlineIso: string): string {
  const diffMs = new Date(deadlineIso).getTime() - Date.now();
  if (Number.isNaN(diffMs)) return '';
  if (diffMs <= 0) return 'Deadline passed';
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  if (days > 0) return `${days}d ${hours}h remaining`;
  return `${hours}h remaining`;
}

function stripDangerousHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '');
}

export const StudentAssessmentsPanel: React.FC<StudentAssessmentsPanelProps> = ({
  subject,
  initialTab = 'assignments',
  submissionsOnly = false,
  highlightedQuizId,
}) => {
  const ui = useStudentText();
  const useBackend = authService.isBackendConfigured();
  const [downloadError, setDownloadError] = useState('');
  const currentUser = authService.getCurrentUser();
  const { quizSubmissions } = useStudentPortal();
  const [activeInteractiveQuiz, setActiveInteractiveQuiz] = useState<QuizItem | null>(null);
  const [innerTab, setInnerTab] = useState<'assignments' | 'quizzes'>(initialTab);
  const [demoState, setDemoState] = useState<AssessmentDemoState>(() =>
    useBackend
      ? {
          assignments: [],
          questionBanks: [],
          quizzes: [],
          submissions: [],
          quizAttempts: [],
        }
      : loadAssessmentDemoState(),
  );
  const [backendError, setBackendError] = useState<string | null>(null);
  const [submittingBackend, setSubmittingBackend] = useState(false);
  const [showAllProgrammeItems, setShowAllProgrammeItems] = useState(true);

  // Selected Assignment & Submission state
  const [selectedAssignment, setSelectedAssignment] =
    useState<AssessmentAssignment | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<SubmissionFormat>('text');
  const [textResponse, setTextResponse] = useState('');
  const [uploadedFile, setUploadedFile] = useState<{
    name: string;
    size: string;
    previewUrl?: string;
    rawFile?: File;
  } | null>(null);
  const [receiptSubmission, setReceiptSubmission] =
    useState<DemoAssignmentSubmission | null>(null);

  // Selected Quiz & Live Quiz Engine state
  const [selectedQuiz, setSelectedQuiz] = useState<AssessmentQuiz | null>(null);
  const [quizComingSoonOpen, setQuizComingSoonOpen] = useState(false);
  const [subjectBanks, setSubjectBanks] = useState<
    Array<{ id: string; title: string; category: string; eligibleQuestionCount: number; retry?: import('../../../types/assessment').RetryPolicy }>
  >([]);
  const [myQuizAttempts, setMyQuizAttempts] = useState<StudentQuizResult[]>([]);
  const [activeAttempt, setActiveAttempt] = useState<StudentGeneratedQuiz | null>(null);
  const [attemptAnswers, setAttemptAnswers] = useState<Record<string, string>>({});
  const [attemptResult, setAttemptResult] = useState<StudentQuizResult | null>(null);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!activeAttempt?.expiresAt || attemptResult) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeAttempt, attemptResult]);
  const seconds = activeAttempt?.expiresAt ? Math.max(0, Math.ceil((Date.parse(activeAttempt.expiresAt) - now) / 1000)) : null;
  const [submittingQuiz, setSubmittingQuiz] = useState(false);

  const requestId = React.useRef(0);
  const [loading, setLoading] = useState(useBackend);
  const loadBackendSubjectAssessments = React.useCallback(async () => {
    if (!useBackend || !subject.id) return;
    const id = ++requestId.current;
    setLoading(true);
    setBackendError(null);
    try {
      const [asgItems, quizItems, bankItems, attemptItems] = await Promise.all([
        authService.request<
          Array<{
            assignment: AssessmentAssignment;
            availability: string;
            mySubmission: DemoAssignmentSubmission | null;
          }>
        >(`/api/v1/student/assessments/subjects/${subject.id}/assignments`),
        authService.request<
          Array<{
            quiz: AssessmentQuiz;
            availability: AssessmentQuiz['availability'];
          }>
        >(`/api/v1/student/assessments/subjects/${subject.id}/quizzes`),
        authService.request<
          Array<{ id: string; title: string; category: string; eligibleQuestionCount: number; retry?: import('../../../types/assessment').RetryPolicy }>
        >(`/api/v1/student/assessments/subjects/${subject.id}/question-banks`),
        authService.request<StudentQuizResult[]>('/api/v1/student/assessments/attempts'),
      ]);
      if (id !== requestId.current) return;
      setDemoState({
        assignments: asgItems.map((item) => item.assignment),
        questionBanks: [],
        quizzes: quizItems.map(({ quiz, availability }) => ({ ...quiz, availability })),
        submissions: asgItems
          .map((item) => item.mySubmission)
          .filter((s): s is DemoAssignmentSubmission => Boolean(s)),
        quizAttempts: [],
      });
      setSubjectBanks(bankItems);
      setMyQuizAttempts(attemptItems);
    } catch (err) {
      if (id !== requestId.current) return;
      setBackendError(
        err instanceof Error ? err.message : 'Failed to load subject assessments.',
      );
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [useBackend, subject.id]);

  const handleGenerateQuiz = async (opts: { quizId?: string; bankId?: string }) => {
    if (!useBackend) return;
    setBackendError(null);
    setGeneratingQuiz(true);
    setAttemptResult(null);
    setAttemptAnswers({});
    try {
      const url = opts.quizId
        ? `/api/v1/student/assessments/quizzes/${opts.quizId}/generate`
        : `/api/v1/student/assessments/question-banks/${opts.bankId}/generate?questionCount=10`;
      const generated = await authService.request<StudentGeneratedQuiz>(url, {
        method: 'POST',
      });
      setSelectedQuiz(null);
      setNow(Date.now());
      setActiveAttempt(generated);
      void loadBackendSubjectAssessments();
    } catch (err) {
      setBackendError(
        err instanceof Error ? err.message : 'Failed to generate randomised quiz.',
      );
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const handleSubmitGeneratedQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useBackend || !activeAttempt) return;
    setBackendError(null);
    setSubmittingQuiz(true);
    try {
      const result = await authService.request<StudentQuizResult>(
        `/api/v1/student/assessments/attempts/${activeAttempt.attemptId}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({ answers: attemptAnswers }),
        },
      );
      setAttemptResult(result);
      await loadBackendSubjectAssessments();
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : 'Failed to submit quiz.');
    } finally {
      setSubmittingQuiz(false);
    }
  };

  // Load from PostgreSQL when configured; otherwise sync localStorage demo state
  useEffect(() => {
    if (useBackend) {
      const refresh = () => void loadBackendSubjectAssessments();
      refresh();
      window.addEventListener('focus', refresh);
      return () => {
        requestId.current++;
        window.removeEventListener('focus', refresh);
      };
    }
    const sync = () => setDemoState(loadAssessmentDemoState());
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', sync);
    };
  }, [useBackend, loadBackendSubjectAssessments]);

  // Visible assignments (never show draft or archived to students)
  const visibleAssignments = useMemo(() => {
    const nonDraft = demoState.assignments.filter(
      (a) => a.status !== 'draft' && a.status !== 'archived',
    );
    if (showAllProgrammeItems) return nonDraft;
    const subCode = (subject.code || '').toLowerCase();
    const subName = (subject.name || '').toLowerCase();
    const matched = nonDraft.filter(
      (a) =>
        (a.subjectCode && a.subjectCode.toLowerCase() === subCode) ||
        (a.subjectName && a.subjectName.toLowerCase() === subName),
    );
    return matched.length > 0 ? matched : nonDraft;
  }, [demoState.assignments, subject.code, subject.name, showAllProgrammeItems]);

  // Visible quizzes (never show draft or archived to students)
  const visibleQuizzes = useMemo(() => {
    const nonDraft = demoState.quizzes.filter(
      (q) => q.status !== 'draft' && q.status !== 'archived',
    );
    if (showAllProgrammeItems) return nonDraft;
    const subCode = (subject.code || '').toLowerCase();
    const subName = (subject.name || '').toLowerCase();
    const matched = nonDraft.filter(
      (q) =>
        (q.subjectCode && q.subjectCode.toLowerCase() === subCode) ||
        (q.subjectName && q.subjectName.toLowerCase() === subName),
    );
    return matched.length > 0 ? matched : nonDraft;
  }, [demoState.quizzes, subject.code, subject.name, showAllProgrammeItems]);

  const getStudentSubmissionFor = (assignmentId: string) =>
    useBackend
      ? demoState.submissions.find((s) => s.assignmentId === assignmentId)
      : demoState.submissions.find(
          (s) =>
            s.assignmentId === assignmentId &&
            s.studentId === DEMO_STUDENT_IDENTITY.studentId,
        );

  const resultBank = subjectBanks.find(b => b.id === activeAttempt?.questionBankId);
  const resultQuiz = visibleQuizzes.find(q => q.id === activeAttempt?.quizId);
  const getStudentAttemptFor = (quizId: string) =>
    demoState.quizAttempts.find(
      (att) =>
        att.quizId === quizId && att.studentId === DEMO_STUDENT_IDENTITY.studentId,
    );

  const openAssignmentDetail = (asg: AssessmentAssignment) => {
    setSelectedAssignment(asg);
    setSelectedFormat(asg.allowedSubmissionTypes[0] || 'text');
    setTextResponse('');
    setUploadedFile(null);
    setReceiptSubmission(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kb = Math.max(1, Math.round(file.size / 1024));
    const size = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
    const previewUrl =
      selectedFormat === 'video' || selectedFormat === 'audio'
        ? URL.createObjectURL(file)
        : undefined;
    setUploadedFile({ name: file.name, size, previewUrl, rawFile: file });
  };

  const handleDownloadDemoAttachment = (fileName: string, summary?: string) => {
    if (useBackend && selectedAssignment) {
      const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
      window.open(
        `${base}/api/v1/student/assessments/assignments/${selectedAssignment.id}/attachment`,
        '_blank',
        'noopener,noreferrer',
      );
      return;
    }
    const content = `TREDA LMS DEMO ATTACHMENT\nFile: ${fileName}\n\n${
      summary || 'Sample assignment worksheet/document for student download.'
    }\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmitDemoAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssignment) return;
    if (selectedFormat === 'text' && !textResponse.trim()) return;
    if (selectedFormat !== 'text' && !uploadedFile) return;

    if (useBackend) {
      setBackendError(null);
      setSubmittingBackend(true);
      try {
        const fd = new FormData();
        fd.append('submissionType', selectedFormat);
        if (selectedFormat === 'text') {
          fd.append('textContent', textResponse.trim());
        } else if (uploadedFile?.rawFile) {
          fd.append('file', uploadedFile.rawFile);
        }
        const saved = await authService.request<DemoAssignmentSubmission>(
          `/api/v1/student/assessments/assignments/${selectedAssignment.id}/submit`,
          { method: 'POST', body: fd },
        );
        setReceiptSubmission(saved);
        await loadBackendSubjectAssessments();
      } catch (err) {
        setBackendError(err instanceof Error ? err.message : 'Failed to submit assignment.');
      } finally {
        setSubmittingBackend(false);
      }
      return;
    }

    const existing = getStudentSubmissionFor(selectedAssignment.id);
    const nowIso = new Date().toISOString();
    const isLate = new Date(nowIso).getTime() > new Date(selectedAssignment.deadlineAt).getTime();

    const newSub: DemoAssignmentSubmission = {
      id: existing?.id || `sub-${Date.now()}`,
      referenceCode:
        existing?.referenceCode ||
        `DEMO-SUB-${Math.floor(1000 + Math.random() * 9000)}`,
      assignmentId: selectedAssignment.id,
      assignmentTitle: selectedAssignment.title,
      studentName: DEMO_STUDENT_IDENTITY.studentName,
      studentId: DEMO_STUDENT_IDENTITY.studentId,
      programmeCode: DEMO_STUDENT_IDENTITY.programmeCode,
      subjectOrCourse:
        selectedAssignment.subjectName ||
        selectedAssignment.courseTitle ||
        subject.name,
      submissionType: selectedFormat,
      submittedAt: nowIso,
      textContent: selectedFormat === 'text' ? textResponse.trim() : undefined,
      fileName: selectedFormat !== 'text' ? uploadedFile?.name : undefined,
      fileSize: selectedFormat !== 'text' ? uploadedFile?.size : undefined,
      isLate,
      status: isLate ? 'late' : 'submitted',
      previousSubmissionAt: existing?.submittedAt,
      isDemo: true,
    };

    const nextSubmissions = existing
      ? demoState.submissions.map((s) => (s.id === existing.id ? newSub : s))
      : [newSub, ...demoState.submissions];

    const nextAssignments = demoState.assignments.map((a) =>
      a.id === selectedAssignment.id && !existing
        ? { ...a, submissionsCount: a.submissionsCount + 1 }
        : a,
    );

    const nextState: AssessmentDemoState = {
      ...demoState,
      assignments: nextAssignments,
      submissions: nextSubmissions,
    };
    saveAssessmentDemoState(nextState);
    setDemoState(nextState);
    setReceiptSubmission(newSub);
  };

  return (
    <div className="space-y-4">
      {/* Identity / Mode Banner */}
      <div
        className={`p-4 rounded-2xl bg-slate-900 border flex flex-wrap items-center justify-between gap-3 ${
          useBackend ? 'border-emerald-500/30' : 'border-amber-500/30'
        }`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`p-2 rounded-xl ${
              useBackend
                ? 'bg-emerald-500/10 text-emerald-400'
                : 'bg-amber-500/10 text-amber-400'
            }`}
          >
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div
              className={`text-xs font-bold uppercase tracking-wider ${
                useBackend ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {useBackend
                ? 'LIVE ACADEMIC ASSESSMENTS (POSTGRESQL)'
                : 'DEMO MODE — Not saved to server'}
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              {ui("Signed in as")}{' '}
              <span className="font-semibold text-white">
                {useBackend
                  ? currentUser?.name || 'Enrolled Student'
                  : DEMO_STUDENT_IDENTITY.studentName}
              </span>{' '}
              {!useBackend &&
                `(${DEMO_STUDENT_IDENTITY.studentId} · ${DEMO_STUDENT_IDENTITY.programmeCode} Sem ${DEMO_STUDENT_IDENTITY.semesterNumber})`}
            </div>
          </div>
        </div>

        {!useBackend && (
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showAllProgrammeItems}
              onChange={(e) => setShowAllProgrammeItems(e.target.checked)}
              className="rounded border-slate-700 bg-slate-800"
            />
            Show all programme &amp; course demo items
          </label>
        )}
      </div>

      {backendError && (
        <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
          {ui(backendError)}
        </div>
      )}

      {downloadError && <p role="alert" className="text-rose-300">{ui(downloadError)}</p>}
      {submissionsOnly && <h2 className="text-lg font-bold text-white">{ui("Submitted documents and responses")}</h2>}
      {!submissionsOnly && (
      <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-slate-900 border border-slate-800 w-fit">
        <button
          type="button"
          onClick={() => setInnerTab('assignments')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            innerTab === 'assignments'
              ? 'bg-amber-500 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <FileText className="w-4 h-4" />
          {ui("Assignments")} ({visibleAssignments.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setInnerTab('quizzes');
            if (useBackend) void loadBackendSubjectAssessments();
          }}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            innerTab === 'quizzes'
              ? 'bg-emerald-500 text-slate-950 shadow-sm'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
        >
          <HelpCircle className="w-4 h-4" />
          {ui("Quizzes")} ({visibleQuizzes.length})
        </button>
      </div>

      )}
      {/* ASSIGNMENTS TAB */}
      {innerTab === 'assignments' && (
        <div className="space-y-3">
          {submissionsOnly && !loading && !backendError && !demoState.submissions.length && (
            <p className="text-sm text-slate-400">{ui("You have not submitted work for this subject yet.")}</p>
          )}
          {visibleAssignments.map((asg) => {
            const sub = getStudentSubmissionFor(asg.id);
            if (submissionsOnly && !sub) return null;
            const isUpcoming = asg.status === 'scheduled';
            const isClosed = asg.status === 'closed';
            const statusLabel = sub
              ? sub.status === 'evaluated'
                ? `Evaluated (${sub.marks ?? '-'}/${asg.maxMarks})`
                : sub.isLate
                  ? 'Submitted (Late)'
                  : 'Submitted'
              : isUpcoming
                ? 'Upcoming'
                : isClosed
                  ? 'Closed'
                  : 'Available';

            return (
              <div
                key={asg.id}
                className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-700 transition-colors"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{asg.title}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        sub
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : isUpcoming
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            : isClosed
                              ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                              : 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                      }`}
                    >
                      {ui(statusLabel)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{asg.description}</p>
                  {submissionsOnly && sub && (
                    <div className="space-y-2 text-sm text-slate-300">
                      <p>{ui("Submitted")} {formatDateTime(sub.submittedAt)} / {sub.referenceCode}</p>
                      {sub.feedback && <p className="whitespace-pre-wrap">{ui("Feedback:")} {sub.feedback}</p>}
                      {sub.textContent && <details><summary>{ui("View submitted response")}</summary><p className="whitespace-pre-wrap break-words">{sub.textContent}</p></details>}
                      {sub.fileName && <button type="button" className="text-emerald-300 underline" onClick={() => {
                        setDownloadError('');
                        void downloadAuthenticatedFile('/api/v1/student/assessments/submissions/' + sub.id + '/download', sub.fileName!)
                          .catch((err: Error) => setDownloadError(err.message));
                      }}>{ui("Download")} {sub.fileName}</button>}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-amber-400" />
                      {ui("Due:")} {formatDateTime(asg.deadlineAt)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Clock className="w-3.5 h-3.5" />
                      {getDeadlineCountdown(asg.deadlineAt)}
                    </span>
                    <span>{ui("Max Marks:")} {asg.maxMarks}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openAssignmentDetail(asg)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold shrink-0 transition-colors"
                >
                  {sub ? ui('View / Resubmit') : isUpcoming ? ui('View Details') : ui('Open & Submit')}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* QUIZZES TAB */}
      {innerTab === 'quizzes' && (
        <div className="space-y-4">
          {!useBackend && (
            <div className="space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Interactive Classroom Quizzes (Timed MCQs &amp; Instant Scoring)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {STUDENT_QUIZZES.map((quiz) => {
                  const previousAttempt = quizSubmissions[quiz.id];
                  return (
                    <div
                      key={quiz.id}
                      className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between space-y-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            {quiz.subjectCode}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {quiz.questions.length} MCQs • {quiz.timeLimitMinutes} {ui("Mins")}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-white leading-snug">
                          {quiz.title}
                        </h3>
                        <p className="text-xs text-slate-400">
                          Evaluates understanding of core theoretical foundations and diagnostic competencies.
                        </p>
                      </div>

                      {previousAttempt ? (
                        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-center justify-between">
                          <div>
                            <span className="text-slate-400 block text-[11px]">{ui("Previous Best Score:")}</span>
                            <strong className="text-emerald-400 font-bold">
                              {previousAttempt.score} / {previousAttempt.maxScore} ({previousAttempt.percentage}%)
                            </strong>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300">
                            {previousAttempt.passed ? ui('PASSED') : 'NEEDS PRACTICE'}
                          </span>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400">
                          {ui("Not yet attempted. Passing threshold:")} {quiz.passingPercentage}%.
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setActiveInteractiveQuiz(quiz)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer shadow"
                      >
                        {previousAttempt ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{previousAttempt ? 'Review or Retake Quiz' : 'Start Interactive Quiz'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {useBackend && !backendError && !visibleQuizzes.length && (
            <p role="status" className="text-sm text-slate-400">
              {loading ? ui('Loading quizzes...') : ui('No published quizzes for this subject yet.')}
            </p>
          )}
          {visibleQuizzes.map((quiz) => {
            const attempt = getStudentAttemptFor(quiz.id);
            const attempts = myQuizAttempts.filter(a => a.quizId === quiz.id);
            const resume = attempts.some(a => a.status === 'in_progress' && (!a.expiresAt || Date.parse(a.expiresAt) > Date.now()));
            const exhausted = !!quiz.retry?.reason || (!!quiz.maxAttempts && attempts.length >= quiz.maxAttempts && !resume);
            const pending = quiz.availability === 'pending_review';
            const isUpcoming = useBackend ? quiz.availability === 'upcoming' : quiz.status === 'scheduled';
            const isClosed = useBackend ? quiz.availability === 'closed' : quiz.status === 'closed';
            return (
              <div
                key={quiz.id}
                aria-current={quiz.id === highlightedQuizId ? 'true' : undefined}
                className={'p-5 rounded-2xl bg-slate-900 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ' +
                  (quiz.id === highlightedQuizId ? 'border-emerald-500' : 'border-slate-800')}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-white">{quiz.title}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        isUpcoming || pending
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : isClosed
                            ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {pending ? ui('Awaiting question bank approval') : isUpcoming ? ui('Upcoming') : isClosed ? ui('Closed') : ui('Available')}
                    </span>
                    {attempt && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                        Demo Attempt: {attempt.score}/{attempt.maxMarks}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">{quiz.instructions}</p>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-1">
                    <span>{quiz.questionsToPresent} {ui("Questions")}</span>
                    {quiz.retry?.reason && <span className="text-amber-300">{quiz.retry.reason}</span>}
                    {quiz.retry?.deadline && <span>Finish by {formatDateTime(quiz.retry.deadline)}</span>}
                    {quiz.maxAttempts && <span>{ui("Attempts used:")} {attempts.length}/{quiz.maxAttempts}</span>}
                    <span>{ui("Max Marks:")} {quiz.maxMarks}</span>
                    <span>{ui("Opens:")} {formatDateTime(quiz.publicationAt)}</span>
                    <span>{ui("Closes:")} {formatDateTime(quiz.closingAt)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedQuiz(quiz)}
                  disabled={useBackend && (exhausted || quiz.availability !== 'available')}
                  className="disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shrink-0 transition-colors"
                >
                  {useBackend ? exhausted ? ui('No attempts left') : resume ? ui('Resume quiz') : quiz.retry?.used ? 'Retest' : ui('Open quiz') : ui('Quiz Details')}
                </button>
              </div>
            );
          })}

          {useBackend && subjectBanks.length > 0 && (
            <div className="pt-3 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Approved Question Banks (Generate 10 Random MCQs)
              </div>
              {subjectBanks.map((bank) => (
                <div
                  key={bank.id}
                  className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-white">{bank.title}</div>
                    <div className="text-xs text-slate-400">
                      {bank.category} · {bank.eligibleQuestionCount} eligible MCQs in bank
                    </div>
                  </div>
                  <RetestButton policy={bank.retry} title={bank.title}
                    disabled={generatingQuiz || bank.eligibleQuestionCount < 10}
                    onStart={() => void handleGenerateQuiz({ bankId: bank.id })}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white text-xs font-bold shrink-0"
                    label={generatingQuiz ? 'Generating...' : 'Generate Quiz (10 Qs)'} />
                </div>
              ))}
            </div>
          )}

          {useBackend && myQuizAttempts.length > 0 && (
            <div className="pt-3 space-y-2.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {ui("My Quiz Attempt History")}
              </div>
              {myQuizAttempts.map((att) => (
                <div
                  key={att.attemptId}
                  className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-white">{att.quizTitle}</span>{' '}
                    <span className="text-slate-400">{ui("· Attempt #")}{att.attemptNumber}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-emerald-300 font-bold">
                      {att.status === 'submitted'
                        ? `${att.score} / ${att.maxScore} (${att.percentage}%)`
                        : ui('In Progress')}
                    </span>
                    {att.submittedAt && (
                      <span className="text-slate-500">{formatDateTime(att.submittedAt)}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ASSIGNMENT DETAIL & SUBMISSION MODAL */}
      {selectedAssignment && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5 text-slate-100">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white">
                  {selectedAssignment.title}
                </h3>
                <div className="text-xs text-slate-400 mt-0.5">
                  {ui("Max Marks:")} {selectedAssignment.maxMarks} · {ui('Due:')}{' '}
                  {formatDateTime(selectedAssignment.deadlineAt)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAssignment(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Prompt / Attachment */}
            {selectedAssignment.richTextContent && (
              <div
                className="p-4 rounded-xl bg-slate-950 border border-slate-800 prose prose-sm prose-invert max-w-none text-xs leading-relaxed"
                dangerouslySetInnerHTML={{
                  __html: stripDangerousHtml(selectedAssignment.richTextContent),
                }}
              />
            )}

            {selectedAssignment.attachment && (
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-white">
                    {selectedAssignment.attachment.name}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {selectedAssignment.attachment.fileType} ·{' '}
                    {selectedAssignment.attachment.fileSize}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleDownloadDemoAttachment(
                      selectedAssignment.attachment!.name,
                      selectedAssignment.attachment!.previewSummary,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  {ui("Download")}
                </button>
              </div>
            )}

            {/* Demo Receipt Confirmation */}
            {receiptSubmission ? (
              <div className="p-5 rounded-2xl bg-emerald-950/50 border border-emerald-500/40 space-y-2">
                <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5" />
                  Submission Recorded (DEMO MODE — Not saved to server)
                </div>
                <div className="text-xs text-slate-200 space-y-1">
                  <div>
                    <strong>{ui("Reference Code:")}</strong>{' '}
                    <span className="font-mono">{receiptSubmission.referenceCode}</span>
                  </div>
                  <div>
                    <strong>{ui("Format:")}</strong>{' '}
                    {ui(FORMAT_LABELS[receiptSubmission.submissionType])}
                  </div>
                  <div>
                    <strong>{ui("Timestamp:")}</strong>{' '}
                    {formatDateTime(receiptSubmission.submittedAt)}
                  </div>
                  {receiptSubmission.previousSubmissionAt && (
                    <div className="text-amber-300">
                      Previous submission replaced (was{' '}
                      {formatDateTime(receiptSubmission.previousSubmissionAt)})
                    </div>
                  )}
                </div>
              </div>
            ) : selectedAssignment.status === 'scheduled' ? (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                {ui("This assignment is scheduled to open on")}{' '}
                {formatDateTime(selectedAssignment.publicationAt)}.
              </div>
            ) : selectedAssignment.status === 'closed' ? (
              <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {ui("Submissions are closed for this assignment.")}
              </div>
            ) : (
              <form onSubmit={handleSubmitDemoAssignment} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    {ui("Choose Submission Format")}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {selectedAssignment.allowedSubmissionTypes.map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => {
                          setSelectedFormat(fmt);
                          setUploadedFile(null);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                          selectedFormat === fmt
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {ui(FORMAT_LABELS[fmt])}
                      </button>
                    ))}
                  </div>
                </div>

                {selectedFormat === 'text' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      {ui('Online Text Response')} *
                    </label>
                    <textarea
                      required
                      rows={5}
                      value={textResponse}
                      onChange={(e) => setTextResponse(e.target.value)}
                      placeholder={ui("Write your assignment response here...")}
                      className="w-full p-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedFormat === 'editable_document' && (
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadDemoAttachment(
                            `${selectedAssignment.id}-worksheet.docx`,
                            'Editable Worksheet Template',
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {ui("Download Worksheet Template")}
                      </button>
                    )}

                    <label className="flex flex-col items-center justify-center p-5 rounded-xl border border-dashed border-slate-700 bg-slate-950 cursor-pointer hover:border-amber-500/60">
                      <Upload className="w-6 h-6 text-amber-400 mb-2" />
                      <span className="text-xs font-semibold text-slate-200">
                        {uploadedFile
                          ? `${uploadedFile.name} (${uploadedFile.size})`
                          : `${ui('Click to select')} ${ui(FORMAT_LABELS[selectedFormat])}`}
                      </span>
                      <input
                        type="file"
                        className="hidden"
                        accept={
                          selectedFormat === 'pdf'
                            ? '.pdf'
                            : selectedFormat === 'word' ||
                                selectedFormat === 'editable_document'
                              ? '.doc,.docx,.pdf'
                              : selectedFormat === 'video'
                                ? 'video/*'
                                : 'audio/*'
                        }
                        onChange={handleFileChange}
                      />
                    </label>

                    {uploadedFile?.previewUrl && selectedFormat === 'video' && (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-xs text-slate-400">
                          <FileVideo className="w-3.5 h-3.5" />
                          {ui("Local Video Preview")}
                        </div>
                        <video
                          controls
                          src={uploadedFile.previewUrl}
                          className="w-full max-h-56 rounded-xl bg-black"
                        />
                      </div>
                    )}

                    {uploadedFile?.previewUrl && selectedFormat === 'audio' && (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-xs text-slate-400">
                          <FileAudio className="w-3.5 h-3.5" />
                          {ui("Local Audio Preview")}
                        </div>
                        <audio controls src={uploadedFile.previewUrl} className="w-full" />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setSelectedAssignment(null)}
                    className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300"
                  >
                    {ui("Close")}
                  </button>
                  <button
                    type="submit"
                    disabled={submittingBackend}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-bold"
                  >
                    {submittingBackend
                      ? ui('Submitting...')
                      : useBackend
                        ? ui('Submit Assignment')
                        : 'Submit Demo Assignment'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* QUIZ DETAILS MODAL */}
      {selectedQuiz && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg p-6 space-y-4 text-slate-100">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white">{selectedQuiz.title}</h3>
                <div className="text-xs text-slate-400 mt-0.5">
                  {selectedQuiz.subjectName || selectedQuiz.courseTitle}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQuiz(null)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {selectedQuiz.instructions}
              {!!selectedQuiz.retry?.used && !selectedQuiz.retry.resume && <span className="block text-amber-300">
                Retest ? Attempt {selectedQuiz.retry.used + 1} of {selectedQuiz.retry.limit}.
                {selectedQuiz.retry.deadline && ' Finish by ' + formatDateTime(selectedQuiz.retry.deadline)}
              </span>}
            </p>

            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs">
              <div>
                <span className="text-slate-400">{ui("Questions:")}</span>{' '}
                <strong className="text-white">{selectedQuiz.questionsToPresent}</strong>
              </div>
              <div>
                <span className="text-slate-400">{ui("Max Marks:")}</span>{' '}
                <strong className="text-white">{selectedQuiz.maxMarks}</strong>
              </div>
              <div>
                <span className="text-slate-400">{ui("Opens:")}</span>{' '}
                <strong className="text-white">
                  {formatDateTime(selectedQuiz.publicationAt)}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">{ui("Closes:")}</span>{' '}
                <strong className="text-white">
                  {formatDateTime(selectedQuiz.closingAt)}
                </strong>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedQuiz(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300"
              >
                {ui("Close")}
              </button>
              <button
                type="button"
                disabled={(useBackend ? selectedQuiz.availability !== 'available' : selectedQuiz.status !== 'published') || generatingQuiz}
                onClick={() => {
                  if (useBackend) {
                    void handleGenerateQuiz({ quizId: selectedQuiz.id });
                  } else {
                    setQuizComingSoonOpen(true);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold ${
                  (useBackend ? selectedQuiz.availability === 'available' : selectedQuiz.status === 'published')
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <PlayCircle className="w-4 h-4" />
                {useBackend
                  ? generatingQuiz
                    ? 'Generating...'
                    : selectedQuiz.retry?.used && !selectedQuiz.retry.resume ? 'Start retest' : 'Generate Quiz'
                  : 'Attempt Quiz'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIVE RANDOMISED QUIZ ATTEMPT & RESULT MODAL */}
      {activeAttempt && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-5 text-slate-100">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white">
                  {activeAttempt.title} {ui("— Attempt #")}{activeAttempt.attemptNumber}
                </h3>
                <div className="text-xs text-slate-400 mt-0.5">
                  {attemptResult
                    ? 'Graded by Backend'
                    : `Answered ${Object.keys(attemptAnswers).length} of ${activeAttempt.totalQuestions} questions`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveAttempt(null);
                  setAttemptResult(null);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {backendError && <p role="alert" className="text-rose-300">{ui(backendError)}</p>}
            {!attemptResult && seconds !== null && <p className="sticky top-0 bg-slate-900 py-2 text-amber-300">
              {seconds ? ui('Time left ') + Math.floor(seconds / 60) + 'm ' + seconds % 60 + 's' : ui('Time expired. Close this attempt.')}
            </p>}
            {attemptResult ? (
              <div className="space-y-4">
                <div className="p-5 rounded-2xl bg-emerald-950/50 border border-emerald-500/40 space-y-3">
                  <div className="text-base font-bold text-emerald-300">
                    {attemptResult.passed ? ui('Passed') : ui('Failed')}: {attemptResult.score} / {attemptResult.maxScore} (
                    {attemptResult.percentage}%)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="text-slate-400">{ui("Total Questions")}</div>
                      <div className="text-base font-bold text-white">
                        {attemptResult.totalQuestions}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="text-slate-400">{ui("Correct")}</div>
                      <div className="text-base font-bold text-emerald-400">
                        {attemptResult.correctCount}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="text-slate-400">{ui("Incorrect")}</div>
                      <div className="text-base font-bold text-rose-400">
                        {attemptResult.incorrectCount}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="text-slate-400">{ui("Unanswered")}</div>
                      <div className="text-base font-bold text-amber-400">
                        {attemptResult.unansweredCount}
                      </div>
                    </div>
                  </div>
                  {attemptResult.submittedAt && (
                    <div className="text-xs text-slate-400">
                      {ui("Submitted at")} {formatDateTime(attemptResult.submittedAt)}
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveAttempt(null);
                      setAttemptResult(null);
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300"
                  >
                    {ui("Close")}
                  </button>
                  {(!activeAttempt.quizId || resultQuiz?.availability === 'available') &&
                    <RetestButton policy={activeAttempt.quizId ? resultQuiz?.retry : resultBank?.retry} title={activeAttempt.title}
                      disabled={loading || generatingQuiz || !!backendError}
                      onStart={() => void handleGenerateQuiz({
                        quizId: activeAttempt.quizId,
                        bankId: activeAttempt.quizId ? undefined : activeAttempt.questionBankId,
                      })}
                      className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
                      label={ui("Generate Another Quiz")} />}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitGeneratedQuiz} className="space-y-4">
                {activeAttempt.questions.map((q) => (
                  <div
                    key={q.questionId}
                    className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5"
                  >
                    <div className="text-sm font-semibold text-white">
                      Q{q.order}. {q.questionText}
                    </div>
                    <div className="space-y-1.5">
                      {q.options.map((opt) => {
                        const checked = attemptAnswers[q.questionId] === opt.key;
                        return (
                          <label
                            key={opt.key}
                            className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                              checked
                                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-200 font-semibold'
                                : 'border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`q-${q.questionId}`}
                              checked={checked}
                              onChange={() =>
                                setAttemptAnswers((prev) => ({
                                  ...prev,
                                  [q.questionId]: opt.key,
                                }))
                              }
                            />
                            <span className="font-mono font-bold">{opt.key}.</span>
                            <span>{opt.text}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setActiveAttempt(null)}
                    className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300"
                  >
                    {ui("Cancel")}
                  </button>
                  <button
                    type="submit"
                    disabled={submittingQuiz || seconds === 0}
                    className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold"
                  >
                    {submittingQuiz ? ui('Grading...') : ui('Submit Quiz')}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* COMING SOON QUIZ ENGINE MODAL */}
      {quizComingSoonOpen && (
        <div className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-emerald-500/40 rounded-2xl w-full max-w-md p-6 space-y-4 text-slate-100">
            <div className="flex items-center gap-2.5 text-emerald-400">
              <HelpCircle className="w-6 h-6" />
              <h3 className="text-base font-bold text-white">
                Coming Soon in Quiz Engine Stage
              </h3>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Quiz execution, question randomization from the linked Question Bank, live
              answer persistence, and automated evaluation will be enabled in the next
              development stage.
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setQuizComingSoonOpen(false)}
                className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold"
              >
                {ui("Got It")}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Relocated Interactive QuizRunner Modal (preserves timer, scoring, rationale & retake) */}
      {activeInteractiveQuiz && (
        <QuizRunner
          quiz={activeInteractiveQuiz}
          onClose={() => setActiveInteractiveQuiz(null)}
        />
      )}
    </div>
  );
};
