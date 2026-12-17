import { ModuleTarget } from '../../components/lms/ModuleTarget';
import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Database,
  Edit3,
  Eye,
  FileText,
  HelpCircle,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';
import { adminDataService } from '../../services/adminDataService';
import type { AssessmentSubmission as CommunityAssessmentSubmission } from '../../types/admin';
import { RichTextEditor } from '../../components/lms/RichTextEditor';
import { FinalExamResultsPanel } from '../../components/lms/FinalExamResultsPanel';
import type {
  AdminQuizAttemptRecord,
  AssessmentAssignment,
  AssessmentQuiz,
  AssessmentStatus,
  AssignmentContentMethod,
  DemoAssignmentSubmission,
  DemoSubmissionStatus,
  QuestionBank,
  QuestionBankQuestion,
  QuestionType,
  SubmissionFormat,
} from '../../../../src/types/assessment';
import {
  type AssessmentDemoState,
  loadAssessmentDemoState,
  resetAssessmentDemoState,
  saveAssessmentDemoState,
} from '../../../../src/services/assessmentDemoStore';

type AdminAssessmentTab =
  | 'overview'
  | 'assignments'
  | 'quizzes'
  | 'banks'
  | 'submissions'
  | 'attempts'
  | 'final-exam';

interface DynamicProgramme {
  id: string;
  code: string;
  name: string;
  totalSemesters?: number;
}

const SUBMISSION_FORMAT_LABELS: Record<SubmissionFormat, string> = {
  text: 'Online Text Response',
  pdf: 'PDF Document (.pdf)',
  word: 'Word Document (.doc / .docx)',
  editable_document: 'Editable Worksheet',
  video: 'Video Upload (.mp4 / .mov)',
  audio: 'Audio Upload (.mp3 / .wav)',
};

const STATUS_STYLES: Record<AssessmentStatus, string> = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  scheduled: 'bg-amber-50 text-amber-700 border-amber-200',
  published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  closed: 'bg-rose-50 text-rose-700 border-rose-200',
  archived: 'bg-slate-200 text-slate-600 border-slate-300',
};

