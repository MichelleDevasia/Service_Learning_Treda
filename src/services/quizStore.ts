import type { QuizItem, QuizQuestion } from '../types/student';
import { STUDENT_QUIZZES } from '../data/studentData';

const QUIZ_STORAGE_KEY = 'treda_quiz_management_quizzes_v1';

/**
 * Loads quizzes from localStorage, falling back to STUDENT_QUIZZES seed data.
 * Note: Client-side persistence only; backend API integration is not yet wired.
 */
export function loadQuizzes(): QuizItem[] {
  try {
    const raw = localStorage.getItem(QUIZ_STORAGE_KEY);
    if (!raw) return STUDENT_QUIZZES;
    const parsed = JSON.parse(raw) as QuizItem[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : STUDENT_QUIZZES;
  } catch {
    return STUDENT_QUIZZES;
  }
}

export function saveQuizzes(quizzes: QuizItem[]): void {
  try {
    localStorage.setItem(QUIZ_STORAGE_KEY, JSON.stringify(quizzes));
  } catch {
    // Ignore storage quota errors
  }
}

export function addQuestionToQuiz(quizId: string, question: QuizQuestion): QuizItem[] {
  const quizzes = loadQuizzes().map((quiz) =>
    quiz.id === quizId ? { ...quiz, questions: [...quiz.questions, question] } : quiz
  );
  saveQuizzes(quizzes);
  return quizzes;
}

export function updateQuestionInQuiz(
  quizId: string,
  updatedQuestion: QuizQuestion
): QuizItem[] {
  const quizzes = loadQuizzes().map((quiz) =>
    quiz.id === quizId
      ? {
          ...quiz,
          questions: quiz.questions.map((q) =>
            q.id === updatedQuestion.id ? updatedQuestion : q
          ),
        }
      : quiz
  );
  saveQuizzes(quizzes);
  return quizzes;
}

export function deleteQuestionFromQuiz(quizId: string, questionId: string): QuizItem[] {
  const quizzes = loadQuizzes().map((quiz) =>
    quiz.id === quizId
      ? {
          ...quiz,
          questions: quiz.questions.filter((q) => q.id !== questionId),
        }
      : quiz
  );
  saveQuizzes(quizzes);
  return quizzes;
}

export function importQuestionsToQuiz(
  quizId: string,
  newQuestions: QuizQuestion[]
): QuizItem[] {
  const quizzes = loadQuizzes().map((quiz) =>
    quiz.id === quizId
      ? { ...quiz, questions: [...quiz.questions, ...newQuestions] }
      : quiz
  );
  saveQuizzes(quizzes);
  return quizzes;
}
