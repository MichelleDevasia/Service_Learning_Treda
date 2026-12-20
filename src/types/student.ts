export type SemesterId = number;

export type SubjectResourceCategory =
  | 'videos'
  | 'assignments'
  | 'resources'
  | 'syllabus'
  | 'pyq'
  | 'submittedDocs'
  | 'quizzes'
  | 'discussion';

export interface VideoItem {
  contentVersion?: number;
  videoCompleted?: boolean;
  videoProvider?: string;
  id: string;
  title: string;
  chapterId: string;
  chapterName: string;
  duration: string;
  videoUrl: string;
  description: string;
  uploadedDate: string;
  keyTakeaways: string[];
}

export interface AssignmentItem {
  id: string;
  title: string;
  chapterId: string;
  chapterName: string;
  dueDate: string;
  maxMarks: number;
  instructions: string;
  rubric: string[];
  submissionStatus: 'pending' | 'submitted' | 'graded';
  submittedDate?: string;
  submittedFileName?: string;
  grade?: string;
  feedback?: string;
}

export interface ResourceItem {
  id: string;
  title: string;
  chapterId: string;
  chapterName: string;
  fileType: 'PDF' | 'DOC' | 'PPT' | 'Link';
  originalFilename?: string;
  fileSize: string;
  description: string;
  downloadUrl?: string;
  author: string;
}

export interface SyllabusUnit {
  unitNumber: number;
  title: string;
  topics: string[];
  learningOutcomes: string[];
  recommendedHours?: number;
}

export interface PYQItem {
  id: string;
  examYear: string;
  examSession: string;
  examType: string;
  totalMarks?: number;
  duration?: string;
  originalFilename?: string;
  downloadUrl?: string;
  fileSize: string;
}

export interface SubmittedDocItem {
  id: string;
  title: string;
  subjectId: string;
  assignmentId?: string;
  submittedDate: string;
  fileName: string;
  fileSize: string;
  status: 'Under Review' | 'Accepted' | 'Graded';
  score?: string;
  facultyNotes?: string;
}

export interface SubjectChapter {
  id: string;
  number: number;
  title: string;
  hasVideos: boolean;
  hasAssignments: boolean;
  hasResources: boolean;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  semester: SemesterId;
  academicYear: string;
  credits: number;
  facultyName: string;
  facultyRole: string;
  description: string;
  colorAccent?: string;
  chapters: SubjectChapter[];
  videos: VideoItem[];
  assignments: AssignmentItem[];
  resources: ResourceItem[];
  syllabusUnits: SyllabusUnit[];
  syllabusResources?: ResourceItem[];
  mindMapTopics?: string[];
  pyqPapers: PYQItem[];
  submittedDocs: SubmittedDocItem[];
}

export interface AcademicEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string;
  category: 'class' | 'assignment' | 'exam' | 'holiday' | 'announcement' | 'term';
  subjectCode?: string;
  description: string;
  location?: string;
}

export interface ToDoTask {
  id: string;
  text: string;
  dueDate: string;
  completed: boolean;
  priority: 'low' | 'medium' | 'high';
  category: string;
}

export interface ExamPortalItem {
  id: string;
  title: string;
  subjectCode: string;
  subjectName: string;
  date: string;
  time: string;
  duration: string;
  status: 'Upcoming' | 'Active' | 'Completed';
  venue: string;
  instructions: string[];
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizItem {
  id: string;
  title: string;
  subjectCode: string;
  subjectName: string;
  timeLimitMinutes: number;
  questions: QuizQuestion[];
  passingPercentage: number;
}

export interface QuizSubmission {
  quizId: string;
  answers: Record<string, number>;
  score: number;
  maxScore: number;
  percentage: number;
  passed: boolean;
  completedAt: string;
}

export interface ExamResultRecord {
  id: string;
  examName: string;
  subjectCode: string;
  subjectName: string;
  semester: string;
  date: string;
  marksObtained: number;
  maxMarks: number;
  grade: string;
  status: 'Pass' | 'Fail' | 'Distinction';
  remarks: string;
}

export interface TeacherRemark {
  id: string;
  teacherName: string;
  designation: string;
  subjectName: string;
  date: string;
  feedback: string;
  tags: string[];
}

export interface JournalNewsletterItem {
  id: string;
  title: string;
  type: 'Journal' | 'Newsletter' | 'Bulletin' | 'Research Monograph';
  issue: string;
  date: string;
  description: string;
  coverUrl?: string;
  pages: number;
  downloadSize: string;
  tags: string[];
}

export interface AttendanceRecord {
  subjectCode: string;
  subjectName: string;
  conducted: number;
  attended: number;
  percentage: number;
  faculty: string;
}

