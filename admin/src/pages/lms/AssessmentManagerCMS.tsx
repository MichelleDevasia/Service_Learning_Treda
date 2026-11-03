import React, { useState } from 'react';
import {
  ClipboardCheck,
  FileCheck2,
  HelpCircle,
  PlusCircle,
  CheckCircle2,
  Clock,
  User,
  Award,
} from 'lucide-react';
import { adminDataService } from '../../services/adminDataService';
import type { AssessmentSubmission, Quiz } from '../../types/admin';

export const AssessmentManagerCMS: React.FC = () => {
  const [submissions, setSubmissions] = useState<AssessmentSubmission[]>(
    adminDataService.getSubmissions()
  );
  const [quizzes, setQuizzes] = useState<Quiz[]>(adminDataService.getQuizzes());
  const [activeTab, setActiveTab] = useState<'submissions' | 'quizzes'>('submissions');

  // Grading Modal State
  const [gradingSubm, setGradingSubm] = useState<AssessmentSubmission | null>(null);
  const [scoreInput, setScoreInput] = useState<number>(85);
  const [feedbackInput, setFeedbackInput] = useState('');
  const [gradeSuccess, setGradeSuccess] = useState<string | null>(null);

  // New Quiz Modal State
  const [showAddQuiz, setShowAddQuiz] = useState(false);
  const [quizTitle, setQuizTitle] = useState('');
  const [quizCourse, setQuizCourse] = useState('Fundamentals of Cognitive Behavioral Therapy (CBT)');
  const [timeLimit, setTimeLimit] = useState(25);
  const [passPercent, setPassPercent] = useState(70);

  const handleOpenGradeModal = (subm: AssessmentSubmission) => {
    setGradingSubm(subm);
    setScoreInput(subm.score || Math.round(subm.maxScore * 0.85));
    setFeedbackInput(subm.instructorFeedback || 'Demonstrated proficient understanding of the clinical methodology and reflective case diagnosis.');
  };

  const handleSaveGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingSubm) return;

    adminDataService.gradeSubmission(gradingSubm.id, scoreInput, feedbackInput);
    const updated = adminDataService.getSubmissions();
    setSubmissions(updated);
    setGradeSuccess(`Grade and feedback published for ${gradingSubm.studentName}.`);
    setGradingSubm(null);
    setTimeout(() => setGradeSuccess(null), 3000);
  };

  const handleCreateQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quizTitle) return;

    adminDataService.addQuiz({
      title: quizTitle,
      courseOrSubject: quizCourse,
      timeLimitMinutes: timeLimit,
      passingPercentage: passPercent,
      questions: [
        {
          id: `q_${Date.now()}_1`,
          question: 'What is the initial phase in clinical behavioral case formulations?',
          options: ['Problem Identification & Functional Assessment', 'Medication Prescription', 'Direct Confrontation', 'Hypnosis Induction'],
          correctAnswer: 0,
        },
      ],
    });

    setQuizzes(adminDataService.getQuizzes());
    setShowAddQuiz(false);
    setQuizTitle('');
  };

  const pendingCount = submissions.filter((s) => s.status === 'pending').length;

  return (
    <div className="space-y-6 text-left animate-in fade-in duration-200">
      {/* Header */}
      <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-400 border border-rose-500/30">
              Evaluation Hub
            </span>
            <span className="text-xs text-slate-400">
              {pendingCount} Submissions Awaiting Grade
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-rose-400" />
            <span>Assessments & Student Evaluation</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Review assignment submissions from students and community learners, publish grades with feedback, and configure interactive quizzes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'quizzes' && (
            <button
              onClick={() => setShowAddQuiz(true)}
              className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Create New Quiz</span>
            </button>
          )}
        </div>
      </div>

      {gradeSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-800/80 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{gradeSuccess}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab('submissions')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center gap-2 ${
            activeTab === 'submissions'
              ? 'bg-rose-600 text-white shadow-md'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <FileCheck2 className="w-4 h-4" />
          <span>Student & Learner Submissions ({submissions.length})</span>
          {pendingCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-white text-rose-950">
              {pendingCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('quizzes')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center gap-2 ${
            activeTab === 'quizzes'
              ? 'bg-rose-600 text-white shadow-md'
              : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
          }`}
        >
          <HelpCircle className="w-4 h-4" />
          <span>Question Bank & Quizzes ({quizzes.length})</span>
        </button>
      </div>

      {/* Submissions Panel */}
      {activeTab === 'submissions' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3">
            {submissions.map((subm) => {
              const isGraded = subm.status === 'graded';
              return (
                <div
                  key={subm.id}
                  className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-slate-400" />
                        {subm.studentName}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-800 text-slate-300">
                        {subm.role}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          isGraded
                            ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/40'
                            : 'bg-amber-950/80 text-amber-400 border border-amber-800/40'
                        }`}
                      >
                        {isGraded ? 'Graded' : 'Awaiting Faculty Grade'}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-white mt-1">{subm.title}</h3>
                    <p className="text-xs text-slate-400">{subm.courseOrSubject}</p>

                    <div className="flex items-center gap-3 text-[11px] text-slate-500 pt-1">
                      <span>Submitted: {subm.submittedAt}</span>
                      {subm.fileAttachment && (
                        <span>• Attachment: <code className="text-amber-400 font-mono">{subm.fileAttachment}</code></span>
                      )}
                    </div>

                    {isGraded && (
                      <div className="mt-2 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs">
                        <div className="font-semibold text-emerald-400">
                          Score Awarded: {subm.score} / {subm.maxScore} (
                          {Math.round(((subm.score || 0) / subm.maxScore) * 100)}%)
                        </div>
                        {subm.instructorFeedback && (
                          <div className="text-slate-300 text-[11px] mt-0.5 italic">
                            Faculty Note: "{subm.instructorFeedback}"
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <button
                      onClick={() => handleOpenGradeModal(subm)}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shadow ${
                        isGraded
                          ? 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700'
                          : 'bg-rose-600 hover:bg-rose-500 text-white'
                      }`}
                    >
                      {isGraded ? 'Re-evaluate' : 'Evaluate & Grade'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Quizzes Panel */}
      {activeTab === 'quizzes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {quizzes.map((qz) => (
            <div
              key={qz.id}
              className="p-5 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3"
            >
              <div className="flex items-start justify-between">
                <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-950 text-rose-300 border border-rose-800/40">
                  Interactive Quiz
                </span>
                <span className="text-xs text-slate-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{qz.timeLimitMinutes} mins</span>
                </span>
              </div>

              <h3 className="text-sm font-bold text-white">{qz.title}</h3>
              <p className="text-xs text-slate-400">{qz.courseOrSubject}</p>

              <div className="flex items-center gap-3 text-xs text-slate-400 pt-2 border-t border-slate-800">
                <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                  <Award className="w-3.5 h-3.5" />
                  <span>Pass: {qz.passingPercentage}%</span>
                </span>
                <span>•</span>
                <span>{qz.questions.length} Questions Configured</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Grade Modal */}
      {gradingSubm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">Evaluate Assignment Submission</h3>
            <p className="text-xs text-slate-400 mb-3">
              Student: <strong className="text-white">{gradingSubm.studentName}</strong> ({gradingSubm.studentEmail})
            </p>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 mb-4 space-y-1">
              <div className="font-semibold text-white">{gradingSubm.title}</div>
              <div className="text-slate-400">{gradingSubm.courseOrSubject}</div>
              {gradingSubm.fileAttachment && (
                <div className="text-amber-400 font-mono text-[11px] pt-1">
                  Attachment: {gradingSubm.fileAttachment}
                </div>
              )}
            </div>

            <form onSubmit={handleSaveGrade} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Marks Awarded (out of {gradingSubm.maxScore}) *
                </label>
                <input
                  type="number"
                  min={0}
                  max={gradingSubm.maxScore}
                  value={scoreInput}
                  onChange={(e) => setScoreInput(parseInt(e.target.value, 10) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white font-bold text-sm outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Instructor Feedback & Qualitative Remarks *
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Provide clinical observations, constructive remarks and recommendations..."
                  value={feedbackInput}
                  onChange={(e) => setFeedbackInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-rose-500"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGradingSubm(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold"
                >
                  Publish Grade
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Quiz Modal */}
      {showAddQuiz && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">Create Interactive Quiz</h3>
            <p className="text-xs text-slate-400 mb-4">Add to assessments module</p>

            <form onSubmit={handleCreateQuiz} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Quiz Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Cognitive Triad & Socratic Methods"
                  value={quizTitle}
                  onChange={(e) => setQuizTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Associated Course / Subject</label>
                <input
                  type="text"
                  value={quizCourse}
                  onChange={(e) => setQuizCourse(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Time Limit (Mins)</label>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={timeLimit}
                    onChange={(e) => setTimeLimit(parseInt(e.target.value, 10) || 15)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Passing %</label>
                  <input
                    type="number"
                    min={40}
                    max={100}
                    value={passPercent}
                    onChange={(e) => setPassPercent(parseInt(e.target.value, 10) || 70)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddQuiz(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold"
                >
                  Create Quiz
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

