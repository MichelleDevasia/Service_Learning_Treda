import {
  initialCMSConfig,
  initialPrograms,
  initialSubjects,
  initialSubjectResources,
  initialCourses,
  initialModules,
  initialSubmissions,
  initialQuizzes,
  initialBookings,
  initialUserAccounts,
  initialAuditLogs,
} from '../data/initialAdminData';
import type {
  CMSLoginPageConfig,
  AcademicProgram,
  AcademicSubject,
  SubjectResource,
  Course,
  CourseModule,
  AssessmentSubmission,
  Quiz,
  SessionBooking,
  UserAccount,
  AuditLog,
} from '../types/admin';

const STORAGE_KEY = 'treda_admin_data_store_v1';

interface AdminDataStore {
  cmsConfig: CMSLoginPageConfig;
  programs: AcademicProgram[];
  subjects: AcademicSubject[];
  resources: SubjectResource[];
  courses: Course[];
  modules: CourseModule[];
  submissions: AssessmentSubmission[];
  quizzes: Quiz[];
  bookings: SessionBooking[];
  users: UserAccount[];
  auditLogs: AuditLog[];
}

class AdminDataService {
  private store: AdminDataStore;

  constructor() {
    this.store = this.loadStore();
  }

  private loadStore(): AdminDataStore {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as AdminDataStore;
      } catch {
        // Fallback to initial
      }
    }
    const initial: AdminDataStore = {
      cmsConfig: initialCMSConfig,
      programs: initialPrograms,
      subjects: initialSubjects,
      resources: initialSubjectResources,
      courses: initialCourses,
      modules: initialModules,
      submissions: initialSubmissions,
      quizzes: initialQuizzes,
      bookings: initialBookings,
      users: initialUserAccounts,
      auditLogs: initialAuditLogs,
    };
    this.saveStore(initial);
    return initial;
  }

  private saveStore(store: AdminDataStore): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  }

  private logAction(category: AuditLog['category'], action: string, details: string): void {
    const newLog: AuditLog = {
      id: `log_${Date.now()}`,
      category,
      action,
      details,
      performedBy: 'Rev. Fr. Director',
      timestamp: new Date().toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    };
    this.store.auditLogs.unshift(newLog);
    this.saveStore(this.store);
  }

  // ==================== DASHBOARD STATS ====================
  getDashboardStats() {
    const students = this.store.users.filter((u) => u.role === 'student');
    const learners = this.store.users.filter((u) => u.role === 'user');
    const pendingSubmissions = this.store.submissions.filter((s) => s.status === 'pending');
    const pendingBookings = this.store.bookings.filter((b) => b.status === 'pending');

    let totalLessons = 0;
    this.store.modules.forEach((m) => {
      totalLessons += m.lessons.length;
    });

    return {
      totalStudents: students.length,
      activeStudents: students.filter((s) => s.status === 'active').length,
      totalUsers: learners.length,
      activeUsers: learners.filter((u) => u.status === 'active').length,
      totalPrograms: this.store.programs.length,
      totalSubjects: this.store.subjects.length,
      totalCourses: this.store.courses.length,
      publishedCourses: this.store.courses.filter((c) => c.status === 'published').length,
      totalVideos: totalLessons + 14, // Simulated Bunny Stream count
      totalResources: this.store.resources.length + 42,
      totalQuizzes: this.store.quizzes.length,
      pendingEvaluations: pendingSubmissions.length,
      pendingBookings: pendingBookings.length,
      upcomingSessions: this.store.bookings.filter((b) => b.status === 'confirmed').length,
    };
  }

  // ==================== CMS OPERATIONS ====================
  getCMSConfig(): CMSLoginPageConfig {
    return { ...this.store.cmsConfig };
  }

  updateCMSConfig(newConfig: Partial<CMSLoginPageConfig>, publish: boolean): CMSLoginPageConfig {
    this.store.cmsConfig = {
      ...this.store.cmsConfig,
      ...newConfig,
      isDraft: !publish,
      publishedAt: publish ? new Date().toLocaleString() : this.store.cmsConfig.publishedAt,
    };
    this.saveStore(this.store);
    this.logAction(
      'CMS',
      publish ? 'CMS Published' : 'CMS Draft Saved',
      `Updated portal branding settings (${publish ? 'Live on Portal' : 'Draft'})`
    );
    return this.store.cmsConfig;
  }

  resetCMSConfig(): CMSLoginPageConfig {
    this.store.cmsConfig = { ...initialCMSConfig };
    this.saveStore(this.store);
    this.logAction('CMS', 'CMS Reset', 'Restored official TREDA design defaults.');
    return this.store.cmsConfig;
  }

  // ==================== ACADEMIC LMS ====================
  getPrograms(): AcademicProgram[] {
    return [...this.store.programs];
  }

  getSubjects(semester?: number): AcademicSubject[] {
    if (semester !== undefined) {
      return this.store.subjects.filter((s) => s.semester === semester);
    }
    return [...this.store.subjects];
  }

  addSubject(subject: Omit<AcademicSubject, 'id'>): AcademicSubject {
    const newSubject: AcademicSubject = {
      ...subject,
      id: `sub_${Date.now()}`,
    };
    this.store.subjects.push(newSubject);
    this.saveStore(this.store);
    this.logAction('Academic LMS', 'Subject Created', `Created ${newSubject.code}: ${newSubject.name}`);
    return newSubject;
  }

  deleteSubject(id: string): void {
    const subject = this.store.subjects.find((s) => s.id === id);
    this.store.subjects = this.store.subjects.filter((s) => s.id !== id);
    this.saveStore(this.store);
    if (subject) {
      this.logAction('Academic LMS', 'Subject Removed', `Deleted subject ${subject.code}`);
    }
  }

  getSubjectResources(subjectId: string): SubjectResource[] {
    return this.store.resources.filter((r) => r.subjectId === subjectId);
  }

  addSubjectResource(resource: Omit<SubjectResource, 'id' | 'dateAdded'>): SubjectResource {
    const newRes: SubjectResource = {
      ...resource,
      id: `res_${Date.now()}`,
      dateAdded: new Date().toISOString().split('T')[0],
    };
    this.store.resources.push(newRes);
    this.saveStore(this.store);
    this.logAction('Academic LMS', 'Resource Added', `Added resource "${newRes.title}" to ${newRes.folderType}`);
    return newRes;
  }

  deleteSubjectResource(id: string): void {
    this.store.resources = this.store.resources.filter((r) => r.id !== id);
    this.saveStore(this.store);
  }

  // ==================== COURSE LMS ====================
  getCourses(): Course[] {
    return [...this.store.courses];
  }

  addCourse(courseData: Omit<Course, 'id' | 'enrolledCount' | 'rating' | 'modulesCount'>): Course {
    const newCourse: Course = {
      ...courseData,
      id: `crs_${Date.now()}`,
      enrolledCount: 0,
      rating: 5.0,
      modulesCount: 0,
    };
    this.store.courses.push(newCourse);
    this.saveStore(this.store);
    this.logAction('Course LMS', 'Course Created', `Created course: ${newCourse.title}`);
    return newCourse;
  }

  toggleCourseStatus(id: string): void {
    const course = this.store.courses.find((c) => c.id === id);
    if (course) {
      course.status = course.status === 'published' ? 'draft' : 'published';
      this.saveStore(this.store);
      this.logAction('Course LMS', 'Status Toggled', `Course ${course.title} set to ${course.status}`);
    }
  }

  deleteCourse(id: string): void {
    const course = this.store.courses.find((c) => c.id === id);
    this.store.courses = this.store.courses.filter((c) => c.id !== id);
    this.saveStore(this.store);
    if (course) {
      this.logAction('Course LMS', 'Course Deleted', `Deleted course ${course.title}`);
    }
  }

  getCourseModules(courseId: string): CourseModule[] {
    return this.store.modules.filter((m) => m.courseId === courseId);
  }

  addLesson(moduleId: string, lesson: Omit<CourseModule['lessons'][0], 'id'>): void {
    const mod = this.store.modules.find((m) => m.id === moduleId);
    if (mod) {
      const newLesson = {
        ...lesson,
        id: `les_${Date.now()}`,
      };
      mod.lessons.push(newLesson);
      this.saveStore(this.store);
      this.logAction('Course LMS', 'Bunny Video Linked', `Added lesson "${newLesson.title}" (ID: ${newLesson.bunnyVideoId})`);
    }
  }

  // ==================== ASSESSMENTS & GRADING ====================
  getSubmissions(): AssessmentSubmission[] {
    return [...this.store.submissions];
  }

  gradeSubmission(id: string, score: number, feedback: string): AssessmentSubmission | null {
    const subm = this.store.submissions.find((s) => s.id === id);
    if (subm) {
      subm.status = 'graded';
      subm.score = score;
      subm.instructorFeedback = feedback;
      subm.gradedAt = new Date().toLocaleString();
      this.saveStore(this.store);
      this.logAction('Grading', 'Submission Graded', `Evaluated ${subm.studentName}: ${score}/${subm.maxScore}`);
      return subm;
    }
    return null;
  }

  getQuizzes(): Quiz[] {
    return [...this.store.quizzes];
  }

  addQuiz(quiz: Omit<Quiz, 'id'>): Quiz {
    const newQuiz: Quiz = {
      ...quiz,
      id: `qz_${Date.now()}`,
    };
    this.store.quizzes.push(newQuiz);
    this.saveStore(this.store);
    this.logAction('Grading', 'Quiz Created', `Created quiz: ${newQuiz.title}`);
    return newQuiz;
  }

  // ==================== BOOKINGS & SESSIONS ====================
  getBookings(): SessionBooking[] {
    return [...this.store.bookings];
  }

  updateBookingStatus(
    id: string,
    status: SessionBooking['status'],
    trainer?: string,
    link?: string
  ): void {
    const booking = this.store.bookings.find((b) => b.id === id);
    if (booking) {
      booking.status = status;
      if (trainer) booking.assignedTrainer = trainer;
      if (link) booking.meetingLink = link;
      this.saveStore(this.store);
      this.logAction('Bookings', 'Booking Updated', `Booking for ${booking.userName} marked as ${status}`);
    }
  }

  // ==================== USERS & STUDENTS ====================
  getUsers(role?: 'student' | 'user'): UserAccount[] {
    if (role) {
      return this.store.users.filter((u) => u.role === role);
    }
    return [...this.store.users];
  }

  toggleUserStatus(id: string): void {
    const user = this.store.users.find((u) => u.id === id);
    if (user) {
      user.status = user.status === 'active' ? 'suspended' : 'active';
      this.saveStore(this.store);
      this.logAction('Security', 'User Status Changed', `User ${user.fullName} (${user.role}) set to ${user.status}`);
    }
  }

  addUser(userData: Omit<UserAccount, 'id' | 'createdAt'>): UserAccount {
    const newUser: UserAccount = {
      ...userData,
      id: `usr_${Date.now()}`,
      createdAt: new Date().toISOString().split('T')[0],
    };
    this.store.users.push(newUser);
    this.saveStore(this.store);
    this.logAction('Security', 'User Created', `Added ${newUser.role} account for ${newUser.fullName}`);
    return newUser;
  }

  // ==================== AUDIT LOGS ====================
  getAuditLogs(): AuditLog[] {
    return [...this.store.auditLogs];
  }
}

export const adminDataService = new AdminDataService();

