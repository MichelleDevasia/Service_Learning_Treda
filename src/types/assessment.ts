export type AssessmentStatus = 'draft' | 'scheduled' | 'published' | 'closed' | 'archived';

export type AssignmentContentMethod = 'text' | 'file';

export type SubmissionFormat =
  | 'text'
  | 'pdf'
  | 'word'
  | 'editable_document'
  | 'video'
  | 'audio';

export type QuestionType = 'mcq' | 'true_false' | 'short_answer';

export interface AssignmentAttachment {
  name: string;
  fileType: string;
  fileSize: string;
  previewSummary?: string;
}

export interface AssessmentAssignment {
  moduleTitle?: string;
  id: string;
  title: string;
  description: string;
  instructions: string;
  contentMethod: AssignmentContentMethod;
  richTextContent: string;
  attachment?: AssignmentAttachment;
  scope: 'academic' | 'course';
  programmeId?: string;
  programmeCode?: string;
  programmeName?: string;
  semesterId?: string;
  semesterNumber?: number;
  subjectId?: string;
  subjectCode?: string;
  subjectName?: string;
  courseId?: string;
  moduleId?: string;
  isRequired?: boolean;
  courseTitle?: string;
  maxMarks: number;
  allowedSubmissionTypes: SubmissionFormat[];
  publicationAt: string; // ISO string
  deadlineAt: string; // ISO string
  status: AssessmentStatus;
  submissionsCount: number;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionBankQuestion {
  id: string;
  number: number;
  type: QuestionType;
  category: string;
  questionText: string;
  options?: string[];
  optionLabels?: string[];
  correctOptionIndex?: number;
  correctBoolean?: boolean;
  expectedAnswer?: string;
  explanation?: string;
  marks: number;
  validationStatus?: string;
  validationNote?: string;
  isApproved?: boolean;
}

export interface QuestionBank {
  courseId?: string;
  id: string;
  title: string;
  description: string;
  programmeId?: string;
  programmeCode?: string;
  semesterId?: string;
  semesterNumber?: number;
  subjectId?: string;
  subjectCode?: string;
  subjectName?: string;
  subjectOrCourse: string;
  category: string;
  sourceFilename?: string;
  sourceFileSize?: string;
  uploadedAt?: string;
  extractionStatus?: string;
  extractionError?: string;
  totalExtractedCount?: number;
  validExtractedCount?: number;
  needsCorrectionCount?: number;
  duplicateCount?: number;
  failedCount?: number;
  isApproved?: boolean;
  isPublished?: boolean;
  questions: QuestionBankQuestion[];
  isDemo?: boolean;
  updatedAt: string;
}

export interface RetryPolicy {
  limit: number | null;
  used: number;
  deadline?: string | null;
  reason?: string | null;
  resume: boolean;
}

export interface AssessmentQuiz {
  retry?: RetryPolicy;
  availability?: 'available' | 'pending_review' | 'upcoming' | 'closed' | 'hidden';
  moduleTitle?: string;
  maxAttempts?: number;
  threeQuestionMode?: boolean;
  id: string;
  title: string;
  instructions: string;
  scope: 'academic' | 'course';
  programmeId?: string;
  programmeCode?: string;
  programmeName?: string;
  semesterId?: string;
  semesterNumber?: number;
  subjectId?: string;
  subjectCode?: string;
  subjectName?: string;
  courseId?: string;
  moduleId?: string;
  isRequired?: boolean;
  courseTitle?: string;
  questionBankId: string;
  questionBankTitle: string;
  totalBankQuestions: number;
  questionsToPresent: number;
  maxMarks: number;
  passingPercentage?: number;
  timeLimitMinutes?: number;
  publicationAt: string;
  closingAt: string;
  status: AssessmentStatus;
  attemptsCount: number;
  isDemo?: boolean;
  createdAt: string;
}

export type DemoSubmissionStatus = 'submitted' | 'late' | 'under_review' | 'evaluated';

export interface DemoAssignmentSubmission {
  scope?: 'academic' | 'course';
  maxMarks?: number;
  reviewHistory?: Array<{reviewedAt: string; status: string; marks?: number; feedback?: string}>;
  id: string;
  referenceCode: string;
  assignmentId: string;
  assignmentTitle: string;
  studentName: string;
  studentId: string;
  programmeCode: string;
  subjectOrCourse: string;
  submissionType: SubmissionFormat;
  submittedAt: string;
  textContent?: string;
  fileName?: string;
  fileSize?: string;
  isLate: boolean;
  status: DemoSubmissionStatus;
  marks?: number;
  feedback?: string;
  previousSubmissionAt?: string;
  isDemo?: boolean;
}

export interface DemoQuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  studentName: string;
  studentId: string;
  programmeCode: string;
  subjectOrCourse: string;
  attemptedAt: string;
  status: 'completed' | 'in_progress';
  score?: number;
  maxMarks: number;
  isDemo?: boolean;
}

export interface StudentQuizQuestionOption {
  key: string;
  text: string;
}

export interface StudentQuizQuestion {
  questionId: string;
  order: number;
  questionText: string;
  options: StudentQuizQuestionOption[];
}

export interface StudentGeneratedQuiz {
  expiresAt?: string;
  attemptId: string;
  attemptNumber: number;
  quizId?: string;
  questionBankId: string;
  title: string;
  totalQuestions: number;
  maxScore: number;
  createdAt: string;
  questions: StudentQuizQuestion[];
}

export interface StudentQuizResult {
  quizId?: string;
  passed?: boolean;
  expiresAt?: string;
  attemptId: string;
  attemptNumber: number;
  quizTitle: string;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  score: number;
  maxScore: number;
  percentage: number;
  status: 'in_progress' | 'submitted';
  createdAt: string;
  submittedAt?: string;
}

export interface AdminQuizAttemptRecord {
  expired?: boolean;
  moduleTitle?: string;
  attemptId: string;
  attemptNumber: number;
  studentId: string;
  studentName: string;
  studentEmail: string;
  quizTitle: string;
  questionBankTitle: string;
  totalQuestions: number;
  selectedQuestionIds: string[];
  score: number;
  maxScore: number;
  percentage: number;
  status: 'in_progress' | 'submitted';
  createdAt: string;
  submittedAt?: string;
}
