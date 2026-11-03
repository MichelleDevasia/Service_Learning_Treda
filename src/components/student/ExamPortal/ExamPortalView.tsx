import React, { useState } from 'react';
import {
  FileCheck2,
  Calendar,
  Clock,
  MapPin,
  Eye,
  FileText,
  X,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  SCHEDULED_EXAMINATIONS,
  STUDENT_QUIZZES,
  STUDENT_EXAM_RESULTS,
} from '../../../data/studentData';
import { QuizRunner } from './QuizRunner';
import { useStudentPortal } from '../../../context/StudentPortalContext';
import type { QuizItem, ExamResultRecord } from '../../../types/student';

export const ExamPortalView: React.FC = () => {
  const { quizSubmissions } = useStudentPortal();

  const [activeTab, setActiveTab] = useState<'exams' | 'quizzes' | 'results'>('exams');
  const [activeQuiz, setActiveQuiz] = useState<QuizItem | null>(null);
  const [viewingResult, setViewingResult] = useState<ExamResultRecord | null>(null);
  const [viewingHallTicket, setViewingHallTicket] = useState(false);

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
                Academic Examination & Assessment Portal
              </h1>
              <p className="text-xs text-slate-400">
                Official evaluations, continuous assessment quizzes, and university semester scorecards.
              </p>
            </div>
          </div>
        </div>

        {/* 3 Main Sections Tab Navigation */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 self-start md:self-auto">
          {[
            { id: 'exams', label: 'A. Examinations' },
            { id: 'quizzes', label: 'B. Quizzes' },
            { id: 'results', label: 'C. Examination Results' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as 'exams' | 'quizzes' | 'results')}
              className={`px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION A: EXAMINATIONS */}
      {activeTab === 'exams' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Scheduled University Examinations
            </span>
            <button
              onClick={() => setViewingHallTicket(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-emerald-500 text-emerald-400 text-xs font-semibold cursor-pointer transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>View Examination Hall Ticket</span>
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
                    {exam.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-300">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Date: <strong className="text-white">{exam.date}</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Timing: <strong className="text-white">{exam.time}</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-blue-400 shrink-0" />
                    <span className="truncate">{exam.venue}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/80">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Candidate Instructions & Regulatory Guidelines:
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

      {/* SECTION B: QUIZZES */}
      {activeTab === 'quizzes' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Interactive Academic Quizzes
              </span>
              <p className="text-xs text-slate-400">
                Practice multiple-choice evaluations with automated immediate scoring and clinical rationale.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {STUDENT_QUIZZES.map((quiz) => {
              const previousAttempt = quizSubmissions[quiz.id];

              return (
                <div
                  key={quiz.id}
                  className="p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        {quiz.subjectCode}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {quiz.questions.length} MCQs • {quiz.timeLimitMinutes} Mins
                      </span>
                    </div>

                    <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                      {quiz.title}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Evaluates understanding of core theoretical foundations and diagnostic competencies.
                    </p>
                  </div>

                  {previousAttempt ? (
                    <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-center justify-between">
                      <div>
                        <span className="text-slate-400 block text-[11px]">Previous Best Score:</span>
                        <strong className="text-emerald-400 font-bold">
                          {previousAttempt.score} / {previousAttempt.maxScore} ({previousAttempt.percentage}%)
                        </strong>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300">
                        {previousAttempt.passed ? 'PASSED' : 'NEEDS PRACTICE'}
                      </span>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-400">
                      Not yet attempted. Passing threshold: {quiz.passingPercentage}%.
                    </div>
                  )}

                  <button
                    onClick={() => setActiveQuiz(quiz)}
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

      {/* SECTION C: EXAMINATION RESULTS */}
      {activeTab === 'results' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-800/50 text-xs text-emerald-200">
            Official semester grade sheet released under authority of the Controller of Examinations, TREDA / MLCU.
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 shadow">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/80 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3.5">Subject</th>
                  <th className="px-4 py-3.5">Term</th>
                  <th className="px-4 py-3.5">Marks Obtained</th>
                  <th className="px-4 py-3.5">Percentage</th>
                  <th className="px-4 py-3.5">Grade</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-slate-300">
                {STUDENT_EXAM_RESULTS.map((res) => {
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
                          {res.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          onClick={() => setViewingResult(res)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Detailed View</span>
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

      {/* Quiz Modal Runner */}
      {activeQuiz && (
        <QuizRunner quiz={activeQuiz} onClose={() => setActiveQuiz(null)} />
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
              Official University Transcript Entry
            </span>
            <h3 className="text-base font-bold text-white mb-1">
              {viewingResult.subjectCode}: {viewingResult.subjectName}
            </h3>
            <span className="text-xs text-slate-400 block mb-4">
              {viewingResult.examName} • Evaluated {viewingResult.date}
            </span>

            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 grid grid-cols-3 gap-2 text-center text-xs mb-4">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Marks</span>
                <strong className="text-white text-sm">{viewingResult.marksObtained} / {viewingResult.maxMarks}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Percentage</span>
                <strong className="text-emerald-400 text-sm">
                  {Math.round((viewingResult.marksObtained / viewingResult.maxMarks) * 100)}%
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Grade</span>
                <strong className="text-white text-sm">{viewingResult.grade.split(' ')[0]}</strong>
              </div>
            </div>

            <div className="text-xs text-slate-300 space-y-1 mb-4">
              <span className="font-bold text-slate-400 text-[10px] uppercase tracking-wider block">
                Evaluator Observations:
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
                Close Transcript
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
                <span className="text-slate-400">Candidate Name:</span>
                <strong className="text-white">Priya Sharma</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Assigned Student ID:</span>
                <strong className="font-mono text-emerald-400">MSW-2026-042</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Programme:</span>
                <span className="text-white">Master of Social Work (MSW)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Examination Centre:</span>
                <span className="text-white">TREDA Main Campus Hall 2, Desk #42</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400 text-center">
              Candidate must produce physical photo ID along with this hall ticket at the examination desk.
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => alert('Printing Official Examination Admission Ticket...')}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
              >
                Print Ticket
              </button>
              <button
                onClick={() => setViewingHallTicket(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
