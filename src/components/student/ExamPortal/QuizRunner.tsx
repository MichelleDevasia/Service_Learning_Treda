import { useStudentText } from '../../../i18n/useStudentText';
import React, { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Award,
  X,
} from 'lucide-react';
import type { QuizItem, QuizSubmission } from '../../../types/student';
import { useStudentPortal } from '../../../context/StudentPortalContext';

interface QuizRunnerProps {
  quiz: QuizItem;
  onClose: () => void;
}

export const QuizRunner: React.FC<QuizRunnerProps> = ({ quiz, onClose }) => {
  const ui = useStudentText();
  const { recordQuizSubmission, quizSubmissions } = useStudentPortal();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<QuizSubmission | null>(
    quizSubmissions[quiz.id] || null
  );

  // 15-minute countdown timer simulation
  const [secondsRemaining, setSecondsRemaining] = useState(quiz.timeLimitMinutes * 60);

  const calculateAndRecordScore = useCallback(() => {
    let score = 0;
    quiz.questions.forEach((q) => {
      if (selectedAnswers[q.id] === q.correctIndex) {
        score++;
      }
    });

    const result = recordQuizSubmission(quiz.id, selectedAnswers, score, quiz.questions.length);
    setSubmissionResult(result);
    setShowConfirmModal(false);
  }, [quiz, selectedAnswers, recordQuizSubmission]);

  useEffect(() => {
    if (submissionResult) return;
    const interval = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          calculateAndRecordScore();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [submissionResult, calculateAndRecordScore]);

  const currentQuestion = quiz.questions[currentIndex];
  const answeredCount = Object.keys(selectedAnswers).length;

  const handleSelectOption = (optionIndex: number) => {
    if (submissionResult) return;
    setSelectedAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: optionIndex,
    }));
  };

  const formatTimer = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in overflow-y-auto">
      <div className="w-full max-w-3xl my-auto rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden flex flex-col text-left">
        {/* Top Header Bar */}
        <div className="p-4 sm:p-5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-400">
              {quiz.subjectCode} {ui("• Academic Evaluation Quiz")}
            </span>
            <h2 className="text-sm sm:text-base font-bold text-white leading-tight">
              {quiz.title}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {!submissionResult && (
              <div
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-bold ${
                  secondsRemaining < 120
                    ? 'bg-rose-950/60 border-rose-700/60 text-rose-300 animate-pulse'
                    : 'bg-slate-900 border-slate-750 text-emerald-400'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>{formatTimer(secondsRemaining)}</span>
              </div>
            )}

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* If Quiz Already Submitted: Show Detailed Results */}
        {submissionResult ? (
          <div className="p-6 sm:p-8 space-y-6">
            <div
              className={`p-6 rounded-2xl border text-center space-y-2 ${
                submissionResult.passed
                  ? 'bg-emerald-950/40 border-emerald-700/60'
                  : 'bg-rose-950/40 border-rose-700/60'
              }`}
            >
              <Award className={`w-12 h-12 mx-auto ${submissionResult.passed ? 'text-emerald-400' : 'text-rose-400'}`} />
              <h3 className="text-xl font-extrabold text-white">
                {submissionResult.passed ? 'Quiz Passed with Distinction!' : 'Quiz Attempt Completed'}
              </h3>
              <p className="text-xs text-slate-300">
                {ui("You scored")} <strong className="text-white text-sm">{submissionResult.score} {ui("out of")} {submissionResult.maxScore}</strong> ({submissionResult.percentage}{ui("%) • Minimum required:")} {quiz.passingPercentage}%
              </p>
              <div className="text-[11px] text-slate-400 pt-1">
                {ui("Completed on")} {submissionResult.completedAt}
              </div>
            </div>

            {/* Answer Explanations Review */}
            <div className="space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {ui("Detailed Question Review & Explanations:")}
              </h4>

              {quiz.questions.map((q, idx) => {
                const userAns = selectedAnswers[q.id] ?? submissionResult.answers[q.id];
                const isCorrect = userAns === q.correctIndex;

                return (
                  <div
                    key={q.id}
                    className={`p-4 rounded-xl border text-xs space-y-2 ${
                      isCorrect ? 'bg-slate-950/70 border-emerald-900/50' : 'bg-slate-950/70 border-rose-900/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-white">
                        {ui("Question")} {idx + 1}: {q.question}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          isCorrect ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {isCorrect ? 'Correct (+1)' : 'Incorrect (0)'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      {q.options.map((opt, optIdx) => {
                        const isChosen = userAns === optIdx;
                        const isTrueCorrect = q.correctIndex === optIdx;

                        let optClass = 'bg-slate-900 text-slate-400 border-slate-800';
                        if (isTrueCorrect) {
                          optClass = 'bg-emerald-950/80 text-emerald-200 border-emerald-600 font-semibold';
                        } else if (isChosen && !isTrueCorrect) {
                          optClass = 'bg-rose-950/80 text-rose-200 border-rose-600 line-through';
                        }

                        return (
                          <div
                            key={optIdx}
                            className={`p-2 rounded-lg border text-[11px] ${optClass}`}
                          >
                            <span className="font-bold mr-1.5">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            {opt}
                          </div>
                        );
                      })}
                    </div>

                    <p className="text-[11px] text-emerald-300/90 pt-1 leading-relaxed">
                      <strong>{ui("Clinical Explanation:")}</strong> {q.explanation}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
              <button
                onClick={() => {
                  setSelectedAnswers({});
                  setSubmissionResult(null);
                  setCurrentIndex(0);
                  setSecondsRemaining(quiz.timeLimitMinutes * 60);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{ui("Retake Quiz Practice")}</span>
              </button>
              <button
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                {ui("Done")}
              </button>
            </div>
          </div>
        ) : (
          /* Active Question Interface */
          <div className="p-5 sm:p-7 space-y-6">
            {/* Question Progress Tracker Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
              <span className="text-xs text-slate-400 font-medium">
                {ui("Question")} <strong className="text-white">{currentIndex + 1}</strong> {ui("of")}{' '}
                <strong>{quiz.questions.length}</strong>
              </span>

              <div className="flex items-center gap-1.5">
                {quiz.questions.map((q, i) => {
                  const isCurrent = currentIndex === i;
                  const isAnswered = selectedAnswers[q.id] !== undefined;
                  return (
                    <button
                      key={q.id}
                      onClick={() => setCurrentIndex(i)}
                      className={`w-7 h-7 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        isCurrent
                          ? 'bg-emerald-500 text-white ring-2 ring-emerald-400'
                          : isAnswered
                          ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-700/60'
                          : 'bg-slate-800 text-slate-400 hover:bg-slate-750'
                      }`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Current Question Body */}
            <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-4">
              <h3 className="text-sm sm:text-base font-semibold text-white leading-relaxed">
                {currentQuestion.question}
              </h3>

              <div className="space-y-2.5 pt-1">
                {currentQuestion.options.map((option, optIdx) => {
                  const isSelected = selectedAnswers[currentQuestion.id] === optIdx;
                  return (
                    <button
                      key={optIdx}
                      onClick={() => handleSelectOption(optIdx)}
                      className={`w-full p-3.5 rounded-xl border text-left text-xs sm:text-sm transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-emerald-950/70 border-emerald-500 text-white font-medium shadow-sm ring-1 ring-emerald-500/50'
                          : 'bg-slate-900 hover:bg-slate-850 border-slate-800 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-emerald-500 text-white'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {String.fromCharCode(65 + optIdx)}
                        </span>
                        <span>{option}</span>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'border-emerald-500 bg-emerald-500'
                            : 'border-slate-700'
                        }`}
                      >
                        {isSelected && <span className="w-1.5 h-1.5 bg-white rounded-full" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Navigation Controls */}
            <div className="flex items-center justify-between pt-2">
              <button
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{ui("Previous")}</span>
              </button>

              <div className="flex items-center gap-3">
                {currentIndex < quiz.questions.length - 1 ? (
                  <button
                    onClick={() => setCurrentIndex((prev) => Math.min(quiz.questions.length - 1, prev + 1))}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <span>{ui("Next")}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    onClick={() => setShowConfirmModal(true)}
                    className="inline-flex items-center gap-1.5 px-6 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition-colors shadow-lg"
                  >
                    <span>{ui("Submit Quiz Answers")}</span>
                    <CheckCircle2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Confirmation Modal Before Final Submission */}
        {showConfirmModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
            <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 text-left shadow-2xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {ui("Confirm Final Quiz Submission")}
                  </h3>
                  <span className="text-xs text-slate-400">
                    {ui("You have answered")} {answeredCount} {ui("of")} {quiz.questions.length} {ui("questions.")}
                  </span>
                </div>
              </div>

              {answeredCount < quiz.questions.length && (
                <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-800/50 text-xs text-amber-200">
                  <strong>{ui("Notice:")}</strong> {ui("You still have")} {quiz.questions.length - answeredCount} {ui("unanswered questions. Unanswered questions will receive zero marks.")}
                </div>
              )}

              <p className="text-xs text-slate-300">
                {ui("Are you sure you wish to submit your answers for evaluation? Your score and correct answer breakdown will be calculated immediately.")}
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  onClick={() => setShowConfirmModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
                >
                  {ui("Return to Questions")}
                </button>
                <button
                  onClick={calculateAndRecordScore}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer transition-colors shadow"
                >
                  {ui("Yes, Submit Answers")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
