import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Edit3,
  Eye,
  MessageSquare,
  Plus,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';

type QuestionType = 'star_rating' | 'text' | 'multiple_choice' | 'yes_no';

interface CourseSummary {
  id: string;
  title: string;
  status: string;
}

interface CourseCataloguePage {
  items: CourseSummary[];
  total: number;
  pageSize: number;
}

async function loadFeedbackCourses(signal: AbortSignal): Promise<CourseSummary[]> {
  const catalogue = '/api/v1/admin/courses?page_size=100&page=';
  const first = await adminAuthService.request<CourseCataloguePage>(catalogue + '1', { signal });
  if (!Array.isArray(first.items) || !Number.isInteger(first.total) || first.total < 0 ||
      !Number.isInteger(first.pageSize) || first.pageSize <= 0) {
    throw new Error('The course catalogue returned an unexpected response.');
  }
  const courses = [...first.items];
  const lastPage = Math.ceil(first.total / first.pageSize);
  for (let page = 2; page <= lastPage; page++) {
    const result = await adminAuthService.request<CourseCataloguePage>(catalogue + page, { signal });
    if (!Array.isArray(result.items)) throw new Error('The course catalogue returned an unexpected response.');
    if (!result.items.length) break;
    courses.push(...result.items);
  }
  return Array.from(new Map(courses.map(course => [course.id, course])).values());
}

interface FeedbackQuestion {
  id: string;
  sequenceOrder: number;
  questionType: QuestionType;
  questionText: string;
  isRequired: boolean;
  options?: string[] | null;
  ratingLabels?: Record<string, string> | null;
}

interface FeedbackForm {
  id: string;
  courseId: string;
  courseTitle: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  status: 'draft' | 'published' | 'closed' | 'archived';
  version: number;
  allowResubmission: boolean;
  isAnonymous: boolean;
  submissionsCount: number;
  questions: FeedbackQuestion[];
}

interface FeedbackAnalytics {
  formId: string;
  formTitle: string;
  courseTitle: string;
  eligibleStudentsCount: number;
  responsesReceivedCount: number;
  pendingResponsesCount: number;
  completionPercentage: number;
  ratingAverages: Array<{
    questionId: string;
    questionText: string;
    responseCount: number;
    averageRating: number | null;
  }>;
  submissions: Array<{
    submissionId: string;
    studentName: string;
    studentEmail: string;
    submittedAt: string;
    answers: Array<{
      questionId: string;
      questionText: string;
      questionType: QuestionType;
      ratingValue?: number | null;
      textValue?: string | null;
      choiceValue?: string | null;
      booleanValue?: boolean | null;
    }>;
  }>;
}

const DEFAULT_RATING_LABELS: Record<string, string> = {
  '1': 'Very Poor',
  '2': 'Poor',
  '3': 'Average',
  '4': 'Good',
  '5': 'Excellent',
};

