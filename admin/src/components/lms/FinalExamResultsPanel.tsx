import { WrittenExams, ResultActions } from './WrittenExams';
import React, { useEffect, useMemo, useState } from 'react';
import { Edit3, FileText, Plus, Send, X } from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';

interface TeacherRemark {
  id: string;
  remarkText: string;
  positiveFeedback?: string | null;
  areasForImprovement?: string | null;
  generalComments?: string | null;
  status: 'draft' | 'published';
  authorName?: string | null;
  publishedAt?: string | null;
}

interface FinalExamResult {
  released: boolean;
  registrationId?: string;
  id: string;
  examName: string;
  subjectCode: string;
  subjectName: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  marksObtained: number;
  maxMarks: number;
  percentage: number;
  grade: string;
  resultStatus: string;
  evaluatedDate: string;
  teacherRemark?: TeacherRemark | null;
}

interface StudentUserOption {
  id: string;
  fullName: string;
  email: string;
}

export const FinalExamResultsPanel: React.FC = () => {
  const useBackend = adminAuthService.isBackendConfigured();

  const [results, setResults] = useState<FinalExamResult[]>([]);
  const [students, setStudents] = useState<StudentUserOption[]>([]);
  const [examFilter, setExamFilter] = useState<string>('all');
  const [studentFilter, setStudentFilter] = useState<string>('all');
  const [error, setError] = useState<string | null>(null);

  // Remark modal
  const [remarkTarget, setRemarkTarget] = useState<FinalExamResult | null>(null);
  const [remarkText, setRemarkText] = useState('');
  const [positiveFeedback, setPositiveFeedback] = useState('');
  const [areasForImprovement, setAreasForImprovement] = useState('');
  const [generalComments, setGeneralComments] = useState('');
  const [savingRemark, setSavingRemark] = useState(false);

  // Add Examination Result modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newExamName, setNewExamName] = useState('');
  const [newSubjectCode, setNewSubjectCode] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newStudentId, setNewStudentId] = useState('');
  const [newMarks, setNewMarks] = useState('');
  const [newMaxMarks, setNewMaxMarks] = useState(100);
  const [newGrade, setNewGrade] = useState('');

  const loadResults = async () => {
    if (!useBackend) return;
    setError(null);
    try {
      const resList = await adminAuthService.request<FinalExamResult[]>('/api/v1/admin/assessments/final-results');
      setResults(resList);
      const options: StudentUserOption[] = [];
      for (let page = 1; ; page++) {
        const batch = await adminAuthService.request<{ items: StudentUserOption[]; total: number }>(
          '/api/v1/admin/users?role=student&page_size=100&page=' + page);
        options.push(...batch.items);
        if (!batch.items.length || options.length >= batch.total) break;
      }
      setStudents(options);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load final examination results.',
      );
    }
  };

  useEffect(() => {
    void loadResults();
  }, [useBackend]);

  const uniqueExams = useMemo(
    () => Array.from(new Set(results.map((r) => r.examName))),
    [results],
  );

  const uniqueStudents = useMemo(() => {
    const map = new Map<string, string>();
    results.forEach((r) => map.set(r.studentId, r.studentName));
    return Array.from(map.entries());
  }, [results]);

  const filteredResults = results.filter((r) => {
    if (examFilter !== 'all' && r.examName !== examFilter) return false;
    if (studentFilter !== 'all' && r.studentId !== studentFilter) return false;
    return true;
  });

  const openRemarkModal = (res: FinalExamResult) => {
    setRemarkTarget(res);
    setRemarkText(res.teacherRemark?.remarkText || '');
    setPositiveFeedback(res.teacherRemark?.positiveFeedback || '');
    setAreasForImprovement(res.teacherRemark?.areasForImprovement || '');
    setGeneralComments(res.teacherRemark?.generalComments || '');
  };

  const handleSaveRemark = async (status: 'draft' | 'published') => {
    if (!remarkTarget || !remarkText.trim()) return;
    setSavingRemark(true);
    setError(null);
    try {
      await adminAuthService.request(
        `/api/v1/admin/assessments/final-results/${remarkTarget.id}/remark`,
        {
          method: 'PUT',
          body: JSON.stringify({
            remarkText: remarkText.trim(),
            positiveFeedback: positiveFeedback.trim() || undefined,
            areasForImprovement: areasForImprovement.trim() || undefined,
            generalComments: generalComments.trim() || undefined,
            status,
          }),
        },
      );
      await loadResults();
      setRemarkTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save teacher remark.');
    } finally {
      setSavingRemark(false);
    }
  };

  const handleCreateResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStudentId || !newSubjectCode.trim() || !newSubjectName.trim()) return;
    setError(null);
    try {
      await adminAuthService.request('/api/v1/admin/assessments/final-results', {
        method: 'POST',
        body: JSON.stringify({
          examName: newExamName.trim(),
          subjectCode: newSubjectCode.trim(),
          subjectName: newSubjectName.trim(),
          studentId: newStudentId,
          marksObtained: Number(newMarks),
          maxMarks: Number(newMaxMarks),
          grade: newGrade.trim() || 'Pass',
          resultStatus: 'Published', released: false,
        }),
      });
      await loadResults();
      setCreateOpen(false);
      setNewSubjectCode('');
      setNewSubjectName('');
      setNewMarks('');
      setNewGrade('');
      setNewStudentId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create examination result.');
    }
  };

  return (
    <div className="space-y-4">
      {useBackend && <WrittenExams refresh={loadResults} />}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Final Examination Results &amp; Teacher Remarks
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Manage student final examination results and add draft or published teacher
              remarks visible in Student Portal → Exam Portal → Examination Results.
            </p>
          </div>
          {useBackend && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              Add individual result (draft)
            </button>
          )}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="all">All Examinations</option>
            {uniqueExams.map((ex) => (
              <option key={ex} value={ex}>
                {ex}
              </option>
            ))}
          </select>
          <select
            value={studentFilter}
            onChange={(e) => setStudentFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
          >
            <option value="all">All Students</option>
            {uniqueStudents.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>

        {filteredResults.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
            <FileText className="w-8 h-8 text-slate-400 mx-auto" />
            <div className="text-sm font-bold text-slate-800">
              No Final Examination Results Recorded Yet
            </div>
            <p className="text-xs text-slate-600 max-w-lg mx-auto">
              Use &ldquo;Add Exam Result&rdquo; to record a student&apos;s examination result
              and attach draft or published teacher remarks.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Examination &amp; Subject</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Score &amp; Grade</th>
                  <th className="py-3 px-4">Teacher Remark</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredResults.map((res) => (
                  <tr key={res.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">
                        {res.subjectCode}: {res.subjectName}
                      </div>
                      <div className="text-xs text-slate-500">{res.examName}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{res.studentName}</div>
                      <div className="text-xs text-slate-500">{res.studentEmail}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">
                        {res.marksObtained} / {res.maxMarks} ({res.percentage}%)
                      </div>
                      <div className="text-xs text-emerald-700 font-semibold">
                        Grade: {res.grade}
                      </div>
                      {useBackend && <ResultActions row={res} refresh={loadResults} />}
                    </td>
                    <td className="py-3 px-4">
                      {res.teacherRemark ? (
                        <div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              res.teacherRemark.status === 'published'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {res.teacherRemark.status}
                          </span>
                          <div className="text-xs text-slate-600 mt-1 line-clamp-1">
                            {res.teacherRemark.remarkText}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No remark yet</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openRemarkModal(res)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {res.teacherRemark ? 'Edit Remark' : 'Add Remark'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit Teacher Remark Modal */}
      {remarkTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Teacher Remarks — {remarkTarget.studentName}
                </h3>
                <p className="text-xs text-slate-500">
                  {remarkTarget.examName} · {remarkTarget.subjectCode}:{' '}
                  {remarkTarget.subjectName} ({remarkTarget.marksObtained}/
                  {remarkTarget.maxMarks})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRemarkTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Written Teacher Remarks *
                </label>
                <textarea
                  rows={3}
                  required
                  value={remarkText}
                  onChange={(e) => setRemarkText(e.target.value)}
                  placeholder="Overall academic evaluation and examination performance remarks..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Positive Feedback (Optional)
                </label>
                <textarea
                  rows={2}
                  value={positiveFeedback}
                  onChange={(e) => setPositiveFeedback(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Areas for Improvement (Optional)
                </label>
                <textarea
                  rows={2}
                  value={areasForImprovement}
                  onChange={(e) => setAreasForImprovement(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  General Academic Comments (Optional)
                </label>
                <textarea
                  rows={2}
                  value={generalComments}
                  onChange={(e) => setGeneralComments(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRemarkTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingRemark || !remarkText.trim()}
                onClick={() => void handleSaveRemark('draft')}
                className="px-4 py-2 rounded-xl bg-amber-100 text-amber-900 border border-amber-200 text-xs font-semibold disabled:opacity-50"
              >
                Save as Draft
              </button>
              <button
                type="button"
                disabled={savingRemark || !remarkText.trim()}
                onClick={() => void handleSaveRemark('published')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Publish Remark
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Exam Result Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">
                Add Final Examination Result
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {error && <p role="alert" className="text-rose-500">{error}</p>}
            <form onSubmit={handleCreateResult} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Student *
                </label>
                <select
                  required
                  value={newStudentId}
                  onChange={(e) => setNewStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                >
                  <option value="">Select Student</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.email})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Examination Name *
                </label>
                <input
                  required
                  type="text"
                  value={newExamName}
                  onChange={(e) => setNewExamName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Subject Code *
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="MSW-101"
                    value={newSubjectCode}
                    onChange={(e) => setNewSubjectCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Subject Name *
                  </label>
                  <input
                    required
                    type="text"
                    placeholder="Foundations of Social Work"
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Marks</label>
                  <input
                    type="number"
                    min={0}
                    required max={newMaxMarks} value={newMarks}
                    onChange={(e) => setNewMarks(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Max Marks
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={newMaxMarks}
                    onChange={(e) => setNewMaxMarks(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Grade</label>
                  <input
                    type="text"
                    required value={newGrade}
                    onChange={(e) => setNewGrade(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold"
                >
                  Save draft
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