const DEMO_SUBMISSION_STATUS_STYLES: Record<DemoSubmissionStatus, string> = {
  submitted: 'bg-blue-50 text-blue-700 border-blue-200',
  late: 'bg-amber-50 text-amber-700 border-amber-200',
  under_review: 'bg-purple-50 text-purple-700 border-purple-200',
  evaluated: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

function toLocalDateTimeInput(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export const AssessmentManagerCMS: React.FC = () => {
  const useBackend = adminAuthService.isBackendConfigured();
  const [activeTab, setActiveTab] = useState<AdminAssessmentTab>('overview');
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
  const [programmes, setProgrammes] = useState<DynamicProgramme[]>([]);
  const [semesterOptions, setSemesterOptions] = useState<
    Array<{ id: string; programmeId: string; name: string }>
  >([]);
  const [subjectOptions, setSubjectOptions] = useState<
    Array<{ semesterId: string; subjectId: string; subjectCode: string; subjectName: string }>
  >([]);
  const [loadingProgrammes, setLoadingProgrammes] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [pendingAttachmentFile, setPendingAttachmentFile] = useState<File | null>(null);
  const [adminQuizAttempts, setAdminQuizAttempts] = useState<AdminQuizAttemptRecord[]>([]);

  // Question Bank Document Upload modal state
  const [isUploadBankModalOpen, setIsUploadBankModalOpen] = useState(false);
  const [uploadBankTitle, setUploadBankTitle] = useState('');
  const [uploadBankDesc, setUploadBankDesc] = useState('');
  const [uploadBankProgId, setUploadBankProgId] = useState('');
  const [uploadBankSemId, setUploadBankSemId] = useState('');
  const [uploadBankSubjectId, setUploadBankSubjectId] = useState('');
  const [uploadBankCategory, setUploadBankCategory] = useState('Core');
  const [uploadBankFile, setUploadBankFile] = useState<File | null>(null);
  const [uploadBankProgress, setUploadBankProgress] = useState(0);
  const [uploadBankError, setUploadBankError] = useState<string | null>(null);
  const [isUploadingBank, setIsUploadingBank] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'academic' | 'course'>('all');
  const [programmeFilter, setProgrammeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Assignment modal state
  const [editingAssignment, setEditingAssignment] =
    useState<Partial<AssessmentAssignment> | null>(null);
  const [isAssignmentModalOpen, setIsAssignmentModalOpen] = useState(false);

  // Quiz modal state
  const [editingQuiz, setEditingQuiz] = useState<Partial<AssessmentQuiz> | null>(null);
  const [isQuizModalOpen, setIsQuizModalOpen] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  // Question Bank state
  const [selectedBankId, setSelectedBankId] = useState<string | null>(
    demoState.questionBanks[0]?.id ?? null,
  );
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [editingBank, setEditingBank] = useState<Partial<QuestionBank> | null>(null);
  const [bankQuestionSearch, setBankQuestionSearch] = useState('');
  const [bankQuestionTypeFilter, setBankQuestionTypeFilter] = useState<string>('all');
  const [isQuestionModalOpen, setIsQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] =
    useState<Partial<QuestionBankQuestion> | null>(null);
  const [previewQuestionId, setPreviewQuestionId] = useState<string | null>(null);

  // Submission inspection modal
  const [inspectingSubmission, setInspectingSubmission] =
    useState<DemoAssignmentSubmission | null>(null);
  const [reviewStatusDraft, setReviewStatusDraft] =
    useState<DemoSubmissionStatus>('submitted');
  const [reviewMarksDraft, setReviewMarksDraft] = useState<string>('');
  const [reviewFeedbackDraft, setReviewFeedbackDraft] = useState<string>('');
  const [isSavingReview, setIsSavingReview] = useState(false);

  // Community learner submissions visibility (non-academic course learners)
  const [submissionAudience, setSubmissionAudience] = useState<'academic' | 'community'>(
    'academic',
  );
  const [communitySubmissions, setCommunitySubmissions] = useState<
    CommunityAssessmentSubmission[]
  >(() =>
    useBackend
      ? []
      : adminDataService.getSubmissions().filter((s) => s.role === 'user'),
  );
  const [inspectingCommunitySub, setInspectingCommunitySub] =
    useState<CommunityAssessmentSubmission | null>(null);
  const [communityScoreDraft, setCommunityScoreDraft] = useState<string>('');
  const [communityFeedbackDraft, setCommunityFeedbackDraft] = useState<string>('');

  // Persist demo state changes (only in demo mode; never mix with PostgreSQL)
  const updateDemoState = (updater: (prev: AssessmentDemoState) => AssessmentDemoState) => {
    setDemoState((prev) => {
      const next = updater(prev);
      if (!useBackend) {
        saveAssessmentDemoState(next);
      }
      return next;
    });
  };

  const refreshBackendAssessments = async () => {
    if (!useBackend) return;
    setBackendError(null);
    try {
      const [assignments, banks, quizzes, submissions, attempts] = await Promise.all([
        adminAuthService.request<AssessmentAssignment[]>('/api/v1/admin/assessments/assignments'),
        adminAuthService.request<QuestionBank[]>('/api/v1/admin/assessments/question-banks'),
        adminAuthService.request<AssessmentQuiz[]>('/api/v1/admin/assessments/quizzes'),
        adminAuthService.request<DemoAssignmentSubmission[]>(
          '/api/v1/admin/assessments/submissions',
        ),
        adminAuthService.request<AdminQuizAttemptRecord[]>('/api/v1/admin/assessments/attempts'),
      ]);
      setDemoState({
        assignments,
        questionBanks: banks,
        quizzes,
        submissions,
        quizAttempts: [],
      });
      setAdminQuizAttempts(attempts);
      setSelectedBankId((prev) => prev || banks[0]?.id || null);
    } catch (err) {
      setBackendError(
        err instanceof Error ? err.message : 'Failed to load assessments from PostgreSQL.',
      );
    }
  };

  // Derive options from the open form, including when reopening a saved quiz.
  const target = isQuizModalOpen ? editingQuiz : isAssignmentModalOpen ? editingAssignment : null;
  const programmeId = isUploadBankModalOpen ? uploadBankProgId : target?.programmeId;
  const semesterId = isUploadBankModalOpen ? uploadBankSemId : target?.semesterId;
  const backendSemesters = semesterOptions.filter(s => s.programmeId === programmeId);
  const backendSubjects = subjectOptions.filter(s => s.semesterId === semesterId)
    .map(s => ({ id: s.subjectId, code: s.subjectCode, name: s.subjectName }));

  useEffect(() => {
    if (!useBackend || !programmeId) return;
    let live = true;
    adminAuthService.request<typeof semesterOptions>('/api/v1/admin/academic/programmes/' + programmeId + '/semesters')
      .then(rows => { if (live) setSemesterOptions(rows); })
      .catch(() => { if (live) setBackendError('Could not load semesters. Reopen the form to retry.'); });
    return () => { live = false; };
  }, [useBackend, programmeId]);

  useEffect(() => {
    if (!useBackend || !semesterId) return;
    let live = true;
    adminAuthService.request<typeof subjectOptions>('/api/v1/admin/academic/semesters/' + semesterId + '/subjects')
      .then(rows => { if (live) setSubjectOptions(rows); })
      .catch(() => { if (live) setBackendError('Could not load subjects. Reopen the form to retry.'); });
    return () => { live = false; };
  }, [useBackend, semesterId]);

  // Load dynamic programmes & assessments from PostgreSQL when configured
  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      if (!useBackend) {
        const derived = new Map<string, DynamicProgramme>();
        demoState.assignments.forEach((a) => {
          if (a.programmeCode) {
            derived.set(a.programmeCode, {
              id: a.programmeCode,
              code: a.programmeCode,
              name: a.programmeName || a.programmeCode,
            });
          }
        });
        demoState.quizzes.forEach((q) => {
          if (q.programmeCode && !derived.has(q.programmeCode)) {
            derived.set(q.programmeCode, {
              id: q.programmeCode,
              code: q.programmeCode,
              name: q.programmeName || q.programmeCode,
            });
          }
        });
        if (!cancelled) setProgrammes(Array.from(derived.values()));
        return;
      }

      setLoadingProgrammes(true);
      setBackendError(null);
      try {
        const progs = await adminAuthService.request<DynamicProgramme[]>('/api/v1/admin/academic/programmes');
        if (!cancelled) {
          setProgrammes(
            progs.map((p) => ({
              id: p.id,
              code: p.code,
              name: p.name,
              totalSemesters: p.totalSemesters,
            })),
          );
        }
        await refreshBackendAssessments();
      } catch (err) {
        if (!cancelled) {
          setBackendError(
            err instanceof Error
              ? err.message
              : 'Failed to load academic programmes or assessments from backend.',
          );
        }
      } finally {
        if (!cancelled) setLoadingProgrammes(false);
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [useBackend]);

  const handleResetDemo = () => {
    if (
      !window.confirm(
        'Reset all demo assignments, quizzes, question banks, and submissions back to initial seed data?',
      )
    ) {
      return;
    }
    const fresh = resetAssessmentDemoState();
    setDemoState(fresh);
    setSelectedBankId(fresh.questionBanks[0]?.id ?? null);
  };

  // Filtered lists
  const filteredAssignments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return demoState.assignments.filter((a) => {
      if (scopeFilter !== 'all' && a.scope !== scopeFilter) return false;
      if (programmeFilter !== 'all' && a.programmeCode !== programmeFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        (a.subjectName || '').toLowerCase().includes(q) ||
        (a.subjectCode || '').toLowerCase().includes(q) ||
        (a.courseTitle || '').toLowerCase().includes(q)
      );
    });
  }, [demoState.assignments, searchQuery, scopeFilter, programmeFilter, statusFilter]);

  const filteredQuizzes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return demoState.quizzes.filter((quiz) => {
      if (scopeFilter !== 'all' && quiz.scope !== scopeFilter) return false;
      if (programmeFilter !== 'all' && quiz.programmeCode !== programmeFilter) return false;
      if (statusFilter !== 'all' && quiz.status !== statusFilter) return false;
      if (!q) return true;
      return (
        quiz.title.toLowerCase().includes(q) ||
        quiz.questionBankTitle.toLowerCase().includes(q) ||
        (quiz.subjectName || '').toLowerCase().includes(q) ||
        (quiz.courseTitle || '').toLowerCase().includes(q)
      );
    });
  }, [demoState.quizzes, searchQuery, scopeFilter, programmeFilter, statusFilter]);

  const selectedBank = useMemo(
    () => demoState.questionBanks.find((b) => b.id === selectedBankId) ?? null,
    [demoState.questionBanks, selectedBankId],
  );

  const filteredBankQuestions = useMemo(() => {
    if (!selectedBank) return [];
    const q = bankQuestionSearch.trim().toLowerCase();
    return selectedBank.questions.filter((item) => {
      if (bankQuestionTypeFilter !== 'all' && item.type !== bankQuestionTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.questionText.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [selectedBank, bankQuestionSearch, bankQuestionTypeFilter]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return demoState.submissions.filter((sub) => {
      if (sub.scope !== 'course' && programmeFilter !== 'all' && sub.programmeCode !== programmeFilter) return false;
      if (statusFilter !== 'all' && sub.status !== statusFilter) return false;
      if (!q) return true;
      return (
        sub.studentName.toLowerCase().includes(q) ||
        sub.studentId.toLowerCase().includes(q) ||
        sub.assignmentTitle.toLowerCase().includes(q) ||
        sub.referenceCode.toLowerCase().includes(q)
      );
    });
  }, [demoState.submissions, searchQuery, programmeFilter, statusFilter]);

  const academicRows = filteredSubmissions.filter(s => s.scope !== 'course');
  const courseRows = filteredSubmissions.filter(s => s.scope === 'course');
  const visibleRows = submissionAudience === 'academic' ? academicRows : courseRows;
  const filteredCommunitySubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return communitySubmissions.filter((sub) => {
      if (
        statusFilter !== 'all' &&
        ((statusFilter === 'evaluated' && sub.status !== 'graded') ||
          (statusFilter !== 'evaluated' && sub.status === 'graded'))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        sub.studentName.toLowerCase().includes(q) ||
        sub.studentEmail.toLowerCase().includes(q) ||
        sub.title.toLowerCase().includes(q) ||
        sub.courseOrSubject.toLowerCase().includes(q)
      );
    });
  }, [communitySubmissions, searchQuery, statusFilter]);

  // Open Assignment Create/Edit Modal
  const openCreateAssignment = () => {
    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const defaultProg = programmes[0];
    setBackendError(null);
    setPendingAttachmentFile(null);
    setEditingAssignment({
      title: '',
      description: '',
      instructions: '',
      contentMethod: 'text',
      richTextContent: '<h3>Assignment Prompt</h3><p>Describe the assessment task here.</p>',
      scope: 'academic',
      programmeId: defaultProg?.id || '',
      programmeCode: defaultProg?.code || '',
      programmeName: defaultProg?.name || '',
      semesterId: '',
      semesterNumber: 1,
      subjectId: '',
      subjectCode: '',
      subjectName: '',
      courseTitle: '',
      maxMarks: 100,
      allowedSubmissionTypes: ['pdf', 'word', 'text'],
      publicationAt: now.toISOString(),
      deadlineAt: nextWeek.toISOString(),
      status: 'draft',
    });
    setIsAssignmentModalOpen(true);
  };

  const openEditAssignment = (asg: AssessmentAssignment) => {
    setBackendError(null);
    setPendingAttachmentFile(null);
    setEditingAssignment({ ...asg });
    setIsAssignmentModalOpen(true);
  };

  const handleAssignmentFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingAssignment) return;
    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.pdf') && !ext.endsWith('.doc') && !ext.endsWith('.docx')) {
      setBackendError('Only .pdf, .doc, and .docx files are supported for assignment attachments.');
      return;
    }
    setPendingAttachmentFile(file);
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const formattedSize =
      sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;
    setEditingAssignment({
      ...editingAssignment,
      attachment: {
        name: file.name,
        fileType: file.name.split('.').pop()?.toUpperCase() || 'DOC',
        fileSize: formattedSize,
        previewSummary: `Attached file (${file.name}, ${formattedSize}) ready for student download.`,
      },
    });
  };

  const toggleAllowedSubmissionType = (fmt: SubmissionFormat) => {
    if (!editingAssignment) return;
    const current = editingAssignment.allowedSubmissionTypes || [];
    const exists = current.includes(fmt);
    const next = exists ? current.filter((x) => x !== fmt) : [...current, fmt];
    setEditingAssignment({ ...editingAssignment, allowedSubmissionTypes: next });
  };

  const saveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAssignment?.title?.trim()) return;
    if (useBackend) {
      setBackendError(null);
      try {
        const body = {
          title: editingAssignment.title.trim(),
          description: editingAssignment.description?.trim() || undefined,
          instructions: editingAssignment.instructions?.trim() || undefined,
          contentMethod: editingAssignment.contentMethod || 'text',
          richTextContent: editingAssignment.richTextContent || undefined,
          scope: editingAssignment.scope || 'academic',
          ...(editingAssignment.scope === 'course' && {
            courseId: editingAssignment.courseId, moduleId: editingAssignment.moduleId,
            isRequired: !!editingAssignment.isRequired,
          }),
          programmeId:
            editingAssignment.scope === 'academic'
              ? editingAssignment.programmeId || null
              : undefined,
          semesterId:
            editingAssignment.scope === 'academic'
              ? editingAssignment.semesterId || null
              : undefined,
          subjectId:
            editingAssignment.scope === 'academic'
              ? editingAssignment.subjectId || null
              : undefined,
          maxMarks: Number(editingAssignment.maxMarks || 100),
          allowedSubmissionTypes: editingAssignment.allowedSubmissionTypes?.length
            ? editingAssignment.allowedSubmissionTypes
            : ['pdf'],
          publicationAt: editingAssignment.publicationAt || null,
          deadlineAt: editingAssignment.deadlineAt || null,
          status: editingAssignment.status || 'draft',
        };
        const saved = editingAssignment.id
          ? await adminAuthService.request<AssessmentAssignment>(
              `/api/v1/admin/assessments/assignments/${editingAssignment.id}`,
              { method: 'PATCH', body: JSON.stringify(body) },
            )
          : await adminAuthService.request<AssessmentAssignment>(
              '/api/v1/admin/assessments/assignments',
              { method: 'POST', body: JSON.stringify(body) },
            );
        if (editingAssignment.contentMethod === 'file' && pendingAttachmentFile) {
          const fd = new FormData();
          fd.append('file', pendingAttachmentFile);
          await adminAuthService.uploadFormData(
            `/api/v1/admin/assessments/assignments/${saved.id}/attachment`,
            fd,
          );
        }
        await refreshBackendAssessments();
        setIsAssignmentModalOpen(false);
        setEditingAssignment(null);
        setPendingAttachmentFile(null);
      } catch (err) {
        setBackendError(
          err instanceof Error ? err.message : 'Failed to save assignment to PostgreSQL.',
        );
      }
      return;
    }
    const nowIso = new Date().toISOString();
    const prog = programmes.find((p) => p.code === editingAssignment.programmeCode);

    if (editingAssignment.id) {
      updateDemoState((prev) => ({
        ...prev,
        assignments: prev.assignments.map((a) =>
          a.id === editingAssignment.id
            ? {
                ...a,
                ...editingAssignment,
                programmeName: prog?.name || editingAssignment.programmeName,
                updatedAt: nowIso,
              }
            : a,
        ),
      }));
    } else {
      const newAsg: AssessmentAssignment = {
        id: `asg-${Date.now()}`,
        title: editingAssignment.title.trim(),
        description: editingAssignment.description?.trim() || '',
        instructions: editingAssignment.instructions?.trim() || '',
        contentMethod: (editingAssignment.contentMethod || 'text') as AssignmentContentMethod,
        richTextContent: editingAssignment.richTextContent || '',
        attachment:
          editingAssignment.contentMethod === 'file' ? editingAssignment.attachment : undefined,
        scope: editingAssignment.scope || 'academic',
        programmeCode:
          editingAssignment.scope === 'academic' ? editingAssignment.programmeCode : undefined,
        programmeName:
          editingAssignment.scope === 'academic'
            ? prog?.name || editingAssignment.programmeName
            : undefined,
        semesterNumber:
          editingAssignment.scope === 'academic'
            ? Number(editingAssignment.semesterNumber || 1)
            : undefined,
        subjectCode:
          editingAssignment.scope === 'academic' ? editingAssignment.subjectCode : undefined,
        subjectName:
          editingAssignment.scope === 'academic' ? editingAssignment.subjectName : undefined,
        courseTitle:
          editingAssignment.scope === 'course' ? editingAssignment.courseTitle : undefined,
        maxMarks: Number(editingAssignment.maxMarks || 100),
        allowedSubmissionTypes: editingAssignment.allowedSubmissionTypes?.length
          ? editingAssignment.allowedSubmissionTypes
          : ['pdf'],
        publicationAt: editingAssignment.publicationAt || nowIso,
        deadlineAt: editingAssignment.deadlineAt || nowIso,
        status: (editingAssignment.status || 'draft') as AssessmentStatus,
        submissionsCount: 0,
        isDemo: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      updateDemoState((prev) => ({
        ...prev,
        assignments: [newAsg, ...prev.assignments],
      }));
    }
    setIsAssignmentModalOpen(false);
    setEditingAssignment(null);
  };

  const updateAssignmentStatus = async (id: string, status: AssessmentStatus) => {
    if (useBackend) {
      setBackendError(null);
      try {
        await adminAuthService.request(`/api/v1/admin/assessments/assignments/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        await refreshBackendAssessments();
      } catch (err) {
        setBackendError(err instanceof Error ? err.message : 'Failed to update assignment status.');
      }
      return;
    }
    updateDemoState((prev) => ({
      ...prev,
      assignments: prev.assignments.map((a) =>
        a.id === id ? { ...a, status, updatedAt: new Date().toISOString() } : a,
      ),
    }));
  };

  const deleteAssignment = async (id: string) => {
    if (!window.confirm('Delete this assignment?')) return;
    if (useBackend) {
      setBackendError(null);
      try {
        await adminAuthService.request(`/api/v1/admin/assessments/assignments/${id}`, {
          method: 'DELETE',
        });
        await refreshBackendAssessments();
      } catch (err) {
        setBackendError(err instanceof Error ? err.message : 'Failed to delete assignment.');
      }
      return;
    }
    updateDemoState((prev) => ({
      ...prev,
      assignments: prev.assignments.filter((a) => a.id !== id),
    }));
  };

  // Quiz Create/Edit
  const openCreateQuiz = () => {
    const now = new Date();
    const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const firstBank = demoState.questionBanks[0];
    const defaultProg = programmes[0];
    setQuizError(null);
    setEditingQuiz({
      title: '',
      instructions: '',
      scope: 'academic',
      programmeId: defaultProg?.id || '',
      programmeCode: defaultProg?.code || '',
      programmeName: defaultProg?.name || '',
      semesterNumber: 1,
      subjectCode: '',
      subjectName: '',
      courseTitle: '',
      questionBankId: firstBank?.id || '',
      questionsToPresent: Math.min(20, firstBank?.questions.length || 1),
      maxMarks: 40,
      passingPercentage: 60,
      timeLimitMinutes: 15,
      publicationAt: now.toISOString(),
      closingAt: nextWeek.toISOString(),
      status: 'draft',
    });
    setIsQuizModalOpen(true);
  };

  const openEditQuiz = (quiz: AssessmentQuiz) => {
    setQuizError(null);
    setEditingQuiz({
      ...quiz,
      passingPercentage: quiz.passingPercentage ?? 60,
      timeLimitMinutes: quiz.timeLimitMinutes ?? 15,
    });
    setIsQuizModalOpen(true);
  };

  const saveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuiz?.title?.trim()) return;
    const bank = demoState.questionBanks.find((b) => b.id === editingQuiz.questionBankId);
    if (!bank) {
      setQuizError('Please select a valid question bank.');
      return;
    }
    if (useBackend && editingQuiz.scope === 'academic' &&
        ((bank.programmeId && bank.programmeId !== editingQuiz.programmeId) ||
         (bank.semesterId && bank.semesterId !== editingQuiz.semesterId) ||
         (bank.subjectId && bank.subjectId !== editingQuiz.subjectId))) {
      setQuizError('Choose a general bank or one assigned to this programme, semester and subject.');
      return;
    }
    const count = Number(editingQuiz.questionsToPresent || 0);
    if (count < 1 || count > bank.questions.length) {
      setQuizError(
        `Questions to present (${count}) must be between 1 and ${bank.questions.length} (total questions in "${bank.title}").`,
      );
      return;
    }
    const passingPct = Number(editingQuiz.passingPercentage ?? 60);
    if (Number.isNaN(passingPct) || passingPct < 0 || passingPct > 100) {
      setQuizError('Passing percentage must be between 0 and 100.');
      return;
    }
    const timeLimit = Number(editingQuiz.timeLimitMinutes ?? 15);
    if (Number.isNaN(timeLimit) || timeLimit < 1) {
      setQuizError('Time limit must be at least 1 minute.');
      return;
    }

    if (useBackend) {
      setQuizError(null);
      try {
        const body = {
          title: editingQuiz.title.trim(),
          instructions: editingQuiz.instructions?.trim() || undefined,
          scope: editingQuiz.scope || 'academic',
          maxAttempts: editingQuiz.maxAttempts ?? null,
          ...(editingQuiz.scope === 'course' && {
            courseId: editingQuiz.courseId, moduleId: editingQuiz.moduleId, isRequired: !!editingQuiz.isRequired,
            threeQuestionMode: !!editingQuiz.threeQuestionMode,
          }),
          programmeId:
            editingQuiz.scope === 'academic'
              ? editingQuiz.programmeId || null
              : undefined,
          semesterId:
            editingQuiz.scope === 'academic'
              ? editingQuiz.semesterId || null
              : undefined,
          subjectId:
            editingQuiz.scope === 'academic'
              ? editingQuiz.subjectId || null
              : undefined,
          questionBankId: bank.id,
          questionsToPresent: count,
          maxMarks: Number(editingQuiz.maxMarks || 20),
          passingPercentage: passingPct,
          timeLimitMinutes: timeLimit,
          publicationAt: editingQuiz.publicationAt || null,
          closingAt: editingQuiz.closingAt || null,
          status: editingQuiz.status || 'draft',
        };
        if (editingQuiz.id) {
          await adminAuthService.request(`/api/v1/admin/assessments/quizzes/${editingQuiz.id}`, {
            method: 'PATCH',
            body: JSON.stringify(body),
          });
        } else {
          await adminAuthService.request('/api/v1/admin/assessments/quizzes', {
            method: 'POST',
            body: JSON.stringify(body),
          });
        }
        await refreshBackendAssessments();
        setIsQuizModalOpen(false);
        setEditingQuiz(null);
      } catch (err) {
        setQuizError(err instanceof Error ? err.message : 'Failed to save quiz.');
      }
      return;
    }

    const nowIso = new Date().toISOString();
    const prog = programmes.find((p) => p.code === editingQuiz.programmeCode);

    if (editingQuiz.id) {
      updateDemoState((prev) => ({
        ...prev,
        quizzes: prev.quizzes.map((q) =>
          q.id === editingQuiz.id
            ? {
                ...q,
                ...editingQuiz,
                questionBankTitle: bank.title,
                totalBankQuestions: bank.questions.length,
                programmeName: prog?.name || editingQuiz.programmeName,
              }
            : q,
        ),
      }));
    } else {
      const newQuiz: AssessmentQuiz = {
        id: `quiz-${Date.now()}`,
        title: editingQuiz.title.trim(),
        instructions: editingQuiz.instructions?.trim() || '',
        scope: editingQuiz.scope || 'academic',
        programmeCode:
          editingQuiz.scope === 'academic' ? editingQuiz.programmeCode : undefined,
        programmeName:
          editingQuiz.scope === 'academic'
            ? prog?.name || editingQuiz.programmeName
            : undefined,
        semesterNumber:
          editingQuiz.scope === 'academic'
            ? Number(editingQuiz.semesterNumber || 1)
            : undefined,
        subjectCode: editingQuiz.scope === 'academic' ? editingQuiz.subjectCode : undefined,
        subjectName: editingQuiz.scope === 'academic' ? editingQuiz.subjectName : undefined,
        courseTitle: editingQuiz.scope === 'course' ? editingQuiz.courseTitle : undefined,
        questionBankId: bank.id,
        questionBankTitle: bank.title,
        totalBankQuestions: bank.questions.length,
        questionsToPresent: count,
        maxMarks: Number(editingQuiz.maxMarks || 20),
        passingPercentage: passingPct,
        timeLimitMinutes: timeLimit,
        publicationAt: editingQuiz.publicationAt || nowIso,
        closingAt: editingQuiz.closingAt || nowIso,
        status: (editingQuiz.status || 'draft') as AssessmentStatus,
        attemptsCount: 0,
        isDemo: true,
        createdAt: nowIso,
      };
      updateDemoState((prev) => ({
        ...prev,
        quizzes: [newQuiz, ...prev.quizzes],
      }));
    }
    setIsQuizModalOpen(false);
    setEditingQuiz(null);
  };

  const updateQuizStatus = async (id: string, status: AssessmentStatus) => {
    if (useBackend) {
      setBackendError(null);
      try {
        await adminAuthService.request(`/api/v1/admin/assessments/quizzes/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        await refreshBackendAssessments();
      } catch (err) {
        setBackendError(err instanceof Error ? err.message : 'Failed to update quiz status.');
      }
      return;
    }
    updateDemoState((prev) => ({
      ...prev,
      quizzes: prev.quizzes.map((q) => (q.id === id ? { ...q, status } : q)),
    }));
  };

  const deleteQuiz = async (id: string) => {
    if (!window.confirm('Delete this quiz?')) return;
    if (useBackend) {
      setBackendError(null);
      try {
        await adminAuthService.request(`/api/v1/admin/assessments/quizzes/${id}`, {
          method: 'DELETE',
        });
        await refreshBackendAssessments();
      } catch (err) {
        setBackendError(err instanceof Error ? err.message : 'Failed to delete quiz.');
      }
      return;
    }
    updateDemoState((prev) => ({
      ...prev,
      quizzes: prev.quizzes.filter((q) => q.id !== id),
    }));
  };

  // Question Bank CRUD
  const openUploadBankModal = () => {
    const defaultProg = programmes[0];
    setUploadBankTitle('');
    setUploadBankDesc('');
    setUploadBankProgId(defaultProg?.id || '');
    setUploadBankSemId('');
    setUploadBankSubjectId('');
    setUploadBankCategory('Core');
    setUploadBankFile(null);
    setUploadBankProgress(0);
    setUploadBankError(null);
    setIsUploadBankModalOpen(true);
  };

  const handleUploadQuestionBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useBackend || !uploadBankTitle.trim() || !uploadBankFile) return;
    const lower = uploadBankFile.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.txt')) {
      setUploadBankError('Unsupported file format. Allowed formats: .pdf, .txt');
      return;
    }
    setIsUploadingBank(true);
    setUploadBankError(null);
    setUploadBankProgress(0);
    try {
      const fd = new FormData();
      fd.append('file', uploadBankFile);
      fd.append('title', uploadBankTitle.trim());
      if (uploadBankDesc.trim()) fd.append('description', uploadBankDesc.trim());
      if (uploadBankProgId) fd.append('programmeId', uploadBankProgId);
      if (uploadBankSemId) fd.append('semesterId', uploadBankSemId);
      if (uploadBankSubjectId) fd.append('subjectId', uploadBankSubjectId);
      fd.append('category', uploadBankCategory.trim() || 'Core');

      const created = await adminAuthService.uploadFormData<QuestionBank>(
        '/api/v1/admin/assessments/question-banks/upload',
        fd,
        (pct) => setUploadBankProgress(pct),
      );
      await refreshBackendAssessments();
      setSelectedBankId(created.id);
      setIsUploadBankModalOpen(false);
    } catch (err) {
      setUploadBankError(
        err instanceof Error ? err.message : 'Failed to extract question bank document.',
      );
    } finally {
      setIsUploadingBank(false);
    }
  };

  const handleApproveBank = async (bankId: string) => {
    if (!useBackend) return;
    setBackendError(null);
    try {
      await adminAuthService.request(`/api/v1/admin/assessments/question-banks/${bankId}/approve`, {
        method: 'POST',
      });
      await refreshBackendAssessments();
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : 'Failed to approve question bank.');
    }
  };

  const handleToggleBankPublish = async (bank: QuestionBank) => {
    if (!useBackend) return;
    setBackendError(null);
    try {
      await adminAuthService.request(`/api/v1/admin/assessments/question-banks/${bank.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: !bank.isPublished }),
      });
      await refreshBackendAssessments();
    } catch (err) {
      setBackendError(err instanceof Error ? err.message : 'Failed to update publish status.');
    }
  };

  const openCreateBank = () => {
    setEditingBank({
      title: '',
      description: '',
      subjectOrCourse: '',
      category: '',
    });
    setIsBankModalOpen(true);
  };

  const saveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBank?.title?.trim()) return;
    if (useBackend) {
      setBackendError(null);
      try {
        const body = {
          title: editingBank.title.trim(),
          description: editingBank.description?.trim() || undefined,
          subjectOrCourse: editingBank.subjectOrCourse?.trim() || 'General',
          category: editingBank.category?.trim() || 'Core',
        };
        const saved = editingBank.id
          ? await adminAuthService.request<QuestionBank>(
              `/api/v1/admin/assessments/question-banks/${editingBank.id}`,
              { method: 'PATCH', body: JSON.stringify(body) },
            )
          : await adminAuthService.request<QuestionBank>(
              '/api/v1/admin/assessments/question-banks',
              { method: 'POST', body: JSON.stringify(body) },
            );
        await refreshBackendAssessments();
        setSelectedBankId(saved.id);
        setIsBankModalOpen(false);
        setEditingBank(null);
      } catch (err) {
        setBackendError(err instanceof Error ? err.message : 'Failed to save question bank.');
      }
      return;
    }
    const nowIso = new Date().toISOString();
    if (editingBank.id) {
      updateDemoState((prev) => ({
        ...prev,
        questionBanks: prev.questionBanks.map((b) =>
          b.id === editingBank.id ? { ...b, ...editingBank, updatedAt: nowIso } : b,
        ),
      }));
    } else {
      const newBank: QuestionBank = {
        id: `qb-${Date.now()}`,
        title: editingBank.title.trim(),
        description: editingBank.description?.trim() || '',
        subjectOrCourse: editingBank.subjectOrCourse?.trim() || 'General',
        category: editingBank.category?.trim() || 'Core',
        questions: [],
        isDemo: true,
        updatedAt: nowIso,
      };
      updateDemoState((prev) => ({
        ...prev,
        questionBanks: [newBank, ...prev.questionBanks],
      }));
      setSelectedBankId(newBank.id);
    }
    setIsBankModalOpen(false);
    setEditingBank(null);
  };

  const openAddQuestion = () => {
    setEditingQuestion({
      type: 'mcq',
      category: selectedBank?.category || 'Core',
      questionText: '',
      options: ['', '', '', ''],
      correctOptionIndex: 0,
      correctBoolean: true,
      expectedAnswer: '',
      marks: 2,
    });
    setIsQuestionModalOpen(true);
  };

  const saveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBank || !editingQuestion?.questionText?.trim()) return;
    const qType = (editingQuestion.type || 'mcq') as QuestionType;
    if (useBackend) {
      setBackendError(null);
      try {
        const body = {
          questionType: qType,
          category: editingQuestion.category?.trim() || 'Core',
          questionText: editingQuestion.questionText.trim(),
          marks: Number(editingQuestion.marks || 1),
          options:
            qType === 'mcq'
              ? (editingQuestion.options || ['', '', '', '']).map((o) => o.trim())
              : undefined,
          correctOptionIndex:
            qType === 'mcq' ? Number(editingQuestion.correctOptionIndex ?? 0) : undefined,
          correctBoolean:
            qType === 'true_false' ? Boolean(editingQuestion.correctBoolean) : undefined,
          expectedAnswer:
            qType === 'short_answer'
              ? editingQuestion.expectedAnswer?.trim() || ''
              : undefined,
        };
        if (editingQuestion.id) {
          await adminAuthService.request(
            `/api/v1/admin/assessments/questions/${editingQuestion.id}`,
            { method: 'PATCH', body: JSON.stringify(body) },
          );
        } else {
          await adminAuthService.request(
            `/api/v1/admin/assessments/question-banks/${selectedBank.id}/questions`,
            { method: 'POST', body: JSON.stringify(body) },
          );
        }
        await refreshBackendAssessments();
        setIsQuestionModalOpen(false);
        setEditingQuestion(null);
      } catch (err) {
        setBackendError(err instanceof Error ? err.message : 'Failed to save question.');
      }
      return;
    }
    const nowIso = new Date().toISOString();

    const prepared: QuestionBankQuestion = {
      id: editingQuestion.id || `q-${Date.now()}`,
      number: editingQuestion.number || selectedBank.questions.length + 1,
      type: qType,
      category: editingQuestion.category?.trim() || 'Core',
      questionText: editingQuestion.questionText.trim(),
      marks: Number(editingQuestion.marks || 1),
      options:
        qType === 'mcq'
          ? (editingQuestion.options || ['', '', '', '']).map((o) => o.trim())
          : undefined,
      correctOptionIndex:
        qType === 'mcq' ? Number(editingQuestion.correctOptionIndex ?? 0) : undefined,
      correctBoolean:
        qType === 'true_false' ? Boolean(editingQuestion.correctBoolean) : undefined,
      expectedAnswer:
        qType === 'short_answer' ? editingQuestion.expectedAnswer?.trim() || '' : undefined,
    };

    updateDemoState((prev) => ({
      ...prev,
      questionBanks: prev.questionBanks.map((b) => {
        if (b.id !== selectedBank.id) return b;
        const exists = b.questions.some((q) => q.id === prepared.id);
        const questions = exists
          ? b.questions.map((q) => (q.id === prepared.id ? prepared : q))
          : [...b.questions, prepared];
        return { ...b, questions, updatedAt: nowIso };
      }),
    }));
    setIsQuestionModalOpen(false);
    setEditingQuestion(null);
  };

  const deleteQuestion = async (questionId: string) => {
    if (!selectedBank) return;
    if (!window.confirm('Remove this question from the bank?')) return;
    if (useBackend) {
      setBackendError(null);
      try {
        await adminAuthService.request(`/api/v1/admin/assessments/questions/${questionId}`, {
          method: 'DELETE',
        });
        await refreshBackendAssessments();
      } catch (err) {
        setBackendError(err instanceof Error ? err.message : 'Failed to delete question.');
      }
      return;
    }
    updateDemoState((prev) => ({
      ...prev,
      questionBanks: prev.questionBanks.map((b) =>
        b.id === selectedBank.id
          ? {
              ...b,
              questions: b.questions
                .filter((q) => q.id !== questionId)
                .map((q, idx) => ({ ...q, number: idx + 1 })),
              updatedAt: new Date().toISOString(),
            }
          : b,
      ),
    }));
  };

  const openInspectSubmission = (sub: DemoAssignmentSubmission) => {
    setBackendError(null);
    setInspectingSubmission(sub);
    setReviewStatusDraft(sub.status);
    setReviewMarksDraft(sub.marks !== undefined && sub.marks !== null ? String(sub.marks) : '');
    setReviewFeedbackDraft(sub.feedback || '');
  };

  const openInspectCommunitySubmission = (sub: CommunityAssessmentSubmission) => {
    setInspectingCommunitySub(sub);
    setCommunityScoreDraft(sub.score !== undefined ? String(sub.score) : '');
    setCommunityFeedbackDraft(sub.instructorFeedback || '');
  };

  const saveCommunitySubmissionEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectingCommunitySub) return;
    const score = Number(communityScoreDraft);
    if (Number.isNaN(score) || score < 0 || score > inspectingCommunitySub.maxScore) {
      return;
    }
    const updated = adminDataService.gradeSubmission(
      inspectingCommunitySub.id,
      score,
      communityFeedbackDraft.trim(),
    );
    if (updated) {
      setCommunitySubmissions(adminDataService.getSubmissions().filter((s) => s.role === 'user'));
      setInspectingCommunitySub(updated);
    }
  };

  const updateDemoSubmissionReview = async (
    subId: string,
    status: DemoSubmissionStatus,
    marks?: number,
    feedback?: string,
  ) => {
    if (useBackend) {
      setBackendError(null);
      setIsSavingReview(true);
      try {
        const updated = await adminAuthService.request<DemoAssignmentSubmission>(
          `/api/v1/admin/assessments/submissions/${subId}/review`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              status,
              marks: marks ?? null,
              feedback: feedback !== undefined ? feedback : null,
            }),
          },
        );
        setDemoState((prev) => ({
          ...prev,
          submissions: prev.submissions.map((s) => (s.id === subId ? updated : s)),
        }));
        setInspectingSubmission(updated);
      } catch (err) {
        setBackendError(err instanceof Error ? err.message : 'Failed to save submission review.');
      } finally {
        setIsSavingReview(false);
      }
      return;
    }
    updateDemoState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) =>
        s.id === subId ? { ...s, status, marks, feedback } : s,
      ),
    }));
    setInspectingSubmission((prev) =>
      prev && prev.id === subId ? { ...prev, status, marks, feedback } : prev,
    );
  };

  // Summary counts
  const publishedAssignmentsCount = demoState.assignments.filter(
    (a) => a.status === 'published',
  ).length;
  const activeQuizzesCount = demoState.quizzes.filter(
    (q) => q.status === 'published' || q.status === 'scheduled',
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-slate-900">
              Assignment &amp; Quiz Management System
            </h1>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                useBackend
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  : 'bg-amber-100 text-amber-800 border-amber-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {useBackend ? 'POSTGRESQL LIVE' : 'DEMO WORKSPACE'}
            </span>
          </div>
          <p className="text-sm text-slate-600 mt-1">
            Manage written assignments, question banks, scheduled quizzes, and inspect
            student submissions across Academic Programmes &amp; Courses.
          </p>
          {backendError && (
            <div className="mt-2 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {backendError}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreateAssignment}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Assignment
          </button>
          <button
            type="button"
            onClick={openCreateQuiz}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Quiz
          </button>
          {!useBackend && (
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
              title="Reset local demo data"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Demo
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-sm">
        {(
          [
            { id: 'overview', label: 'Overview', icon: Layers },
            {
              id: 'assignments',
              label: `Assignments (${demoState.assignments.length})`,
              icon: FileText,
            },
            {
              id: 'quizzes',
              label: `Quizzes (${demoState.quizzes.length})`,
              icon: HelpCircle,
            },
            {
              id: 'banks',
              label: `Question Banks (${demoState.questionBanks.length})`,
              icon: Database,
            },
            {
              id: 'submissions',
              label: `Submissions (${demoState.submissions.length})`,
              icon: ClipboardList,
            },
            {
              id: 'attempts',
              label: `Quiz Attempts (${useBackend ? adminQuizAttempts.length : demoState.quizAttempts.length})`,
              icon: CheckCircle2,
            },
            {
              id: 'final-exam',
              label: 'Final Examination',
              icon: FileText,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                active
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {[
              {
                label: 'Total Assignments',
                value: demoState.assignments.length,
                sub: `${publishedAssignmentsCount} published`,
                color: 'text-indigo-600',
              },
              {
                label: 'Active Quizzes',
                value: activeQuizzesCount,
                sub: `${demoState.quizzes.length} total configured`,
                color: 'text-emerald-600',
              },
              {
                label: 'Question Banks',
                value: demoState.questionBanks.length,
                sub: `${demoState.questionBanks.reduce(
                  (acc, b) => acc + b.questions.length,
                  0,
                )} total questions`,
                color: 'text-purple-600',
              },
              {
                label: useBackend ? 'Submissions' : 'Demo Submissions',
                value: demoState.submissions.length,
                sub: useBackend ? 'Academic and course activities' : 'Simulated records',
                color: 'text-amber-600',
              },
              {
                label: useBackend ? 'Quiz Attempts' : 'Demo Quiz Attempts',
                value: useBackend ? adminQuizAttempts.length : demoState.quizAttempts.length,
                sub: useBackend ? 'All learner attempts' : 'Simulated attempts',
                color: 'text-blue-600',
              },
              {
                label: 'Dynamic Programmes',
                value: loadingProgrammes ? '…' : programmes.length,
                sub: adminAuthService.isBackendConfigured()
                  ? 'Loaded from PostgreSQL'
                  : 'Derived from demo scope',
                color: 'text-slate-700',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm"
              >
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </div>
                <div className={`text-2xl font-bold mt-1 ${card.color}`}>{card.value}</div>
                <div className="text-xs text-slate-500 mt-1">{card.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900">
                  {useBackend ? 'Recent Submissions' : 'Recent Demo Submissions'}
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('submissions')}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  View All
                </button>
              </div>
              <div className="space-y-3">
                {demoState.submissions.slice(0, 4).map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {sub.studentName}{' '}
                        <span className="text-xs font-mono text-slate-500">
                          ({sub.studentId})
                        </span>
                      </div>
                      <div className="text-xs text-slate-600">{sub.assignmentTitle}</div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                        DEMO_SUBMISSION_STATUS_STYLES[sub.status]
                      }`}
                    >
                      {sub.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900">
                  Question Bank Readiness
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('banks')}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  Manage Banks
                </button>
              </div>
              <div className="space-y-3">
                {demoState.questionBanks.map((bank) => (
                  <div
                    key={bank.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{bank.title}</div>
                      <div className="text-xs text-slate-600">
                        {bank.subjectOrCourse} · {bank.category}
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                      {bank.questions.length} Questions
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SHARED FILTER BAR for Assignments / Quizzes / Submissions */}
      {(activeTab === 'assignments' ||
        activeTab === 'quizzes' ||
        activeTab === 'submissions') && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, subject, student, or reference code..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          {activeTab !== 'submissions' && (
            <select
              value={scopeFilter}
              onChange={(e) =>
                setScopeFilter(e.target.value as 'all' | 'academic' | 'course')
              }
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="all">All Scopes</option>
              <option value="academic">Academic Programmes</option>
              <option value="course">Standalone Courses</option>
            </select>
          )}

          <select
            value={programmeFilter}
            onChange={(e) => setProgrammeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="all">All Programmes</option>
            {programmes.map((p) => (
              <option key={p.code} value={p.code}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            <option value="all">All Statuses</option>
            {activeTab === 'submissions' ? (
              <>
                <option value="submitted">Submitted</option>
                <option value="late">Late</option>
                <option value="under_review">Under Review</option>
                <option value="evaluated">Evaluated</option>
              </>
            ) : (
              <>
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
                <option value="published">Published</option>
                <option value="closed">Closed</option>
                <option value="archived">Archived</option>
              </>
            )}
          </select>
        </div>
      )}

      {/* ASSIGNMENTS TAB */}
      {activeTab === 'assignments' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Assignments ({filteredAssignments.length})
            </h2>
            <button
              type="button"
              onClick={openCreateAssignment}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Assignment
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Assignment</th>
                  <th className="py-3 px-4">Programme / Course</th>
                  <th className="py-3 px-4">Method &amp; Formats</th>
                  <th className="py-3 px-4">Schedule</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredAssignments.map((asg) => (
                  <tr key={asg.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{asg.title}</div>
                      <div className="text-xs text-slate-500 line-clamp-1">
                        {asg.description}
                      </div>
                      <div className="text-xs text-indigo-600 font-medium mt-0.5">
                        Max Marks: {asg.maxMarks} · {asg.submissionsCount} submissions
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      {asg.scope === 'academic' ? (
                        <div>
                          <span className="inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-semibold">
                            {asg.programmeCode} · Sem {asg.semesterNumber}
                          </span>
                          <div className="text-xs text-slate-600 mt-1">
                            {asg.subjectCode} — {asg.subjectName}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <span className="inline-block px-2 py-0.5 rounded bg-purple-50 text-purple-700 text-xs font-semibold">
                            Course
                          </span>
                          <div className="text-xs text-slate-600 mt-1">
                            {asg.courseTitle} / {asg.moduleTitle || 'Unassigned'}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-xs font-semibold text-slate-700">
                        {asg.contentMethod === 'file' ? 'File Attachment' : 'Rich Text'}
                      </div>
                      {asg.attachment && (
                        <div className="text-xs text-slate-500 mt-0.5">
                          {asg.attachment.name}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1 mt-1">
                        {asg.allowedSubmissionTypes.map((fmt) => (
                          <span
                            key={fmt}
                            className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px]"
                          >
                            {fmt}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      <div>Pub: {formatDateTime(asg.publicationAt)}</div>
                      <div className="font-medium text-slate-800 mt-0.5">
                        Due: {formatDateTime(asg.deadlineAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold border capitalize ${
                          STATUS_STYLES[asg.status]
                        }`}
                      >
                        {asg.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditAssignment(asg)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          title="Edit Assignment"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {asg.status !== 'published' ? (
                          <button
                            type="button"
                            onClick={() => updateAssignmentStatus(asg.id, 'published')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100"
                          >
                            Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updateAssignmentStatus(asg.id, 'draft')}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold hover:bg-slate-200"
                          >
                            Unpublish
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteAssignment(asg.id)}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                          title="Delete Assignment"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredAssignments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      No assignments match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* QUIZZES TAB */}
      {activeTab === 'quizzes' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Quizzes ({filteredQuizzes.length})
            </h2>
            <button
              type="button"
              onClick={openCreateQuiz}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Quiz
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Quiz Title</th>
                  <th className="py-3 px-4">Scope / Subject</th>
                  <th className="py-3 px-4">Question Bank</th>
                  <th className="py-3 px-4">Schedule</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredQuizzes.map((quiz) => (
                  <tr key={quiz.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{quiz.title}</div>
                      <div className="text-xs text-slate-500">
                        Max Marks: {quiz.maxMarks} · Pass: {quiz.passingPercentage ?? 60}% · Time:{' '}
                        {quiz.timeLimitMinutes ?? 15}m · {quiz.attemptsCount}{' '}
                        {useBackend ? 'attempts' : 'demo attempts'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {quiz.scope === 'academic' ? (
                        <>
                          <span className="inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">
                            {quiz.programmeCode} · Sem {quiz.semesterNumber}
                          </span>
                          <div className="mt-1">
                            {quiz.subjectCode} — {quiz.subjectName}
                          </div>
                        </>
                      ) : (
                        <>
                          <span className="inline-block px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold">
                            Course
                          </span>
                          <div className="mt-1">{quiz.courseTitle} / {quiz.moduleTitle || 'Unassigned'}</div>
                        </>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-xs font-semibold text-slate-800">
                        {quiz.questionBankTitle}
                      </div>
                      <div className="text-xs text-indigo-600 font-medium mt-0.5">
                        Presents {quiz.questionsToPresent} of {quiz.totalBankQuestions}{' '}
                        questions
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      <div>Open: {formatDateTime(quiz.publicationAt)}</div>
                      <div>Close: {formatDateTime(quiz.closingAt)}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold border capitalize ${
                          STATUS_STYLES[quiz.status]
                        }`}
                      >
                        {quiz.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditQuiz(quiz)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          title="Edit Quiz"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        {quiz.status !== 'published' ? (
                          <button
                            type="button"
                            onClick={() => updateQuizStatus(quiz.id, 'published')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100"
                          >
                            Publish
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updateQuizStatus(quiz.id, 'draft')}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold hover:bg-slate-200"
                          >
                            Unpublish
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteQuiz(quiz.id)}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                          title="Delete Quiz"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* QUESTION BANKS TAB */}
      {activeTab === 'banks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-sm font-bold text-slate-900">Question Banks</h2>
                <div className="flex items-center gap-1.5">
                  {useBackend && (
                    <button
                      type="button"
                      onClick={openUploadBankModal}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload Bank
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openCreateBank}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Bank
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {demoState.questionBanks.map((bank) => {
                  const active = bank.id === selectedBankId;
                  return (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => setSelectedBankId(bank.id)}
                      className={`w-full text-left p-3 rounded-xl border transition-all ${
                        active
                          ? 'border-indigo-500 bg-indigo-50/70'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-semibold text-sm text-slate-900">
                          {bank.title}
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-white border border-slate-200 text-slate-700">
                          {bank.questions.length}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {bank.subjectOrCourse} · {bank.category}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-8">
            {selectedBank ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {selectedBank.title}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {selectedBank.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {useBackend && !selectedBank.isApproved && (
                      <button
                        type="button"
                        onClick={() => handleApproveBank(selectedBank.id)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        Approve &amp; Save Question Bank
                      </button>
                    )}
                    {useBackend && selectedBank.isApproved && (
                      <button
                        type="button"
                        onClick={() => handleToggleBankPublish(selectedBank)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                          selectedBank.isPublished
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                        }`}
                      >
                        {selectedBank.isPublished ? 'Published' : 'Unpublished (Click to Publish)'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBank({ ...selectedBank });
                        setIsBankModalOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Edit Bank
                    </button>
                    <button
                      type="button"
                      onClick={openAddQuestion}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Question
                    </button>
                  </div>
                </div>

                {useBackend && selectedBank.sourceFilename && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-800">Source Document: </span>
                        <span className="font-mono text-slate-700">{selectedBank.sourceFilename}</span>
                        {selectedBank.sourceFileSize && (
                          <span className="text-slate-500"> ({selectedBank.sourceFileSize})</span>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                          selectedBank.isApproved
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {selectedBank.extractionStatus?.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
                      <span>Detected: <strong>{selectedBank.totalExtractedCount ?? selectedBank.questions.length}</strong></span>
                      <span className="text-emerald-700">Valid: <strong>{selectedBank.validExtractedCount ?? 0}</strong></span>
                      <span className="text-amber-700">Needs Correction: <strong>{selectedBank.needsCorrectionCount ?? 0}</strong></span>
                      <span className="text-purple-700">Duplicates: <strong>{selectedBank.duplicateCount ?? 0}</strong></span>
                      <span className="text-rose-700">Failed: <strong>{selectedBank.failedCount ?? 0}</strong></span>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={bankQuestionSearch}
                      onChange={(e) => setBankQuestionSearch(e.target.value)}
                      placeholder="Search questions or category..."
                      className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <select
                    value={bankQuestionTypeFilter}
                    onChange={(e) => setBankQuestionTypeFilter(e.target.value)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="all">All Types</option>
                    <option value="mcq">MCQ</option>
                    <option value="true_false">True / False</option>
                    <option value="short_answer">Short Answer</option>
                  </select>
                </div>

                <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                  {filteredBankQuestions.map((q) => {
                    const isPreview = previewQuestionId === q.id;
                    return (
                      <div
                        key={q.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-slate-500">
                                Q{q.number}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-semibold uppercase">
                                {q.type.replace('_', ' ')}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-200/70 text-slate-700 text-[11px]">
                                {q.category}
                              </span>
                              <span className="text-[11px] font-semibold text-emerald-700">
                                {q.marks} marks
                              </span>
                              {q.validationStatus && q.validationStatus !== 'valid' && (
                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[11px] font-bold uppercase">
                                  {q.validationStatus.replace('_', ' ')}
                                </span>
                              )}
                            </div>
                            <div className="text-sm font-medium text-slate-900">
                              {q.questionText}
                            </div>
                            {q.validationNote && (
                              <div className="text-xs text-amber-700 font-medium">
                                Note: {q.validationNote}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewQuestionId(isPreview ? null : q.id)
                              }
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                              title="Preview Answer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingQuestion({ ...q });
                                setIsQuestionModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                              title="Edit Question"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteQuestion(q.id)}
                              className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                              title="Delete Question"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {isPreview && (
                          <div className="mt-3 pt-3 border-t border-slate-200 text-xs text-slate-700 space-y-1">
                            {q.type === 'mcq' && q.options && (
                              <ul className="space-y-1">
                                {q.options.map((opt, idx) => (
                                  <li
                                    key={idx}
                                    className={
                                      idx === q.correctOptionIndex
                                        ? 'font-bold text-emerald-700'
                                        : 'text-slate-600'
                                    }
                                  >
                                    {String.fromCharCode(65 + idx)}. {opt}{' '}
                                    {idx === q.correctOptionIndex && '✓ (Correct)'}
                                  </li>
                                ))}
                              </ul>
                            )}
                            {q.type === 'true_false' && (
                              <div className="font-semibold text-emerald-700">
                                Correct Answer: {q.correctBoolean ? 'True' : 'False'}
                              </div>
                            )}
                            {q.type === 'short_answer' && (
                              <div>
                                <span className="font-semibold">Expected Answer: </span>
                                {q.expectedAnswer}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
                Select or create a question bank to manage questions.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBMISSIONS TAB */}
      {activeTab === 'submissions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setSubmissionAudience('academic')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  submissionAudience === 'academic'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Academic Student Submissions ({academicRows.length})
              </button>
              <button
                type="button"
                onClick={() => setSubmissionAudience('community')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  submissionAudience === 'community'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Community Course Learner Submissions ({useBackend ? courseRows.length : filteredCommunitySubmissions.length})
              </button>
            </div>
          </div>

          {useBackend || submissionAudience === 'academic' ? (
            <>
              <div
                className={`rounded-2xl px-4 py-3 text-xs flex items-center gap-2 border ${
                  useBackend
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <Sparkles
                  className={`w-4 h-4 shrink-0 ${
                    useBackend ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                />
                <span>
                  {useBackend ? (
                    <>
                      <strong>POSTGRESQL SUBMISSIONS:</strong> Live {submissionAudience === 'academic' ? 'academic' : 'course'} submissions
                      persisted in PostgreSQL with local storage attachments.
                    </>
                  ) : (
                    <>
                      <strong>DEMO RECORDS:</strong> These academic student submissions are
                      simulated in local browser storage for demonstration and are not persisted to
                      PostgreSQL.
                    </>
                  )}
                </span>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4">Student</th>
                        <th className="py-3 px-4">Assignment</th>
                        <th className="py-3 px-4">Format</th>
                        <th className="py-3 px-4">Submitted</th>
                        <th className="py-3 px-4">Status / Marks</th>
                        <th className="py-3 px-4 text-right">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {!visibleRows.length && <tr><td colSpan={7} className="p-5 text-center text-slate-500">No matching submissions.</td></tr>}
                      {visibleRows.map((sub) => (
                        <tr key={sub.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono text-xs text-slate-700">
                            {sub.referenceCode}
                            {!useBackend && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-sans font-bold">
                                DEMO
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">
                              {sub.studentName}
                            </div>
                            <div className="text-xs text-slate-500">
                              {sub.studentId} · {sub.programmeCode || (sub.scope === 'course' ? 'Course' : 'Academic')}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-800">
                              {sub.assignmentTitle}
                            </div>
                            <div className="text-xs text-slate-500">{sub.subjectOrCourse}</div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {SUBMISSION_FORMAT_LABELS[sub.submissionType]}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            <div>{formatDateTime(sub.submittedAt)}</div>
                            {sub.isLate && (
                              <span className="text-[11px] font-semibold text-amber-700">
                                Submitted Late
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${
                                DEMO_SUBMISSION_STATUS_STYLES[sub.status]
                              }`}
                            >
                              {sub.status.replace('_', ' ')}
                            </span>
                            {sub.marks !== undefined && sub.marks !== null && (
                              <div className="text-xs font-semibold text-slate-700 mt-1">
                                Marks: {sub.marks}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openInspectSubmission(sub)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <>
              <div
                className={`rounded-2xl px-4 py-3 text-xs flex items-center gap-2 border ${
                  useBackend
                    ? 'bg-slate-50 border-slate-200 text-slate-800'
                    : 'bg-purple-50 border-purple-200 text-purple-900'
                }`}
              >
                <Sparkles
                  className={`w-4 h-4 shrink-0 ${
                    useBackend ? 'text-slate-600' : 'text-purple-700'
                  }`}
                />
                <span>
                  {useBackend ? (
                    <>
                      <strong>COMMUNITY COURSE SUBMISSIONS (POSTGRESQL):</strong> No backend
                      Community Course learner submission endpoint is connected yet. Community
                      learner records are kept separate from Academic Student submissions.
                    </>
                  ) : (
                    <>
                      <strong>COMMUNITY COURSE LEARNER SUBMISSIONS (LOCAL):</strong> Submissions
                      from enrolled Community / Short-Term Course learners (distinct from Academic
                      Programme students).
                    </>
                  )}
                </span>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                {filteredCommunitySubmissions.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    {useBackend
                      ? 'No PostgreSQL Community Course learner submissions available yet.'
                      : 'No Community Course learner submissions match your current filters.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                          <th className="py-3 px-4">Community Learner</th>
                          <th className="py-3 px-4">Course &amp; Assessment</th>
                          <th className="py-3 px-4">Attachment</th>
                          <th className="py-3 px-4">Submitted</th>
                          <th className="py-3 px-4">Status / Score</th>
                          <th className="py-3 px-4 text-right">Evaluate</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-sm">
                        {filteredCommunitySubmissions.map((sub) => (
                          <tr key={sub.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900">
                                {sub.studentName}
                              </div>
                              <div className="text-xs text-slate-500">{sub.studentEmail}</div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-800">{sub.title}</div>
                              <div className="text-xs text-purple-700 font-medium">
                                {sub.courseOrSubject}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600">
                              {sub.fileAttachment || '—'}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600">
                              {sub.submittedAt}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${
                                  sub.status === 'graded'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                              >
                                {sub.status}
                              </span>
                              {sub.score !== undefined && (
                                <div className="text-xs font-semibold text-slate-700 mt-1">
                                  Score: {sub.score} / {sub.maxScore}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => openInspectCommunitySubmission(sub)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Evaluate
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* QUIZ ATTEMPTS TAB */}
      {activeTab === 'attempts' && (
        <div className="space-y-4">
          <div
            className={`rounded-2xl px-4 py-3 text-xs flex items-center gap-2 border ${
              useBackend
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <Sparkles
              className={`w-4 h-4 shrink-0 ${
                useBackend ? 'text-emerald-700' : 'text-amber-700'
              }`}
            />
            <span>
              {useBackend ? (
                <>
                  <strong>POSTGRESQL QUIZ ATTEMPTS:</strong> Live randomised student quiz
                  attempts and automatic backend grading results.
                </>
              ) : (
                <>
                  <strong>DEMO RECORDS:</strong> Simulated quiz attempt records.
                </>
              )}
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Quiz / Bank</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Attempt #</th>
                    <th className="py-3 px-4">Submitted</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {useBackend
                    ? adminQuizAttempts.map((att) => (
                        <tr key={att.attemptId} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{att.quizTitle}</div>
                            <div className="text-xs text-slate-500">{att.questionBankTitle}{att.moduleTitle && ' / ' + att.moduleTitle}</div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-800">{att.studentName}</div>
                            <div className="text-xs text-slate-500">{att.studentEmail}</div>
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                            #{att.attemptNumber} ({att.totalQuestions} Qs)
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {att.submittedAt ? formatDateTime(att.submittedAt) : att.expired ? 'Expired' : 'In Progress'}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 capitalize">
                              {att.expired ? 'Expired' : att.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {att.status === 'submitted'
                              ? `${att.score} / ${att.maxScore} (${att.percentage}%)`
                              : 'Pending'}
                          </td>
                        </tr>
                      ))
                    : demoState.quizAttempts.map((att) => (
                        <tr key={att.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {att.quizTitle}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-800">{att.studentName}</div>
                            <div className="text-xs text-slate-500">
                              {att.studentId} · {att.programmeCode}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {att.subjectOrCourse}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {formatDateTime(att.attemptedAt)}
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 capitalize">
                              {att.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {att.score !== undefined
                              ? `${att.score} / ${att.maxMarks}`
                              : 'Pending'}
                          </td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* FINAL EXAMINATION TAB (7th Category) */}
      {activeTab === 'final-exam' && <FinalExamResultsPanel />}

      {/* ASSIGNMENT CREATE/EDIT MODAL */}
      {isAssignmentModalOpen && editingAssignment && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingAssignment.id ? 'Edit Assignment' : 'Create New Assignment'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAssignmentModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={saveAssignment} className="space-y-4">
              {backendError && <p role="alert" className="text-sm text-rose-700">{backendError}</p>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assignment Title *
                  </label>
                  <input
                    required
                    type="text"
                    value={editingAssignment.title || ''}
                    onChange={(e) =>
                      setEditingAssignment({ ...editingAssignment, title: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Short Description
                  </label>
                  <input
                    type="text"
                    value={editingAssignment.description || ''}
                    onChange={(e) =>
                      setEditingAssignment({
                        ...editingAssignment,
                        description: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Scope
                  </label>
                  <select
                    disabled={useBackend && !!editingAssignment.id}
                    value={editingAssignment.scope || 'academic'}
                    onChange={(e) =>
                      setEditingAssignment({
                        ...editingAssignment,
                        scope: e.target.value as 'academic' | 'course',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="academic">Academic Programme</option>
                    <option value="course">Standalone Course</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Maximum Marks
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editingAssignment.maxMarks ?? 100}
                    onChange={(e) =>
                      setEditingAssignment({
                        ...editingAssignment,
                        maxMarks: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                {editingAssignment.scope === 'academic' ? (
                  useBackend ? (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Programme (PostgreSQL)
                        </label>
                        <select
                          value={editingAssignment.programmeId || ''}
                          onChange={(e) => {
                            const progId = e.target.value;
                            const prog = programmes.find((p) => p.id === progId);
                            setEditingAssignment({
                              ...editingAssignment,
                              programmeId: progId,
                              programmeCode: prog?.code || '',
                              programmeName: prog?.name || '',
                              semesterId: '',
                              subjectId: '',
                            });
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                        >
                          <option value="">Select Programme</option>
                          {programmes.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.code} — {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Semester
                        </label>
                        <select
                          value={editingAssignment.semesterId || ''}
                          onChange={(e) =>
                            setEditingAssignment({
                              ...editingAssignment,
                              semesterId: e.target.value,
                              subjectId: '',
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                        >
                          <option value="">Select Semester</option>
                          {backendSemesters.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Academic Subject *
                        </label>
                        <select
                          required
                          value={editingAssignment.subjectId || ''}
                          onChange={(e) => {
                            const sid = e.target.value;
                            const subj = backendSubjects.find((s) => s.id === sid);
                            setEditingAssignment({
                              ...editingAssignment,
                              subjectId: sid,
                              subjectCode: subj?.code || '',
                              subjectName: subj?.name || '',
                            });
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                        >
                          <option value="">Select Subject</option>
                          {backendSubjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.code} — {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Programme (Dynamic)
                        </label>
                        <select
                          value={editingAssignment.programmeCode || ''}
                          onChange={(e) =>
                            setEditingAssignment({
                              ...editingAssignment,
                              programmeCode: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                        >
                          <option value="">Select Programme</option>
                          {programmes.map((p) => (
                            <option key={p.code} value={p.code}>
                              {p.code} — {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Semester
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={editingAssignment.semesterNumber ?? 1}
                          onChange={(e) =>
                            setEditingAssignment({
                              ...editingAssignment,
                              semesterNumber: Number(e.target.value),
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Subject Code
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. MSW-101"
                          value={editingAssignment.subjectCode || ''}
                          onChange={(e) =>
                            setEditingAssignment({
                              ...editingAssignment,
                              subjectCode: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Subject Name
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Foundations of Social Work"
                          value={editingAssignment.subjectName || ''}
                          onChange={(e) =>
                            setEditingAssignment({
                              ...editingAssignment,
                              subjectName: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                    </>
                  )
                ) : (
                  useBackend ? (
                    <ModuleTarget value={editingAssignment} change={patch => setEditingAssignment({...editingAssignment, ...patch})} />
                  ) : (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Course Title
                    </label>
                    <input
                      type="text"
                      value={editingAssignment.courseTitle || ''}
                      onChange={(e) =>
                        setEditingAssignment({
                          ...editingAssignment,
                          courseTitle: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  )
                )}

                {/* Content Method */}
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Assignment Content Method
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {(
                      [
                        { id: 'text', label: 'Rich Text Prompt' },
                        { id: 'file', label: 'Upload Question / Worksheet (.pdf, .doc, .docx)' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setEditingAssignment({
                            ...editingAssignment,
                            contentMethod: m.id,
                          })
                        }
                        className={`p-3 rounded-xl border text-left text-xs font-semibold transition-all ${
                          editingAssignment.contentMethod === m.id
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {editingAssignment.contentMethod === 'text' ? (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Rich-Text Assignment Prompt &amp; Rubric
                    </label>
                    <RichTextEditor
                      value={editingAssignment.richTextContent || ''}
                      onChange={(html) =>
                        setEditingAssignment({
                          ...editingAssignment,
                          richTextContent: html,
                        })
                      }
                    />
                  </div>
                ) : (
                  <div className="md:col-span-2 space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Attach Document (.pdf, .doc, .docx)
                    </label>
                    <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-slate-600">
                        {editingAssignment.attachment ? (
                          <div>
                            <div className="font-semibold text-slate-900">
                              {editingAssignment.attachment.name} (
                              {editingAssignment.attachment.fileSize})
                            </div>
                            <div>{editingAssignment.attachment.previewSummary}</div>
                          </div>
                        ) : (
                          'No document attached yet.'
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-100">
                          <Upload className="w-3.5 h-3.5" />
                          {editingAssignment.attachment ? 'Replace File' : 'Select File'}
                          <input
                            type="file"
                            accept=".pdf,.doc,.docx"
                            className="hidden"
                            onChange={handleAssignmentFileSelect}
                          />
                        </label>
                        {editingAssignment.attachment && (
                          <button
                            type="button"
                            onClick={() =>
                              setEditingAssignment({
                                ...editingAssignment,
                                attachment: undefined,
                              })
                            }
                            className="px-2.5 py-1.5 rounded-xl border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Allowed Submission Formats */}
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Allowed Student Submission Formats
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {(Object.keys(SUBMISSION_FORMAT_LABELS) as SubmissionFormat[]).map(
                      (fmt) => {
                        const checked = (
                          editingAssignment.allowedSubmissionTypes || []
                        ).includes(fmt);
                        return (
                          <label
                            key={fmt}
                            className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer ${
                              checked
                                ? 'border-indigo-500 bg-indigo-50 text-indigo-800 font-semibold'
                                : 'border-slate-200 text-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAllowedSubmissionType(fmt)}
                            />
                            {SUBMISSION_FORMAT_LABELS[fmt]}
                          </label>
                        );
                      },
                    )}
                  </div>
                </div>

                {/* Scheduling & Status */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Publication Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    value={toLocalDateTimeInput(editingAssignment.publicationAt || '')}
                    onChange={(e) =>
                      setEditingAssignment({
                        ...editingAssignment,
                        publicationAt: e.target.value ? new Date(e.target.value).toISOString() : '',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Submission Deadline
                  </label>
                  <input
                    type="datetime-local"
                    value={toLocalDateTimeInput(editingAssignment.deadlineAt || '')}
                    onChange={(e) =>
                      setEditingAssignment({
                        ...editingAssignment,
                        deadlineAt: e.target.value ? new Date(e.target.value).toISOString() : '',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={editingAssignment.status || 'draft'}
                    onChange={(e) =>
                      setEditingAssignment({
                        ...editingAssignment,
                        status: e.target.value as AssessmentStatus,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="published">Published</option>
                    <option value="closed">Closed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAssignmentModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                >
                  Save Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUIZ CREATE/EDIT MODAL */}
      {isQuizModalOpen && editingQuiz && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingQuiz.id ? 'Edit Quiz' : 'Create New Quiz'}
              </h3>
              <button
                type="button"
                onClick={() => setIsQuizModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {quizError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {quizError}
              </div>
            )}

            <form onSubmit={saveQuiz} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Quiz Title *
                </label>
                <input
                  required
                  type="text"
                  value={editingQuiz.title || ''}
                  onChange={(e) =>
                    setEditingQuiz({ ...editingQuiz, title: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Student Instructions
                </label>
                <textarea
                  rows={2}
                  value={editingQuiz.instructions || ''}
                  onChange={(e) =>
                    setEditingQuiz({ ...editingQuiz, instructions: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {useBackend && (
                  <label className="md:col-span-2 text-xs font-semibold text-slate-700">Assessment audience
                    <select className="mt-1 w-full rounded-xl border border-slate-200 bg-white p-2 text-sm"
                      disabled={!!editingQuiz.id} value={editingQuiz.scope}
                      onChange={e => setEditingQuiz({...editingQuiz, scope: e.target.value as 'academic' | 'course', questionBankId: ''})}>
                      <option value="academic">Academic programme</option>
                      <option value="course">Standalone course</option>
                    </select>
                  </label>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Question Bank *
                  </label>
                  <select
                    value={editingQuiz.questionBankId || ''}
                    onChange={(e) =>
                      setEditingQuiz({ ...editingQuiz, questionBankId: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Choose a question bank</option>
                    {demoState.questionBanks.filter(b => !useBackend || (editingQuiz.scope === 'course'
                      ? !b.programmeId && !b.semesterId && !b.subjectId && (!b.courseId || b.courseId === editingQuiz.courseId)
                      : !b.courseId)).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title} ({b.questions.length} Qs) {b.programmeCode} {b.semesterNumber && 'Sem ' + b.semesterNumber} {b.subjectCode}
                        {useBackend && !b.isApproved && ' - pending approval'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Questions to Present *
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    disabled={useBackend && editingQuiz.scope === 'course' && editingQuiz.threeQuestionMode}
                    value={editingQuiz.questionsToPresent ?? 10}
                    onChange={(e) =>
                      setEditingQuiz({
                        ...editingQuiz,
                        questionsToPresent: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                {useBackend && (
                    <label className="text-xs font-semibold text-slate-700">Attempt limit (blank for unlimited)
                      <input type="number" min={1} max={1000} value={editingQuiz.maxAttempts ?? ''}
                        onChange={e => setEditingQuiz({...editingQuiz, maxAttempts: Number(e.target.value) || undefined})}
                        className="mt-1 block w-full rounded-xl border border-slate-200 p-2 text-sm" />
                    </label>
                )}
                {useBackend && editingQuiz.scope === 'course' ? (
                  <>
                    <ModuleTarget value={editingQuiz} change={patch => setEditingQuiz({...editingQuiz, ...patch})} />

                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <input type="checkbox" checked={!!editingQuiz.threeQuestionMode}
                        onChange={e => setEditingQuiz({...editingQuiz, threeQuestionMode: e.target.checked,
                          questionsToPresent: e.target.checked ? 3 : editingQuiz.questionsToPresent})}/>
                      Three-question mode (at least three choices, one correct answer each)
                    </label>
                  </>
                ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Programme (Dynamic)
                  </label>
                  {useBackend ? (
                    <select
                      required value={editingQuiz.programmeId || ''}
                      onChange={(e) => {
                        const progId = e.target.value;
                        const prog = programmes.find((p) => p.id === progId);
                        setEditingQuiz({
                          ...editingQuiz,
                          programmeId: progId,
                          programmeCode: prog?.code || '',
                          programmeName: prog?.name || '',
                          semesterId: '',
                          subjectId: '',
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      <option value="">Select Programme</option>
                      {programmes.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={editingQuiz.programmeCode || ''}
                      onChange={(e) =>
                        setEditingQuiz({ ...editingQuiz, programmeCode: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      <option value="">Select Programme</option>
                      {programmes.map((p) => (
                        <option key={p.code} value={p.code}>
                          {p.code} — {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Max Marks
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editingQuiz.maxMarks ?? 40}
                    onChange={(e) =>
                      setEditingQuiz({
                        ...editingQuiz,
                        maxMarks: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Passing Percentage (%) *
                  </label>
                  <input
                    required
                    type="number"
                    min={0}
                    max={100}
                    value={editingQuiz.passingPercentage ?? 60}
                    onChange={(e) =>
                      setEditingQuiz({
                        ...editingQuiz,
                        passingPercentage: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Time Limit (Minutes) *
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    max={600}
                    value={editingQuiz.timeLimitMinutes ?? 15}
                    onChange={(e) =>
                      setEditingQuiz({
                        ...editingQuiz,
                        timeLimitMinutes: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                {useBackend && editingQuiz.scope === 'course' ? null : useBackend ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Semester
                      </label>
                      <select
                        required value={editingQuiz.semesterId || ''}
                        onChange={(e) =>
                          setEditingQuiz({ ...editingQuiz, semesterId: e.target.value, subjectId: '' })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                      >
                        <option value="">Select Semester</option>
                        {backendSemesters.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Academic Subject
                      </label>
                      <select
                        required value={editingQuiz.subjectId || ''}
                        onChange={(e) =>
                          setEditingQuiz({ ...editingQuiz, subjectId: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                      >
                        <option value="">Select Subject</option>
                        {backendSubjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.code} — {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Subject Name / Course Title
                    </label>
                    <input
                      type="text"
                      value={editingQuiz.subjectName || editingQuiz.courseTitle || ''}
                      onChange={(e) =>
                        setEditingQuiz({
                          ...editingQuiz,
                          subjectName: e.target.value,
                          courseTitle: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Status
                  </label>
                  <select
                    value={editingQuiz.status || 'draft'}
                    onChange={(e) =>
                      setEditingQuiz({
                        ...editingQuiz,
                        status: e.target.value as AssessmentStatus,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="published">Published</option>
                    <option value="closed">Closed</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Publication Date
                  </label>
                  <input
                    type="datetime-local"
                    value={toLocalDateTimeInput(editingQuiz.publicationAt || '')}
                    onChange={(e) =>
                      setEditingQuiz({
                        ...editingQuiz,
                        publicationAt: e.target.value ? new Date(e.target.value).toISOString() : '',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Closing Date
                  </label>
                  <input
                    type="datetime-local"
                    value={toLocalDateTimeInput(editingQuiz.closingAt || '')}
                    onChange={(e) =>
                      setEditingQuiz({
                        ...editingQuiz,
                        closingAt: e.target.value ? new Date(e.target.value).toISOString() : '',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsQuizModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
                >
                  Save Quiz
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUESTION BANK MODAL */}
      {isBankModalOpen && editingBank && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingBank.id ? 'Edit Question Bank' : 'Create Question Bank'}
              </h3>
              <button
                type="button"
                onClick={() => setIsBankModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveBank} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Bank Title *
                </label>
                <input
                  required
                  type="text"
                  value={editingBank.title || ''}
                  onChange={(e) => setEditingBank({ ...editingBank, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Subject / Course
                </label>
                <input
                  type="text"
                  value={editingBank.subjectOrCourse || ''}
                  onChange={(e) =>
                    setEditingBank({ ...editingBank, subjectOrCourse: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Category
                </label>
                <input
                  type="text"
                  value={editingBank.category || ''}
                  onChange={(e) =>
                    setEditingBank({ ...editingBank, category: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editingBank.description || ''}
                  onChange={(e) =>
                    setEditingBank({ ...editingBank, description: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsBankModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                >
                  Save Bank
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUESTION ADD/EDIT MODAL */}
      {isQuestionModalOpen && editingQuestion && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingQuestion.id ? 'Edit Question' : 'Add Question'}
              </h3>
              <button
                type="button"
                onClick={() => setIsQuestionModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={saveQuestion} className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Type
                  </label>
                  <select
                    value={editingQuestion.type || 'mcq'}
                    onChange={(e) =>
                      setEditingQuestion({
                        ...editingQuestion,
                        type: e.target.value as QuestionType,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="mcq">MCQ (4 Options)</option>
                    <option value="true_false">True / False</option>
                    <option value="short_answer">Short Answer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={editingQuestion.category || ''}
                    onChange={(e) =>
                      setEditingQuestion({ ...editingQuestion, category: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Marks
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editingQuestion.marks ?? 2}
                    onChange={(e) =>
                      setEditingQuestion({
                        ...editingQuestion,
                        marks: Number(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Question Text *
                </label>
                <textarea
                  required
                  rows={2}
                  value={editingQuestion.questionText || ''}
                  onChange={(e) =>
                    setEditingQuestion({
                      ...editingQuestion,
                      questionText: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {editingQuestion.type === 'mcq' && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Options (Select the correct option)
                  </label>
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correctOpt"
                        checked={(editingQuestion.correctOptionIndex ?? 0) === idx}
                        onChange={() =>
                          setEditingQuestion({
                            ...editingQuestion,
                            correctOptionIndex: idx,
                          })
                        }
                      />
                      <input
                        required
                        type="text"
                        placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                        value={(editingQuestion.options || ['', '', '', ''])[idx] || ''}
                        onChange={(e) => {
                          const opts = [...(editingQuestion.options || ['', '', '', ''])];
                          opts[idx] = e.target.value;
                          setEditingQuestion({ ...editingQuestion, options: opts });
                        }}
                        className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                  ))}
                </div>
              )}

              {editingQuestion.type === 'true_false' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Correct Answer
                  </label>
                  <select
                    value={editingQuestion.correctBoolean ? 'true' : 'false'}
                    onChange={(e) =>
                      setEditingQuestion({
                        ...editingQuestion,
                        correctBoolean: e.target.value === 'true',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="true">True</option>
                    <option value="false">False</option>
                  </select>
                </div>
              )}

              {editingQuestion.type === 'short_answer' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expected Answer / Key Points
                  </label>
                  <textarea
                    rows={2}
                    value={editingQuestion.expectedAnswer || ''}
                    onChange={(e) =>
                      setEditingQuestion({
                        ...editingQuestion,
                        expectedAnswer: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsQuestionModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                >
                  Save Question
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUBMISSION INSPECTOR MODAL */}
      {inspectingSubmission && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-slate-900">
                    Submission {inspectingSubmission.referenceCode}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-bold ${
                      useBackend
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {useBackend ? 'POSTGRESQL' : 'DEMO RECORD'}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {inspectingSubmission.studentName} ({inspectingSubmission.studentId})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingSubmission(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div>
                  <strong>Assignment:</strong> {inspectingSubmission.assignmentTitle}
                </div>
                <div>
                  <strong>Format:</strong>{' '}
                  {SUBMISSION_FORMAT_LABELS[inspectingSubmission.submissionType]}
                </div>
                <div>
                  <strong>Submitted At:</strong>{' '}
                  {formatDateTime(inspectingSubmission.submittedAt)}
                </div>
                {inspectingSubmission.previousSubmissionAt && (
                  <div className="text-indigo-700">
                    <strong>Resubmitted:</strong> Previous submission was at{' '}
                    {formatDateTime(inspectingSubmission.previousSubmissionAt)}
                  </div>
                )}
              </div>

              {inspectingSubmission.textContent && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-white text-xs leading-relaxed text-slate-800 whitespace-pre-wrap">
                  {inspectingSubmission.textContent}
                </div>
              )}

              {inspectingSubmission.fileName && (
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {inspectingSubmission.fileName}
                    </div>
                    <div className="text-slate-500">
                      Size: {inspectingSubmission.fileSize || 'Unknown'}
                    </div>
                  </div>
                  {useBackend ? (
                    <a className="rounded-lg bg-teal-50 px-3 py-2 text-teal-800" href={
                      (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '') +
                      '/api/v1/admin/assessments/submissions/' + inspectingSubmission.id + '/download'
                    }>Download submission</a>
                  ) : (
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700">
                    Demo Attachment
                  </span>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Review Status
                  </label>
                  <select
                    value={reviewStatusDraft}
                    onChange={(e) =>
                      setReviewStatusDraft(e.target.value as DemoSubmissionStatus)
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="submitted">Submitted</option>
                    <option value="late">Late</option>
                    <option value="under_review">Under Review</option>
                    <option value="evaluated">Evaluated</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Numerical Marks (max {inspectingSubmission.maxMarks ?? 100})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={inspectingSubmission.maxMarks ?? 100}
                    value={reviewMarksDraft}
                    placeholder="Enter marks"
                    onChange={(e) => setReviewMarksDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Instructor Feedback &amp; Qualitative Remarks
                </label>
                <textarea
                  rows={3}
                  value={reviewFeedbackDraft}
                  placeholder="Provide qualitative feedback, strengths, and areas for improvement..."
                  onChange={(e) => setReviewFeedbackDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            {backendError && <p role="alert" className="text-sm text-rose-700">{backendError}</p>}
            {!!inspectingSubmission.reviewHistory?.length && (
              <details className="max-h-32 overflow-auto text-xs text-slate-700">
                <summary>Review history ({inspectingSubmission.reviewHistory.length})</summary>
                {inspectingSubmission.reviewHistory.map((review, i) => (
                  <p key={i} className="py-1">{formatDateTime(review.reviewedAt)} - {review.status} - {review.marks ?? 'No marks'} {review.feedback}</p>
                ))}
              </details>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setInspectingSubmission(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
              >
                Close
              </button>
              <button
                type="button"
                disabled={isSavingReview}
                onClick={() =>
                  void updateDemoSubmissionReview(
                    inspectingSubmission.id,
                    reviewStatusDraft,
                    reviewMarksDraft.trim() === '' ? undefined : Number(reviewMarksDraft),
                    reviewFeedbackDraft.trim() || undefined,
                  )
                }
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-60"
              >
                {isSavingReview ? 'Saving...' : 'Save Evaluation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* COMMUNITY LEARNER SUBMISSION EVALUATION MODAL */}
      {inspectingCommunitySub && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Community Learner Submission
                </h3>
                <p className="text-xs text-slate-500">
                  {inspectingCommunitySub.studentName} ({inspectingCommunitySub.studentEmail})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectingCommunitySub(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={saveCommunitySubmissionEvaluation} className="space-y-4 text-sm">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div>
                  <strong>Course:</strong> {inspectingCommunitySub.courseOrSubject}
                </div>
                <div>
                  <strong>Assessment:</strong> {inspectingCommunitySub.title}
                </div>
                <div>
                  <strong>Submitted At:</strong> {inspectingCommunitySub.submittedAt}
                </div>
                {inspectingCommunitySub.fileAttachment && (
                  <div>
                    <strong>Attachment:</strong> {inspectingCommunitySub.fileAttachment}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Score (Max {inspectingCommunitySub.maxScore}) *
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  max={inspectingCommunitySub.maxScore}
                  value={communityScoreDraft}
                  onChange={(e) => setCommunityScoreDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Instructor Feedback &amp; Qualitative Remarks
                </label>
                <textarea
                  rows={3}
                  value={communityFeedbackDraft}
                  placeholder="Provide qualitative feedback for the community course learner..."
                  onChange={(e) => setCommunityFeedbackDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setInspectingCommunitySub(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
                >
                  Save Evaluation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UPLOAD QUESTION BANK DOCUMENT MODAL */}
      {isUploadBankModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Upload Question Bank Document
                </h3>
                <p className="text-xs text-slate-500">
                  Supported formats: text-based .pdf or .txt (max 25 MB).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadBankModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {uploadBankError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {uploadBankError}
              </div>
            )}

            <form onSubmit={handleUploadQuestionBank} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Question Bank Title *
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. MSW-101 Ethics 50-Question Bank"
                  value={uploadBankTitle}
                  onChange={(e) => setUploadBankTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Programme (PostgreSQL)
                  </label>
                  <select
                    value={uploadBankProgId}
                    onChange={(e) => {
                      setUploadBankProgId(e.target.value);
                      setUploadBankSemId('');
                      setUploadBankSubjectId('');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Select Programme</option>
                    {programmes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Semester
                  </label>
                  <select
                    value={uploadBankSemId}
                    onChange={e => { setUploadBankSemId(e.target.value); setUploadBankSubjectId(''); }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Select Semester</option>
                    {backendSemesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Academic Subject
                  </label>
                  <select
                    value={uploadBankSubjectId}
                    onChange={(e) => setUploadBankSubjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Select Subject</option>
                    {backendSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={uploadBankCategory}
                    onChange={(e) => setUploadBankCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={uploadBankDesc}
                  onChange={(e) => setUploadBankDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Select Document (.pdf or .txt) *
                </label>
                <input
                  required
                  type="file"
                  accept=".pdf,.txt"
                  onChange={(e) => {
                    setUploadBankFile(e.target.files?.[0] || null);
                    setUploadBankError(null);
                  }}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                />
              </div>

              {isUploadingBank && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-indigo-700 font-semibold">
                    <span>Uploading &amp; Extracting Questions...</span>
                    <span>{uploadBankProgress}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 transition-all"
                      style={{ width: `${uploadBankProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isUploadingBank}
                  onClick={() => setIsUploadBankModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploadingBank}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
                >
                  {isUploadingBank ? 'Extracting...' : 'Upload & Extract'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
