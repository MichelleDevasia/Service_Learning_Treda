export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: 'admin';
  title: string;
  department: string;
  isFaculty?: boolean;
  isSuperAdmin?: boolean;
}

export interface CMSLoginPageConfig {
  siteTitle: string;
  organizationName: string;
  accreditationBadge: string;
  heroTagline: string;
  heroDescription: string;
  quote: string;
  quoteAuthor: string;
  primaryColor: string;
  logoUrl: string;
  heroImageUrl: string;
  contactEmail: string;
  contactPhone: string;
  footerNotice: string;
  studentHint: string;
  userHint: string;
  publishedAt: string;
  isDraft: boolean;
}

export interface AcademicProgram {
  id: string;
  name: string;
  code: string;
  duration: string;
  totalSemesters: number;
  description: string;
}

export interface AcademicSubject {
  id: string;
  programId: string;
  semester: number;
  code: string;
  name: string;
  credits: number;
  faculty: string;
  hours: number;
  mindMapTopics: string[];
}

export interface SubjectResource {
  allowForwardSeek?: boolean;
  id: string;
  subjectId: string;
  folderType: 'videos' | 'assignments' | 'resources' | 'syllabus' | 'submissions' | 'pyq';
  title: string;
  description: string;
  url: string;
  fileType: string;
  dateAdded: string;
  meta?: string;
}

export interface Course {
  id: string;
  title: string;
  slug: string;
  category: string;
  language: string;
  hours: number;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  price: number;
  isFree: boolean;
  status: 'published' | 'draft';
  enrolledCount: number;
  rating: number;
  instructor: {
    name: string;
    title: string;
    bio: string;
  };
  modulesCount: number;
}

export interface CourseLesson {
  id: string;
  title: string;
  durationMinutes: number;
  bunnyVideoId: string;
  resolution: string;
  isTranscoded: boolean;
}

export interface CourseModule {
  id: string;
  courseId: string;
  title: string;
  order: number;
  lessons: CourseLesson[];
}

export interface AssessmentSubmission {
  id: string;
  studentName: string;
  studentEmail: string;
  role: 'student' | 'user';
  title: string;
  courseOrSubject: string;
  submittedAt: string;
  fileAttachment?: string;
  status: 'pending' | 'graded';
  score?: number;
  maxScore: number;
  instructorFeedback?: string;
  gradedAt?: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number;
}

export interface Quiz {
  id: string;
  title: string;
  courseOrSubject: string;
  timeLimitMinutes: number;
  passingPercentage: number;
  questions: QuizQuestion[];
}

export interface SessionBooking {
  id: string;
  userName: string;
  userEmail: string;
  sessionType: string;
  topic: string;
  requestedDate: string;
  timeSlot: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  assignedTrainer?: string;
  meetingLink?: string;
}

export interface UserAccount {
  id: string;
  fullName: string;
  email: string;
  role: 'student' | 'user' | 'admin';
  identifier: string; // Roll number or username
  enrolledDetails: string;
  status: 'active' | 'suspended';
  isEmailVerified?: boolean;
  isFaculty?: boolean;
  isSuperAdmin?: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  category: 'CMS' | 'Academic LMS' | 'Course LMS' | 'Grading' | 'Security' | 'Bookings';
  details: string;
  performedBy: string;
  timestamp: string;
}