export const CourseFeedbackCMS: React.FC = () => {
  const useBackend = adminAuthService.isBackendConfigured();

  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(useBackend);
  const [coursesError, setCoursesError] = useState('');
  const [catalogueRevision, setCatalogueRevision] = useState(0);
  const [forms, setForms] = useState<FeedbackForm[]>([]);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'builder' | 'analytics'>('builder');
  const [analytics, setAnalytics] = useState<FeedbackAnalytics | null>(null);
  const [ratingFilter, setRatingFilter] = useState<string>('');
  const [questionFilter, setQuestionFilter] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Create/Edit Form Modal
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingForm, setEditingForm] = useState<Partial<FeedbackForm>>({});

  // Create/Edit Question Modal
  const [qModalOpen, setQModalOpen] = useState(false);
  const [editingQ, setEditingQ] = useState<{
    id?: string;
    questionType: QuestionType;
    questionText: string;
    isRequired: boolean;
    optionsText: string;
    ratingLabels: Record<string, string>;
  }>({
    questionType: 'star_rating',
    questionText: '',
    isRequired: true,
    optionsText: 'Option 1\nOption 2',
    ratingLabels: { ...DEFAULT_RATING_LABELS },
  });

  const selectedForm = forms.find((f) => f.id === selectedFormId) || null;

  const loadData = async () => {
    if (!useBackend) return;
    setError(null);
    try {
      const formList = await adminAuthService.request<FeedbackForm[]>('/api/v1/admin/feedback/forms');
      setForms(formList);
      setSelectedFormId((prev) => prev || formList[0]?.id || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load course feedback data.');
    }
  };

  const loadAnalytics = async (formId: string) => {
    if (!useBackend || !formId) return;
    setError(null);
    try {
      const params = new URLSearchParams();
      if (ratingFilter) params.set('rating', ratingFilter);
      if (questionFilter) params.set('questionId', questionFilter);
      const qs = params.toString() ? `?${params.toString()}` : '';
      const data = await adminAuthService.request<FeedbackAnalytics>(
        `/api/v1/admin/feedback/forms/${formId}/analytics${qs}`,
      );
      setAnalytics(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load feedback analytics.');
    }
  };

  useEffect(() => {
    void loadData();
  }, [useBackend]);

  useEffect(() => {
    if (subTab === 'analytics' && selectedFormId) {
      void loadAnalytics(selectedFormId);
    }
  }, [subTab, selectedFormId, ratingFilter, questionFilter]);

  useEffect(() => {
    if (!useBackend) return;
    const controller = new AbortController();
    loadFeedbackCourses(controller.signal)
      .then(items => { if (!controller.signal.aborted) setCourses(items); })
      .catch(err => {
        if (!controller.signal.aborted) {
          setCoursesError(err instanceof Error ? err.message : 'Failed to load courses for the feedback form.');
        }
      })
      .finally(() => { if (!controller.signal.aborted) setCoursesLoading(false); });
    return () => controller.abort();
  }, [useBackend, catalogueRevision]);

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingForm.title?.trim() || !editingForm.courseId) return;
    setError(null);
    try {
      const saved = editingForm.id
        ? await adminAuthService.request<FeedbackForm>(
            `/api/v1/admin/feedback/forms/${editingForm.id}`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                title: editingForm.title.trim(),
                description: editingForm.description || undefined,
                instructions: editingForm.instructions || undefined,
                allowResubmission: Boolean(editingForm.allowResubmission),
                isAnonymous: Boolean(editingForm.isAnonymous),
              }),
            },
          )
        : await adminAuthService.request<FeedbackForm>('/api/v1/admin/feedback/forms', {
            method: 'POST',
            body: JSON.stringify({
              courseId: editingForm.courseId,
              title: editingForm.title.trim(),
              description: editingForm.description || undefined,
              instructions: editingForm.instructions || undefined,
              allowResubmission: Boolean(editingForm.allowResubmission),
              isAnonymous: Boolean(editingForm.isAnonymous),
            }),
          });
      await loadData();
      setSelectedFormId(saved.id);
      setFormModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save feedback form.');
    }
  };

  const handlePublishForm = async (formId: string) => {
    setError(null);
    try {
      await adminAuthService.request(`/api/v1/admin/feedback/forms/${formId}/publish`, {
        method: 'POST',
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish feedback form.');
    }
  };

  const handleCloseForm = async (formId: string) => {
    setError(null);
    try {
      await adminAuthService.request(`/api/v1/admin/feedback/forms/${formId}/close`, {
        method: 'POST',
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to close feedback form.');
    }
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedForm || !editingQ.questionText.trim()) return;
    setError(null);
    try {
      const body = {
        questionType: editingQ.questionType,
        questionText: editingQ.questionText.trim(),
        isRequired: editingQ.isRequired,
        options:
          editingQ.questionType === 'multiple_choice'
            ? editingQ.optionsText
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean)
            : undefined,
        ratingLabels:
          editingQ.questionType === 'star_rating' ? editingQ.ratingLabels : undefined,
      };
      if (editingQ.id) {
        await adminAuthService.request(`/api/v1/admin/feedback/questions/${editingQ.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
      } else {
        await adminAuthService.request(
          `/api/v1/admin/feedback/forms/${selectedForm.id}/questions`,
          { method: 'POST', body: JSON.stringify(body) },
        );
      }
      await loadData();
      setQModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save feedback question.');
    }
  };

  const handleDeleteQuestion = async (qId: string) => {
    if (!window.confirm('Delete this feedback question?')) return;
    setError(null);
    try {
      await adminAuthService.request(`/api/v1/admin/feedback/questions/${qId}`, {
        method: 'DELETE',
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete feedback question.');
    }
  };

  const handleMoveQuestion = async (index: number, dir: -1 | 1) => {
    if (!selectedForm) return;
    const list = [...selectedForm.questions];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    setError(null);
    try {
      await adminAuthService.request(
        `/api/v1/admin/feedback/forms/${selectedForm.id}/reorder`,
        {
          method: 'POST',
          body: JSON.stringify({ questionIds: list.map((q) => q.id) }),
        },
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reorder questions.');
    }
  };

  return (
    <div className="space-y-6 text-left">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-indigo-600" />
            <span>Course Feedback Management</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Create course-specific feedback forms, configure star ratings &amp; required
            questions, publish to enrolled learners, and analyse responses.
          </p>
        </div>

        <button
          type="button"
          disabled={!useBackend || coursesLoading || !!coursesError || !courses.length}
          onClick={() => {
            setError(null);
            setEditingForm({
              courseId: courses[0]?.id || '',
              title: '',
              description: '',
              instructions: '',
              allowResubmission: false,
              isAnonymous: false,
            });
            setFormModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          New Feedback Form
        </button>
      </div>

      {useBackend && coursesLoading && <p role="status" className="text-sm text-slate-300">Loading courses for feedback forms...</p>}
      {coursesError && (
        <div className="space-y-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
          <p role="alert">{coursesError}</p>
          <button type="button" className="rounded-lg border border-rose-300 px-3 py-1.5" onClick={() => {
            setCoursesLoading(true);
            setCoursesError('');
            setCatalogueRevision(value => value + 1);
          }}>Retry loading courses</button>
        </div>
      )}
      {useBackend && !coursesLoading && !coursesError && !courses.length && (
        <p className="text-sm text-slate-300">Create a course in Courses LMS before creating a feedback form.</p>
      )}

      {!useBackend && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Backend API is not configured (`VITE_API_BASE_URL` missing). Connect PostgreSQL
          backend to create and publish live course feedback forms.
        </div>
      )}

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Feedback Forms List */}
        <div className="lg:col-span-4 space-y-3">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2.5">
            <h2 className="text-sm font-bold text-slate-900">
              Course Feedback Forms ({forms.length})
            </h2>
            {forms.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No feedback forms yet. Click &ldquo;New Feedback Form&rdquo; to create one.
              </div>
            ) : (
              forms.map((form) => (
                <button
                  key={form.id}
                  type="button"
                  onClick={() => setSelectedFormId(form.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                    form.id === selectedFormId
                      ? 'border-indigo-500 bg-indigo-50/70'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900">
                      {form.title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        form.status === 'published'
                          ? 'bg-emerald-100 text-emerald-800'
                          : form.status === 'closed'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {form.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1">{form.courseTitle}</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {form.questions.length} questions · {form.submissionsCount} responses
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right: Selected Form Builder or Analytics */}
        <div className="lg:col-span-8">
          {selectedForm ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{selectedForm.title}</h2>
                  <div className="text-xs text-slate-600">
                    Course: <strong>{selectedForm.courseTitle}</strong> · Status:{' '}
                    <strong className="uppercase">{selectedForm.status}</strong>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingForm({ ...selectedForm });
                      setFormModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Edit Form
                  </button>
                  {selectedForm.status !== 'published' ? (
                    <button
                      type="button"
                      onClick={() => void handlePublishForm(selectedForm.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Publish
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleCloseForm(selectedForm.id)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold hover:bg-rose-100"
                    >
                      Close Form
                    </button>
                  )}
                </div>
              </div>

              {/* Builder vs Responses Tabs */}
              <div className="flex gap-2 border-b border-slate-100 pb-3">
                <button
                  type="button"
                  onClick={() => setSubTab('builder')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
                    subTab === 'builder'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  Questions ({selectedForm.questions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('analytics')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
                    subTab === 'analytics'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  Responses &amp; Analytics ({selectedForm.submissionsCount})
                </button>
              </div>

              {subTab === 'builder' ? (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQ({
                          questionType: 'star_rating',
                          questionText: '',
                          isRequired: true,
                          optionsText: 'Option 1\nOption 2',
                          ratingLabels: { ...DEFAULT_RATING_LABELS },
                        });
                        setQModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Question
                    </button>
                  </div>

                  {selectedForm.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-500">
                            Q{q.sequenceOrder}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[11px] font-semibold uppercase">
                            {q.questionType.replace('_', ' ')}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              q.isRequired
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {q.isRequired ? 'Required' : 'Optional'}
                          </span>
                        </div>
                        <div className="text-sm font-medium text-slate-900">
                          {q.questionText}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleMoveQuestion(idx, -1)}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMoveQuestion(idx, 1)}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQ({
                              id: q.id,
                              questionType: q.questionType,
                              questionText: q.questionText,
                              isRequired: q.isRequired,
                              optionsText: (q.options || []).join('\n'),
                              ratingLabels: q.ratingLabels || { ...DEFAULT_RATING_LABELS },
                            });
                            setQModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600"
                          title="Edit"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteQuestion(q.id)}
                          className="p-1.5 rounded-lg border border-rose-200 bg-white text-rose-600"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : analytics ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: 'Eligible Learners', val: analytics.eligibleStudentsCount },
                      { label: 'Responses Received', val: analytics.responsesReceivedCount },
                      { label: 'Pending Responses', val: analytics.pendingResponsesCount },
                      { label: 'Completion Rate', val: `${analytics.completionPercentage}%` },
                    ].map((s) => (
                      <div
                        key={s.label}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200"
                      >
                        <div className="text-[11px] font-semibold text-slate-500">
                          {s.label}
                        </div>
                        <div className="text-lg font-bold text-slate-900 mt-0.5">{s.val}</div>
                      </div>
                    ))}
                  </div>

                  {analytics.ratingAverages.length > 0 && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <h3 className="text-xs font-bold uppercase text-slate-600">
                        Average Star Ratings
                      </h3>
                      {analytics.ratingAverages.map((ra) => (
                        <div
                          key={ra.questionId}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="text-slate-800">{ra.questionText}</span>
                          <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            {ra.averageRating !== null ? `${ra.averageRating} / 5` : 'No ratings'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <select
                      value={questionFilter}
                      onChange={(e) => setQuestionFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="">All Questions</option>
                      {selectedForm.questions.map((q) => (
                        <option key={q.id} value={q.id}>
                          Q{q.sequenceOrder}: {q.questionText.slice(0, 45)}
                        </option>
                      ))}
                    </select>
                    <select
                      value={ratingFilter}
                      onChange={(e) => setRatingFilter(e.target.value)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
                    >
                      <option value="">All Star Ratings</option>
                      {[5, 4, 3, 2, 1].map((r) => (
                        <option key={r} value={String(r)}>
                          {r} Stars
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-3">
                    {analytics.submissions.map((sub) => (
                      <div
                        key={sub.submissionId}
                        className="p-4 rounded-xl border border-slate-200 bg-white space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900">
                            {sub.studentName}{' '}
                            {sub.studentEmail && (
                              <span className="font-normal text-slate-500">
                                ({sub.studentEmail})
                              </span>
                            )}
                          </span>
                          <span className="text-slate-500">
                            {new Date(sub.submittedAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs">
                          {sub.answers.map((a) => (
                            <div key={a.questionId}>
                              <span className="font-semibold text-slate-700">
                                {a.questionText}:{' '}
                              </span>
                              <span className="text-slate-900">
                                {a.ratingValue !== null && a.ratingValue !== undefined
                                  ? `${a.ratingValue}/5 Stars`
                                  : a.choiceValue ||
                                    a.textValue ||
                                    (a.booleanValue !== null && a.booleanValue !== undefined
                                      ? a.booleanValue
                                        ? 'Yes'
                                        : 'No'
                                      : '—')}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-slate-500">
                  Loading analytics...
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              Select or create a Course Feedback Form.
            </div>
          )}
        </div>
      </div>

      {/* Create/Edit Form Modal */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingForm.id ? 'Edit Feedback Form' : 'Create Course Feedback Form'}
              </h3>
              <button
                type="button"
                onClick={() => setFormModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveForm} className="space-y-3 text-sm text-slate-900">
              {error && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-rose-700">{error}</p>}
              {!editingForm.id && (
                <div>
                  <label htmlFor="feedback-form-course" className="block text-xs font-semibold text-slate-700 mb-1">
                    Course *
                  </label>
                  <select id="feedback-form-course"
                    required
                    value={editingForm.courseId || ''}
                    onChange={(e) =>
                      setEditingForm({ ...editingForm, courseId: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="">Select Course</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="feedback-form-title" className="block text-xs font-semibold text-slate-700 mb-1">
                  Form Title *
                </label>
                <input id="feedback-form-title"
                  required
                  type="text"
                  value={editingForm.title || ''}
                  onChange={(e) =>
                    setEditingForm({ ...editingForm, title: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Instructions / Description
                </label>
                <textarea
                  rows={2}
                  value={editingForm.instructions || editingForm.description || ''}
                  onChange={(e) =>
                    setEditingForm({
                      ...editingForm,
                      instructions: e.target.value,
                      description: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <div className="flex items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingForm.allowResubmission)}
                    onChange={(e) =>
                      setEditingForm({
                        ...editingForm,
                        allowResubmission: e.target.checked,
                      })
                    }
                  />
                  Allow resubmission
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingForm.isAnonymous)}
                    onChange={(e) =>
                      setEditingForm({ ...editingForm, isAnonymous: e.target.checked })
                    }
                  />
                  Anonymous responses
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                >
                  Save Draft Form
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add/Edit Question Modal */}
      {qModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editingQ.id ? 'Edit Question' : 'Add Feedback Question'}
              </h3>
              <button
                type="button"
                onClick={() => setQModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveQuestion} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Question Type
                  </label>
                  <select
                    value={editingQ.questionType}
                    onChange={(e) =>
                      setEditingQ({
                        ...editingQ,
                        questionType: e.target.value as QuestionType,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="star_rating">Star Rating (1–5)</option>
                    <option value="text">Text Feedback</option>
                    <option value="multiple_choice">Multiple Choice</option>
                    <option value="yes_no">Yes / No</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingQ.isRequired}
                      onChange={(e) =>
                        setEditingQ({ ...editingQ, isRequired: e.target.checked })
                      }
                    />
                    Required Question
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Question Prompt *
                </label>
                <input
                  required
                  type="text"
                  value={editingQ.questionText}
                  onChange={(e) =>
                    setEditingQ({ ...editingQ, questionText: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              {editingQ.questionType === 'multiple_choice' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Options (one per line)
                  </label>
                  <textarea
                    rows={4}
                    value={editingQ.optionsText}
                    onChange={(e) =>
                      setEditingQ({ ...editingQ, optionsText: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              )}

              {editingQ.questionType === 'star_rating' && (
                <div className="space-y-1.5">
                  <label className="block font-semibold text-slate-700">
                    Star Rating Labels (1–5)
                  </label>
                  {['1', '2', '3', '4', '5'].map((k) => (
                    <div key={k} className="flex items-center gap-2">
                      <span className="w-12 font-semibold text-slate-600">{k} ★</span>
                      <input
                        type="text"
                        value={editingQ.ratingLabels[k] || ''}
                        onChange={(e) =>
                          setEditingQ({
                            ...editingQ,
                            ratingLabels: {
                              ...editingQ.ratingLabels,
                              [k]: e.target.value,
                            },
                          })
                        }
                        className="flex-1 px-2.5 py-1 rounded-lg border border-slate-200"
                      />
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setQModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold"
                >
                  Save Question
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Form Preview Modal */}
      {previewOpen && selectedForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase text-indigo-600">
                  Student View Preview
                </span>
                <h3 className="text-lg font-bold text-slate-900">{selectedForm.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {selectedForm.instructions && (
              <p className="text-xs text-slate-600">{selectedForm.instructions}</p>
            )}
            <div className="space-y-3">
              {selectedForm.questions.map((q) => (
                <div
                  key={q.id}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
                >
                  <div className="text-xs font-semibold text-slate-900">
                    {q.sequenceOrder}. {q.questionText}{' '}
                    {q.isRequired && <span className="text-rose-600">*</span>}
                  </div>
                  <div className="text-[11px] text-slate-500 uppercase">
                    {q.questionType.replace('_', ' ')}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
