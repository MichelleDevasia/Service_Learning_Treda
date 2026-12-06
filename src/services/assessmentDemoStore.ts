import {
  INITIAL_DEMO_ASSIGNMENTS,
  INITIAL_DEMO_QUESTION_BANKS,
  INITIAL_DEMO_QUIZ_ATTEMPTS,
  INITIAL_DEMO_QUIZZES,
  INITIAL_DEMO_SUBMISSIONS,
} from '../data/assessmentDemoData';
import type {
  AssessmentAssignment,
  AssessmentQuiz,
  DemoAssignmentSubmission,
  DemoQuizAttempt,
  QuestionBank,
} from '../types/assessment';

const DEMO_STORAGE_KEY = 'treda_demo_assessments_v1';

export interface AssessmentDemoState {
  assignments: AssessmentAssignment[];
  questionBanks: QuestionBank[];
  quizzes: AssessmentQuiz[];
  submissions: DemoAssignmentSubmission[];
  quizAttempts: DemoQuizAttempt[];
}

function getDefaultState(): AssessmentDemoState {
  return {
    assignments: INITIAL_DEMO_ASSIGNMENTS,
    questionBanks: INITIAL_DEMO_QUESTION_BANKS,
    quizzes: INITIAL_DEMO_QUIZZES,
    submissions: INITIAL_DEMO_SUBMISSIONS,
    quizAttempts: INITIAL_DEMO_QUIZ_ATTEMPTS,
  };
}

export function loadAssessmentDemoState(): AssessmentDemoState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<AssessmentDemoState>;
    return {
      assignments: parsed.assignments?.length ? parsed.assignments : INITIAL_DEMO_ASSIGNMENTS,
      questionBanks: parsed.questionBanks?.length ? parsed.questionBanks : INITIAL_DEMO_QUESTION_BANKS,
      quizzes: parsed.quizzes?.length ? parsed.quizzes : INITIAL_DEMO_QUIZZES,
      submissions: parsed.submissions?.length ? parsed.submissions : INITIAL_DEMO_SUBMISSIONS,
      quizAttempts: parsed.quizAttempts?.length ? parsed.quizAttempts : INITIAL_DEMO_QUIZ_ATTEMPTS,
    };
  } catch {
    return getDefaultState();
  }
}

export function saveAssessmentDemoState(state: AssessmentDemoState): void {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
}

export function resetAssessmentDemoState(): AssessmentDemoState {
  const fresh = getDefaultState();
  saveAssessmentDemoState(fresh);
  return fresh;
}
