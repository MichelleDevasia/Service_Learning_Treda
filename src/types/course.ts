import type { QuizQuestion } from './student';

export interface CourseInstructor {
  name: string;
  role: string;
  organization: string;
  avatarUrl?: string;
  bio: string;
}

export interface CourseVideo {
  lessonType?: string;
  id: string;
  title: string;
  durationMinutes: number;
  durationFormatted: string;
  videoUrl: string;
  videoProvider: 'youtube' | 'html5';
  description: string;
  keyTakeaways: string[];
}

export interface CourseAssignment {
  id: string;
  title: string;
  description: string;
  instructions: string;
  estimatedMinutes: number;
  maxMarks: number;
  rubric: string[];
}

export interface CourseQuiz {
  id: string;
  title: string;
  estimatedMinutes: number;
  passingScore: number;
  questions: QuizQuestion[];
}

export interface CourseModule {
  id: string;
  number: number;
  title: string;
  description: string;
  estimatedMinutes: number;
  videos: CourseVideo[];
  assignments: CourseAssignment[];
  quizzes: CourseQuiz[];
}

export interface Course {
  accessEndsAt?: string | null;
  accessDays?: number | null;
  accessDeadline?: string | null;
  accessExpired?: boolean;
  id: string;
  title: string;
  slug: string;
  category: string;
  shortDescription: string;
  fullDescription: string;
  summary: string;
  thumbnail: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  languages: string[];
  estimatedHours: number;
  enrolledCount: number;
  completedCount: number | null;
  averageCompletionSeconds?: number | null;
  rating: number | null;
  ratingCount: number;
  instructor: CourseInstructor;
  modules: CourseModule[];
  learningOutcomes: string[];
  prerequisites: string[];
  finalAssessment: FinalAssessment;
}

export interface FinalAssessment {
  id: string;
  courseId: string;
  title: string;
  instructions: string;
  durationMinutes: number;
  totalMarks: number;
  passingPercentage: number;
  questions: QuizQuestion[];
}

export interface CourseProgress {
  courseId: string;
  enrolledDate: string;
  progressPercentage?: number;
  completedActivities?: number;
  totalActivities?: number;
  completedAt?: string | null;
  completedVideoIds: string[];
  submittedAssignmentIds: string[];
  assignmentSubmissions?: Record<string, { submittedAt: string; fileName: string; content?: string }>;
  completedQuizIds: string[];
  quizScores: Record<string, number>; // quizId -> score (0-100)
  finalAssessmentAttempted?: boolean;
  finalAssessmentScore?: number;
  isCompleted: boolean;
  completedDate?: string;
  certificateId?: string;
  feedbackSubmitted?: boolean;
}

export interface DiscussionReply {
  id: string;
  threadId: string;
  authorName: string;
  authorRole: string;
  authorAvatar?: string;
  date: string;
  content: string;
  isInstructor?: boolean;
}

export interface DiscussionThread {
  id: string;
  courseId: string;
  moduleId?: string;
  authorName: string;
  authorRole: string;
  authorAvatar?: string;
  date: string;
  title: string;
  content: string;
  upvotes: number;
  tags: string[];
  replies: DiscussionReply[];
}

export interface TrainerSession {
  id: string;
  trainerName: string;
  designation: string;
  specialization: string;
  bio: string;
  avatarUrl?: string;
  availableDates: string[];
  availableSlots: string[];
}

export interface SessionBooking {
  id: string;
  trainerId: string;
  trainerName: string;
  date: string;
  timeSlot: string;
  learnerName: string;
  learnerEmail: string;
  notes: string;
  status: 'Confirmed' | 'Pending';
  bookedAt: string;
}

export interface CourseFeedback {
  courseId: string;
  learnerName: string;
  overallRating: number;
  contentQualityRating: number;
  videoQualityRating: number;
  trainerEffectivenessRating: number;
  learningExperienceRating: number;
  suggestions: string;
  submittedAt: string;
}

export interface Certificate {
  id: string;
  courseId: string;
  courseTitle: string;
  learnerName: string;
  issueDate: string;
  certificateNumber: string;
  verificationCode: string;
  organization: string;
  signatoryName: string;
  signatoryTitle: string;
}

