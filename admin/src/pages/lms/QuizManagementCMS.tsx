import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  HelpCircle,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { QuizItem, QuizQuestion } from '../../../../src/types/student';
import {
  addQuestionToQuiz,
  deleteQuestionFromQuiz,
  importQuestionsToQuiz,
  loadQuizzes,
  updateQuestionInQuiz,
} from '../../../../src/services/quizStore';

interface ParsedUploadRow {
  rowNumber: number;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  errors: string[];
  isValid: boolean;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;

function parseCorrectAnswer(raw: string, options: [string, string, string, string]): number {
  const normalized = raw.trim().toUpperCase();
  if (normalized === 'A' || normalized === '1' || normalized === '0') return 0;
  if (normalized === 'B' || normalized === '2') return 1;
  if (normalized === 'C' || normalized === '3') return 2;
  if (normalized === 'D' || normalized === '4') return 3;

  const exactIdx = options.findIndex(
    (opt) => opt.trim().toLowerCase() === raw.trim().toLowerCase()
  );
  return exactIdx;
}

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
}

export const QuizManagementCMS: React.FC = () => {
  const [quizzes, setQuizzes] = useState<QuizItem[]>(() => loadQuizzes());
  const [selectedQuizId, setSelectedQuizId] = useState<string>(() => loadQuizzes()[0]?.id || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Upload preview state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadFileName, setUploadFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ParsedUploadRow[] | null>(null);
  const [uploadTargetQuizId, setUploadTargetQuizId] = useState<string>(selectedQuizId);

  // Add / Edit modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [formQuizId, setFormQuizId] = useState<string>(selectedQuizId);
  const [formQuestion, setFormQuestion] = useState('');
  const [formOptions, setFormOptions] = useState<[string, string, string, string]>(['', '', '', '']);
  const [formCorrectIndex, setFormCorrectIndex] = useState<number>(0);
  const [formExplanation, setFormExplanation] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const selectedQuiz = useMemo(
    () => quizzes.find((q) => q.id === selectedQuizId) || quizzes[0],
    [quizzes, selectedQuizId]
  );

  const filteredQuestions = useMemo(() => {
    if (!selectedQuiz) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return selectedQuiz.questions;
    return selectedQuiz.questions.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.options.some((opt) => opt.toLowerCase().includes(q)) ||
        item.explanation.toLowerCase().includes(q)
    );
  }, [selectedQuiz, searchQuery]);

  const handleDownloadTemplate = () => {
    const headers = [
      'question',
      'option_a',
      'option_b',
      'option_c',
      'option_d',
      'correct_answer',
      'explanation',
    ];
    const sampleRow = [
      '"Which principle emphasizes treating each client as a unique individual?"',
      '"Individualization"',
      '"Transference"',
      '"Sublimation"',
      '"Confidentiality"',
      '"A"',
      '"Individualization recognizes each client\'s unique qualities."',
    ];
    const csvContent = `${headers.join(',')}\n${sampleRow.join(',')}\n`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'quiz_questions_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setStatusBanner(null);
    setUploadFileName(file.name);
    setUploadTargetQuizId(selectedQuiz?.id || quizzes[0]?.id || '');

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setStatusBanner({ type: 'error', message: 'The uploaded file contains no sheets.' });
        return;
      }

      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

      if (rawRows.length === 0) {
        setStatusBanner({ type: 'error', message: 'The uploaded file has no data rows.' });
        return;
      }

      const validated: ParsedUploadRow[] = rawRows.map((row, idx) => {
        const normalizedMap: Record<string, string> = {};
        Object.entries(row).forEach(([k, v]) => {
          normalizedMap[normalizeHeader(k)] = String(v ?? '').trim();
        });

        const question = normalizedMap['question'] || normalizedMap['question_text'] || '';
        const optA = normalizedMap['option_a'] || normalizedMap['a'] || '';
        const optB = normalizedMap['option_b'] || normalizedMap['b'] || '';
        const optC = normalizedMap['option_c'] || normalizedMap['c'] || '';
        const optD = normalizedMap['option_d'] || normalizedMap['d'] || '';
        const rawCorrect =
          normalizedMap['correct_answer'] ||
          normalizedMap['correct'] ||
          normalizedMap['answer'] ||
          '';
        const explanation = normalizedMap['explanation'] || '';

        const options: [string, string, string, string] = [optA, optB, optC, optD];
        const errors: string[] = [];

        if (!question) errors.push('Missing question text');
        if (!optA) errors.push('Missing Option A');
        if (!optB) errors.push('Missing Option B');
        if (!optC) errors.push('Missing Option C');
        if (!optD) errors.push('Missing Option D');

        const correctIndex = parseCorrectAnswer(rawCorrect, options);
        if (correctIndex < 0 || correctIndex > 3) {
          errors.push('Invalid correct answer (use A, B, C, or D)');
        }

        return {
          rowNumber: idx + 2,
          question,
          options,
          correctIndex: correctIndex >= 0 ? correctIndex : 0,
          explanation,
          errors,
          isValid: errors.length === 0,
        };
      });

      setParsedRows(validated);
    } catch {
      setStatusBanner({
        type: 'error',
        message: 'Failed to parse file. Please upload a valid .csv, .xlsx, or .xls file.',
      });
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmUpload = () => {
    if (!parsedRows || !uploadTargetQuizId) return;
    const validRows = parsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      setStatusBanner({
        type: 'error',
        message: 'No valid questions to import. Please fix the errors and re-upload.',
      });
      return;
    }

    const newQuestions: QuizQuestion[] = validRows.map((row, index) => ({
      id: `q_imp_${Date.now()}_${index}`,
      question: row.question,
      options: row.options,
      correctIndex: row.correctIndex,
      explanation: row.explanation || 'No explanation provided.',
    }));

    const updated = importQuestionsToQuiz(uploadTargetQuizId, newQuestions);
    setQuizzes(updated);
    setSelectedQuizId(uploadTargetQuizId);
    setParsedRows(null);
    setUploadFileName('');
    setStatusBanner({
      type: 'success',
      message: `Successfully imported ${newQuestions.length} question${
        newQuestions.length === 1 ? '' : 's'
      } into "${updated.find((q) => q.id === uploadTargetQuizId)?.title || 'Quiz'}".`,
    });
  };

  const openAddModal = () => {
    setEditingQuestionId(null);
    setFormQuizId(selectedQuiz?.id || quizzes[0]?.id || '');
    setFormQuestion('');
    setFormOptions(['', '', '', '']);
    setFormCorrectIndex(0);
    setFormExplanation('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (q: QuizQuestion) => {
    setEditingQuestionId(q.id);
    setFormQuizId(selectedQuiz?.id || '');
    setFormQuestion(q.question);
    setFormOptions([
      q.options[0] || '',
      q.options[1] || '',
      q.options[2] || '',
      q.options[3] || '',
    ]);
    setFormCorrectIndex(q.correctIndex);
    setFormExplanation(q.explanation || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formQuizId) {
      setFormError('Please select a target quiz.');
      return;
    }
    if (!formQuestion.trim()) {
      setFormError('Question text is required.');
      return;
    }
    if (formOptions.some((opt) => !opt.trim())) {
      setFormError('All four answer options (A, B, C, D) are required.');
      return;
    }

    const questionPayload: QuizQuestion = {
      id: editingQuestionId || `q_${Date.now()}`,
      question: formQuestion.trim(),
      options: formOptions.map((o) => o.trim()),
      correctIndex: formCorrectIndex,
      explanation: formExplanation.trim() || 'No explanation provided.',
    };

    const updated = editingQuestionId
      ? updateQuestionInQuiz(formQuizId, questionPayload)
      : addQuestionToQuiz(formQuizId, questionPayload);

    setQuizzes(updated);
    setSelectedQuizId(formQuizId);
    setIsModalOpen(false);
    setStatusBanner({
      type: 'success',
      message: editingQuestionId ? 'Question updated successfully.' : 'Question added successfully.',
    });
  };

  const handleDeleteQuestion = (questionId: string) => {
    if (!selectedQuiz) return;
    const updated = deleteQuestionFromQuiz(selectedQuiz.id, questionId);
    setQuizzes(updated);
    setStatusBanner({
      type: 'success',
      message: 'Question deleted from quiz.',
    });
  };

  const validUploadCount = parsedRows ? parsedRows.filter((r) => r.isValid).length : 0;
  const invalidUploadCount = parsedRows ? parsedRows.filter((r) => !r.isValid).length : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-[#0c1420] border border-slate-800 rounded-2xl p-5">
        <div>
          <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
            <HelpCircle className="w-4 h-4" />
            <span>LMS Administration • Quiz Question Bank</span>
          </div>
          <h1 className="text-xl font-bold text-white mt-1">Quiz Management</h1>
          <p className="text-xs text-slate-400 mt-1">
            Upload CSV/Excel question sheets or manually manage questions for student evaluation quizzes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900/70 text-slate-200 hover:bg-slate-800 text-xs font-semibold cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4 text-slate-400" />
            <span>Download Sample Template</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-xs font-semibold cursor-pointer transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Questions</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Question</span>
          </button>
        </div>
      </div>

      {/* Status Banner */}
      {statusBanner && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium ${
            statusBanner.type === 'success'
              ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-300'
              : 'bg-rose-950/50 border-rose-700/60 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusBanner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{statusBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Upload Preview Panel */}
      {parsedRows && (
        <div className="bg-[#0c1420] border border-amber-500/30 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2 text-amber-400 text-xs font-bold">
                <FileSpreadsheet className="w-4 h-4" />
                <span>Upload Preview: {uploadFileName}</span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {validUploadCount} valid row{validUploadCount === 1 ? '' : 's'} •{' '}
                <span className={invalidUploadCount > 0 ? 'text-rose-400 font-semibold' : ''}>
                  {invalidUploadCount} invalid row{invalidUploadCount === 1 ? '' : 's'}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={uploadTargetQuizId}
                onChange={(e) => setUploadTargetQuizId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
              >
                {quizzes.map((quiz) => (
                  <option key={quiz.id} value={quiz.id}>
                    {quiz.subjectCode} — {quiz.title}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setParsedRows(null);
                  setUploadFileName('');
                }}
                className="px-3 py-2 rounded-xl border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleConfirmUpload}
                disabled={validUploadCount === 0}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Confirm Import ({validUploadCount})
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3">Row</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Question</th>
                  <th className="py-2 pr-3">Options (A–D)</th>
                  <th className="py-2 pr-3">Answer</th>
                  <th className="py-2">Validation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {parsedRows.map((row) => (
                  <tr key={row.rowNumber} className="align-top">
                    <td className="py-2.5 pr-3 font-mono text-slate-400">#{row.rowNumber}</td>
                    <td className="py-2.5 pr-3">
                      {row.isValid ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-semibold">
                          Valid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/30 font-semibold">
                          Invalid
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-200 max-w-xs">{row.question || '—'}</td>
                    <td className="py-2.5 pr-3 text-slate-400 space-y-0.5">
                      {row.options.map((opt, i) => (
                        <div key={i}>
                          <span className="font-mono text-slate-500">{OPTION_LABELS[i]}:</span>{' '}
                          {opt || '—'}
                        </div>
                      ))}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-bold text-amber-400">
                      {row.isValid ? OPTION_LABELS[row.correctIndex] : '—'}
                    </td>
                    <td className="py-2.5 text-rose-400">
                      {row.errors.length > 0 ? row.errors.join('; ') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Quiz Selector & Search */}
      <div className="bg-[#0c1420] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Assigned Course / Quiz
            </label>
            <select
              value={selectedQuiz?.id || ''}
              onChange={(e) => setSelectedQuizId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
            >
              {quizzes.map((quiz) => (
                <option key={quiz.id} value={quiz.id}>
                  {quiz.subjectCode} • {quiz.title} ({quiz.questions.length} questions)
                </option>
              ))}
            </select>
          </div>

          <div className="w-full md:w-72">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Search Questions
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search question, option, explanation..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        </div>

        {/* Questions List */}
        {selectedQuiz && (
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>
                Showing <strong className="text-slate-200">{filteredQuestions.length}</strong> of{' '}
                <strong className="text-slate-200">{selectedQuiz.questions.length}</strong>{' '}
                questions
              </span>
              <span>
                Time Limit: {selectedQuiz.timeLimitMinutes} mins • Passing:{' '}
                {selectedQuiz.passingPercentage}%
              </span>
            </div>

            {filteredQuestions.length === 0 ? (
              <div className="text-center py-10 border border-dashed border-slate-800 rounded-xl text-xs text-slate-400">
                No questions found. Click "Add Question" or "Upload Questions" to populate this quiz.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition-colors space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <span className="text-[11px] font-mono font-bold text-amber-400">
                          Question {idx + 1}
                        </span>
                        <p className="text-sm font-medium text-slate-100">{q.question}</p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(q)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800 cursor-pointer"
                          title="Edit question"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 cursor-pointer"
                          title="Delete question"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const isCorrect = optIdx === q.correctIndex;
                        return (
                          <div
                            key={optIdx}
                            className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 ${
                              isCorrect
                                ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-300 font-semibold'
                                : 'bg-slate-950/50 border-slate-800 text-slate-300'
                            }`}
                          >
                            <span className="font-mono font-bold">
                              {OPTION_LABELS[optIdx]}.
                            </span>
                            <span>{opt}</span>
                          </div>
                        );
                      })}
                    </div>

                    {q.explanation && (
                      <p className="text-xs text-slate-400 bg-slate-950/40 px-3 py-2 rounded-lg border border-slate-800/80">
                        <strong className="text-slate-300">Explanation:</strong> {q.explanation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Question Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-xl bg-[#0c1420] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                {editingQuestionId ? 'Edit Quiz Question' : 'Add New Quiz Question'}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuestion} className="p-5 space-y-4">
              {formError && (
                <div className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-700/60 text-xs text-rose-300">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Assign to Quiz
                </label>
                <select
                  value={formQuizId}
                  onChange={(e) => setFormQuizId(e.target.value)}
                  disabled={!!editingQuestionId}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 disabled:opacity-60"
                >
                  {quizzes.map((quiz) => (
                    <option key={quiz.id} value={quiz.id}>
                      {quiz.subjectCode} — {quiz.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Question Text
                </label>
                <textarea
                  rows={3}
                  value={formQuestion}
                  onChange={(e) => setFormQuestion(e.target.value)}
                  placeholder="Enter the question..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {OPTION_LABELS.map((label, idx) => (
                  <div key={label}>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Option {label}
                    </label>
                    <input
                      type="text"
                      value={formOptions[idx]}
                      onChange={(e) => {
                        const next: [string, string, string, string] = [...formOptions] as [
                          string,
                          string,
                          string,
                          string,
                        ];
                        next[idx] = e.target.value;
                        setFormOptions(next);
                      }}
                      placeholder={`Option ${label}`}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Correct Answer
                </label>
                <select
                  value={formCorrectIndex}
                  onChange={(e) => setFormCorrectIndex(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                >
                  {OPTION_LABELS.map((label, idx) => (
                    <option key={label} value={idx}>
                      Option {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Explanation (Optional)
                </label>
                <textarea
                  rows={2}
                  value={formExplanation}
                  onChange={(e) => setFormExplanation(e.target.value)}
                  placeholder="Explain why the correct answer is right..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  {editingQuestionId ? 'Save Changes' : 'Add Question'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
