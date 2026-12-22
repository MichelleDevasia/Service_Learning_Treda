import React, { createContext, useContext, useState, useEffect } from 'react';
import type { UserProfile } from '../types/auth';
import type {
  Course,
  CourseProgress,
  DiscussionThread,
  DiscussionReply,
  SessionBooking,
  CourseFeedback,
  Certificate,
} from '../types/course';
import { DEMO_COURSES, INITIAL_DISCUSSION_THREADS } from '../data/coursesData';
import { authService } from '../services/authService';

function profileFields(user: UserProfile): UserProfileData {
  return {
    name: user.name, email: user.email, phone: user.phone ?? '',
    dateOfBirth: user.dateOfBirth ?? '', address: user.address ?? '',
    qualification: user.qualification ?? '',
  };
}

interface UserProfileData {
  name: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  qualification: string;
}

export interface LearnerLessonDetail {
  id: string;
  moduleId: string;
  title: string;
  description?: string | null;
  lessonType: 'video' | 'document' | 'text' | 'external_resource';
  sequenceOrder: number;
  durationSeconds?: number | null;
  videoProvider?: string | null;
  bunnyVideoId?: string | null;
  videoResolution?: string | null;
  isTranscoded: boolean;
  resourceUrl?: string | null;
  contentText?: string | null;
  keyTakeaways: string[];
  materials: Array<{
    id: string;
    materialType: 'video' | 'document' | 'link';
    title: string;
    description?: string | null;
    fileUrl?: string | null;
    videoProvider?: string | null;
    bunnyVideoId?: string | null;
    fileType?: string | null;
    fileSize?: string | null;
    languageCode: string;
  }>;
}

export interface BackendCourseProgress {
  courseId: string;
  courseTitle: string;
  enrolmentStatus: string;
  enrolledAt?: string | null;
  totalActivities: number;
  completedActivities: number;
  pendingActivities: number;
  progressPercentage: number;
  isCompleted: boolean;
  completedAt?: string | null;
  modules: Array<{
    moduleId: string;
    title: string;
    sequenceOrder: number;
    totalActivities: number;
    completedActivities: number;
    pendingActivities: number;
    progressPercentage: number;
    isCompleted: boolean;
    completedAt?: string | null;
    lessons: Array<{
      lessonId: string;
      moduleId: string;
      title: string;
      lessonType: string;
      isCompleted: boolean;
      completedAt?: string | null;
      pendingReason?: string | null;
    }>;
  }>;
}

interface CourseLearningContextType {
  courses: Course[];
  enrolledCourseIds: string[];
  courseProgress: Record<string, CourseProgress>;
  backendCourseProgress: Record<string, BackendCourseProgress>;
  discussionThreads: DiscussionThread[];
  sessionBookings: SessionBooking[];
  certificates: Certificate[];
  userProfile: UserProfileData;
  activeCourseId: string | null;
  activeModuleId: string | null;
  activeVideoId: string | null;
  courseError: string | null;
  isLoadingCourses: boolean;
  loadCourseDetail: (courseId: string) => Promise<Course | null>;
  loadCourseProgress: (courseId: string) => Promise<BackendCourseProgress | null>;
  completeTextOrExternalLesson: (courseId: string, lessonId: string) => Promise<BackendCourseProgress | null>;
  loadLessonDetail: (courseId: string, lessonId: string) => Promise<LearnerLessonDetail>;
  enrollCourse: (courseId: string) => Promise<boolean>;
  cancelEnrolment: (courseId: string) => Promise<boolean>;
  isEnrolled: (courseId: string) => boolean;
  getProgress: (courseId: string) => CourseProgress | null;
  calculateCourseProgressPercentage: (courseId: string) => number;
  calculateModuleProgressPercentage: (courseId: string, moduleId: string) => number;
  markVideoCompleted: (courseId: string, videoId: string) => void;
  submitAssignment: (courseId: string, assignmentId: string, fileName: string, content?: string) => void;
  submitModuleQuiz: (courseId: string, quizId: string, score: number) => void;
  submitFinalAssessment: (courseId: string, score: number) => { passed: boolean; score: number };
  submitCourseFeedback: (feedback: Omit<CourseFeedback, 'submittedAt'>) => void;
  addDiscussionThread: (courseId: string, title: string, content: string, tags: string[], moduleId?: string) => void;
  addDiscussionReply: (threadId: string, content: string) => void;
  upvoteDiscussion: (threadId: string) => void;
  bookTrainerSession: (trainerId: string, trainerName: string, date: string, timeSlot: string, notes: string) => SessionBooking;
  acceptSavedProfile: (profile: UserProfile) => void;
  updateUserProfile: (profile: Partial<UserProfileData>) => void;
  setActiveCourse: (courseId: string | null, moduleId?: string | null, videoId?: string | null) => void;
  generateCertificateForCourse: (courseId: string) => Certificate | null;
}

const CourseLearningContext = createContext<CourseLearningContextType | undefined>(undefined);

const STORAGE_KEY_PREFIX = 'treda_portal_';

export const CourseLearningProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const useBackend = authService.isBackendConfigured();
  const currentUser = authService.getCurrentUser();
  const currentUserId = currentUser?.id || null;
  const userScopeKey = currentUserId
    ? `${STORAGE_KEY_PREFIX}u_${currentUserId}_`
    : `${STORAGE_KEY_PREFIX}guest_`;

  const [backendCourses, setBackendCourses] = useState<Course[]>([]);
  const [backendCourseProgress, setBackendCourseProgress] = useState<Record<string, BackendCourseProgress>>({});
  const [enrolmentIdsByCourse, setEnrolmentIdsByCourse] = useState<Record<string, string>>({});
  const [courseError, setCourseError] = useState<string | null>(null);
  const [isLoadingCourses, setIsLoadingCourses] = useState<boolean>(useBackend);

  // 1. Enrolled Courses
  const [enrolledCourseIds, setEnrolledCourseIds] = useState<string[]>(() => {
    if (useBackend) return [];
    const saved = localStorage.getItem(`${userScopeKey}enrolled`);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* ignore */ }
    }
    return ['course_addiction_counselling'];
  });

  // 2. Course Progress Map (isolated per authenticated user)
  const [courseProgress, setCourseProgress] = useState<Record<string, CourseProgress>>({});

  // 3. Discussion Threads (isolated per authenticated user)
  const [discussionThreads, setDiscussionThreads] = useState<DiscussionThread[]>([]);

  // 4. Session Bookings (isolated per authenticated user)
  const [sessionBookings, setSessionBookings] = useState<SessionBooking[]>([]);

  // 5. Certificates Earned (isolated per authenticated user)
  const [certificates, setCertificates] = useState<Certificate[]>([]);

  // 6. User Profile Information (isolated per authenticated user)
  const [userProfile, setUserProfile] = useState<UserProfileData>({
    name: currentUser?.name || (useBackend ? 'Learner' : 'Anita Sharma'),
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    dateOfBirth: currentUser?.dateOfBirth || '',
    address: currentUser?.address || '',
    qualification: currentUser?.qualification || '',
  });

  // Reload user-scoped temporary localStorage state whenever the authenticated user changes
  useEffect(() => {
    const readScoped = <T,>(suffix: string, fallback: T): T => {
      const saved = localStorage.getItem(`${userScopeKey}${suffix}`);
      if (saved) {
        try {
          return JSON.parse(saved) as T;
        } catch {
          /* ignore */
        }
      }
      return fallback;
    };

    if (!useBackend) {
      setEnrolledCourseIds(readScoped('enrolled', ['course_addiction_counselling']));
    }
    setCourseProgress(
      readScoped<Record<string, CourseProgress>>(
        'progress',
        useBackend
          ? {}
          : {
              course_addiction_counselling: {
                courseId: 'course_addiction_counselling',
                enrolledDate: '15 Oct 2026',
                completedVideoIds: ['v_mod1_1', 'v_mod1_2'],
                submittedAssignmentIds: ['asg_mod1_1'],
                assignmentSubmissions: {
                  asg_mod1_1: {
                    submittedAt: '18 Oct 2026',
                    fileName: 'Diagnostic_Differentiation_Anita_Sharma.pdf',
                    content: 'Detailed diagnostic assessment submitted.',
                  },
                },
                completedQuizIds: ['quiz_mod1_1'],
                quizScores: { quiz_mod1_1: 100 },
                isCompleted: false,
              },
            }
      )
    );
    setDiscussionThreads(readScoped('discussions', useBackend ? [] : INITIAL_DISCUSSION_THREADS));
    setSessionBookings(
      readScoped(
        'bookings',
        useBackend
          ? []
          : [
              {
                id: 'book_sample_01',
                trainerId: 'trainer_1',
                trainerName: 'Dr. Thomas Mathew, MD, DPM',
                date: '2026-11-06',
                timeSlot: '10:00 AM – 11:00 AM',
                learnerName: currentUser?.name || 'Anita Sharma',
                learnerEmail: currentUser?.email || 'learner@treda.org',
                notes: 'Discussion regarding managing dual diagnosis withdrawal cases in community clinics.',
                status: 'Confirmed',
                bookedAt: '31 Oct 2026',
              },
            ]
      )
    );
    setCertificates(useBackend ? [] : readScoped('certificates', []));
    setUserProfile(
      useBackend && currentUser ? profileFields(currentUser) : readScoped('user_profile', {
        name: currentUser?.name || (useBackend ? 'Learner' : 'Anita Sharma'),
        email: currentUser?.email || '',
        phone: currentUser?.phone || '',
        dateOfBirth: currentUser?.dateOfBirth || '',
        address: currentUser?.address || '',
        qualification: currentUser?.qualification || '',
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userScopeKey, useBackend]);

  // Navigation State inside learning player
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeModuleId, setActiveModuleId] = useState<string | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  // Sync to local storage (course enrolments only synced in local mock mode)
  useEffect(() => {
    if (!useBackend) {
      localStorage.setItem(`${userScopeKey}enrolled`, JSON.stringify(enrolledCourseIds));
    }
  }, [enrolledCourseIds, useBackend, userScopeKey]);

  const mapBackendCourse = (
    c: {
      id: string;
      title: string;
      slug: string;
      accessEndsAt?: string | null;
      accessDays?: number | null;
      categoryName: string;
      shortDescription?: string | null;
      description?: string | null;
      summary?: string | null;
      thumbnailUrl?: string | null;
      difficultyLevel: 'Beginner' | 'Intermediate' | 'Advanced';
      supportedLanguages: string[];
      estimatedHours: number;
      enrolledCount: number;
      completedCount?: number;
      averageCompletionSeconds?: number | null;
      learningOutcomes: string[];
      prerequisites: string[];
      instructors: Array<{ displayName: string; designation?: string | null; organization?: string | null; bio?: string | null; avatarUrl?: string | null }>;
    },
    modulesRaw: Array<{
      id: string;
      sequenceOrder: number;
      title: string;
      description?: string | null;
      estimatedMinutes?: number | null;
      lessons: Array<{
        id: string;
        title: string;
        description?: string | null;
        lessonType: string;
        durationSeconds?: number | null;
        videoProvider?: string | null;
        bunnyVideoId?: string | null;
        resourceUrl?: string | null;
        keyTakeaways: string[];
      }>;
    }> = []
  ): Course => {
    const inst = c.instructors[0];
    return {
      id: c.id,
      title: c.title,
      slug: c.slug,
      accessEndsAt: c.accessEndsAt,
      accessDays: c.accessDays,
      category: c.categoryName || 'General',
      shortDescription: c.shortDescription || c.description || '',
      fullDescription: c.description || c.shortDescription || '',
      summary: c.summary || '',
      thumbnail: c.thumbnailUrl || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80',
      level: c.difficultyLevel,
      languages: c.supportedLanguages?.length ? c.supportedLanguages : ['English'],
      estimatedHours: c.estimatedHours,
      enrolledCount: c.enrolledCount,
      completedCount: typeof c.completedCount === 'number' ? c.completedCount : null,
      averageCompletionSeconds: c.averageCompletionSeconds ?? null,
      rating: null,
      ratingCount: 0,
      instructor: {
        name: inst?.displayName || 'TREDA Faculty',
        role: inst?.designation || 'Course Instructor',
        organization: inst?.organization || 'TREDA Research Association',
        avatarUrl: inst?.avatarUrl || undefined,
        bio: inst?.bio || '',
      },
      modules: modulesRaw.map((m) => ({
        id: m.id,
        number: m.sequenceOrder,
        title: m.title,
        description: m.description || '',
        estimatedMinutes: m.estimatedMinutes || 30,
        videos: m.lessons.map((l) => ({
          lessonType: l.lessonType,
          id: l.id,
          title: l.title,
          durationMinutes: l.durationSeconds ? Math.max(1, Math.round(l.durationSeconds / 60)) : 15,
          durationFormatted: l.durationSeconds ? `${Math.max(1, Math.round(l.durationSeconds / 60))}m` : '15m',
          videoUrl: l.resourceUrl || (l.bunnyVideoId ? `bunny://${l.bunnyVideoId}` : ''),
          videoProvider: l.videoProvider === 'html5' ? 'html5' : 'youtube',
          description: l.description || '',
          keyTakeaways: l.keyTakeaways || [],
        })),
        assignments: [],
        quizzes: [],
      })),
      learningOutcomes: c.learningOutcomes || [],
      prerequisites: c.prerequisites || [],
      finalAssessment: {
        id: `fa_${c.id}`,
        courseId: c.id,
        title: `${c.title} Final Assessment`,
        instructions: 'Complete all course modules before attempting the final assessment.',
        durationMinutes: 30,
        totalMarks: 100,
        passingPercentage: 70,
        questions: [],
      },
    };
  };

  const [enrolmentRevision, setEnrolmentRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setEnrolmentRevision(n => n + 1);
    window.addEventListener('treda-enrolled-community', refresh);
    return () => window.removeEventListener('treda-enrolled-community', refresh);
  }, []);

  useEffect(() => {
    if (!useBackend || !currentUserId) return;
    let mounted = true;
    setIsLoadingCourses(true);
    setCourseError(null);

    Promise.all([
      authService.request<Array<Parameters<typeof mapBackendCourse>[0]>>('/api/v1/courses'),
      authService.request<
        Array<{
          id: string;
          courseId: string;
          status: string;
          enrolledAt: string;
          completedAt?: string | null;
          accessDeadline?: string | null;
          accessExpired?: boolean;
          progressPercentage?: number;
          completedActivities?: number;
          totalActivities?: number;
          isCompleted?: boolean;
        }>
      >('/api/v1/courses/enrolments/me'),
    ])
      .then(([coursesRaw, enrolmentsRaw]) => {
        if (!mounted) return;
        const activeEnrols = enrolmentsRaw.filter(
          (e) => e.status === 'active' || e.status === 'completed'
        );
        setBackendCourses(coursesRaw.map(c => {
          const enrolment = activeEnrols.find(item => item.courseId === c.id);
          return { ...mapBackendCourse(c), accessDeadline: enrolment?.accessDeadline, accessExpired: enrolment?.accessExpired };
        }));
        setEnrolledCourseIds(activeEnrols.map((e) => e.courseId));
        const idMap: Record<string, string> = {};
        for (const e of activeEnrols) {
          idMap[e.courseId] = e.id;
        }
        setEnrolmentIdsByCourse(idMap);
        setCourseProgress((prev) => {
          const next = { ...prev };
          for (const e of enrolmentsRaw) {
            if (e.status === 'active' || e.status === 'completed') {
              const existing = next[e.courseId];
              next[e.courseId] = {
                ...(existing || {
                  courseId: e.courseId,
                  enrolledDate: e.enrolledAt.slice(0, 10),
                  completedVideoIds: [],
                  submittedAssignmentIds: [],
                  completedQuizIds: [],
                  quizScores: {},
                }),
                enrolledDate: e.enrolledAt.slice(0, 10),
                progressPercentage: e.progressPercentage ?? existing?.progressPercentage ?? 0,
                completedActivities: e.completedActivities ?? existing?.completedActivities ?? 0,
                totalActivities: e.totalActivities ?? existing?.totalActivities ?? 0,
                completedAt: e.completedAt ?? existing?.completedAt ?? null,
                isCompleted: Boolean(e.isCompleted || e.status === 'completed'),
              };
            }
          }
          return next;
        });
      })
      .catch((err) => {
        if (!mounted) return;
        setCourseError(err instanceof Error ? err.message : 'Failed to load courses.');
        setBackendCourses([]);
      })
      .finally(() => {
        if (mounted) setIsLoadingCourses(false);
      });

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useBackend, currentUserId, enrolmentRevision]);

  const loadCourseProgress = async (courseId: string): Promise<BackendCourseProgress | null> => {
    if (!useBackend) return null;
    try {
      const prog = await authService.request<BackendCourseProgress>(
        `/api/v1/courses/${courseId}/progress`
      );
      setBackendCourseProgress((prev) => ({ ...prev, [courseId]: prog }));
      setCourseProgress((prev) => ({
        ...prev,
        [courseId]: {
          ...(prev[courseId] || {
            courseId,
            enrolledDate: (prog.enrolledAt || new Date().toISOString()).slice(0, 10),
            completedVideoIds: [],
            submittedAssignmentIds: [],
            completedQuizIds: [],
            quizScores: {},
          }),
          progressPercentage: prog.progressPercentage,
          completedActivities: prog.completedActivities,
          totalActivities: prog.totalActivities,
          completedAt: prog.completedAt ?? null,
          isCompleted: prog.isCompleted,
        },
      }));
      return prog;
    } catch {
      return null;
    }
  };

  const completeTextOrExternalLesson = async (
    courseId: string,
    lessonId: string
  ): Promise<BackendCourseProgress | null> => {
    if (!useBackend) return null;
    const prog = await authService.request<BackendCourseProgress>(
      `/api/v1/courses/${courseId}/lessons/${lessonId}/complete`,
      { method: 'POST' }
    );
    setBackendCourseProgress((prev) => ({ ...prev, [courseId]: prog }));
    setCourseProgress((prev) => ({
      ...prev,
      [courseId]: {
        ...(prev[courseId] || {
          courseId,
          enrolledDate: (prog.enrolledAt || new Date().toISOString()).slice(0, 10),
          completedVideoIds: [],
          submittedAssignmentIds: [],
          completedQuizIds: [],
          quizScores: {},
        }),
        progressPercentage: prog.progressPercentage,
        completedActivities: prog.completedActivities,
        totalActivities: prog.totalActivities,
        completedAt: prog.completedAt ?? null,
        isCompleted: prog.isCompleted,
      },
    }));
    return prog;
  };

  const loadCourseDetail = async (courseId: string): Promise<Course | null> => {
    if (!useBackend) {
      return DEMO_COURSES.find((c) => c.id === courseId) || null;
    }
    try {
      setCourseError(null);
      const detail = await authService.request<{
        course: Parameters<typeof mapBackendCourse>[0];
        isEnrolled: boolean;
        accessDeadline?: string | null;
        accessExpired?: boolean;
        modules: Parameters<typeof mapBackendCourse>[1];
      }>(`/api/v1/courses/${courseId}`);
      const mapped = { ...mapBackendCourse(detail.course, detail.modules),
        accessDeadline: detail.accessDeadline, accessExpired: detail.accessExpired };
      setBackendCourses((prev) => prev.map((c) => (c.id === mapped.id ? mapped : c)));
      if (detail.isEnrolled && !enrolledCourseIds.includes(mapped.id)) {
        setEnrolledCourseIds((prev) => [...prev, mapped.id]);
      }
      return mapped;
    } catch (err) {
      setCourseError(err instanceof Error ? err.message : 'Failed to load course details.');
      return null;
    }
  };

  useEffect(() => {
    localStorage.setItem(`${userScopeKey}progress`, JSON.stringify(courseProgress));
  }, [courseProgress, userScopeKey]);

  useEffect(() => {
    localStorage.setItem(`${userScopeKey}discussions`, JSON.stringify(discussionThreads));
  }, [discussionThreads, userScopeKey]);

  useEffect(() => {
    localStorage.setItem(`${userScopeKey}bookings`, JSON.stringify(sessionBookings));
  }, [sessionBookings, userScopeKey]);

  useEffect(() => {
    if (!useBackend) localStorage.setItem(`${userScopeKey}certificates`, JSON.stringify(certificates));
  }, [certificates, userScopeKey, useBackend]);

  useEffect(() => {
    if (!useBackend) localStorage.setItem(`${userScopeKey}user_profile`, JSON.stringify(userProfile));
  }, [userProfile, userScopeKey, useBackend]);

  const loadLessonDetail = async (courseId: string, lessonId: string): Promise<LearnerLessonDetail> => {
    if (!useBackend) {
      const course = DEMO_COURSES.find((c) => c.id === courseId);
      const vid = course?.modules.flatMap((m) => m.videos).find((v) => v.id === lessonId);
      if (!vid) {
        throw new Error('Lesson not found.');
      }
      return {
        id: vid.id,
        moduleId: '',
        title: vid.title,
        description: vid.description,
        lessonType: 'video',
        sequenceOrder: 1,
        durationSeconds: vid.durationMinutes * 60,
        videoProvider: vid.videoProvider,
        resourceUrl: vid.videoUrl,
        isTranscoded: true,
        keyTakeaways: vid.keyTakeaways || [],
        materials: [],
      };
    }
    return authService.request<LearnerLessonDetail>(
      `/api/v1/courses/${courseId}/lessons/${lessonId}`
    );
  };

  const enrollCourse = async (courseId: string): Promise<boolean> => {
    if (enrolledCourseIds.includes(courseId)) return false;

    if (useBackend) {
      try {
        setCourseError(null);
        const created = await authService.request<{ id: string; accessDeadline?: string | null; accessExpired?: boolean }>(`/api/v1/courses/${courseId}/enrol`, {
          method: 'POST',
        });
        setBackendCourses(items => items.map(item => item.id === courseId ? {
          ...item, accessDeadline: created.accessDeadline, accessExpired: created.accessExpired,
        } : item));
        setEnrolledCourseIds((prev) => [...prev, courseId]);
        setEnrolmentIdsByCourse((prev) => ({ ...prev, [courseId]: created.id }));
        setCourseProgress((prev) => ({
          ...prev,
          [courseId]: {
            courseId,
            enrolledDate: new Date().toISOString().slice(0, 10),
            completedVideoIds: [],
            submittedAssignmentIds: [],
            completedQuizIds: [],
            quizScores: {},
            isCompleted: false,
          },
        }));
        await loadCourseDetail(courseId);
        return true;
      } catch (err) {
        setCourseError(err instanceof Error ? err.message : 'Failed to enrol in course.');
        return false;
      }
    }

    setEnrolledCourseIds((prev) => [...prev, courseId]);
    setCourseProgress((prev) => ({
      ...prev,
      [courseId]: {
        courseId,
        enrolledDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
        completedVideoIds: [],
        submittedAssignmentIds: [],
        completedQuizIds: [],
        quizScores: {},
        isCompleted: false,
      },
    }));
    return true;
  };

  const cancelEnrolment = async (courseId: string): Promise<boolean> => {
    if (!enrolledCourseIds.includes(courseId)) return false;

    if (useBackend) {
      const enrolmentId = enrolmentIdsByCourse[courseId];
      if (!enrolmentId) {
        setCourseError('Active enrolment record ID not found. Please refresh and try again.');
        return false;
      }
      try {
        setCourseError(null);
        await authService.request(`/api/v1/courses/enrolments/${enrolmentId}/cancel`, {
          method: 'POST',
        });
        setEnrolledCourseIds((prev) => prev.filter((id) => id !== courseId));
        setEnrolmentIdsByCourse((prev) => {
          const next = { ...prev };
          delete next[courseId];
          return next;
        });
        setCourseProgress((prev) => {
          const next = { ...prev };
          delete next[courseId];
          return next;
        });
        await loadCourseDetail(courseId);
        return true;
      } catch (err) {
        setCourseError(err instanceof Error ? err.message : 'Failed to cancel course enrolment.');
        return false;
      }
    }

    setEnrolledCourseIds((prev) => prev.filter((id) => id !== courseId));
    return true;
  };

  const isEnrolled = (courseId: string): boolean => enrolledCourseIds.includes(courseId);

  const getProgress = (courseId: string): CourseProgress | null => courseProgress[courseId] || null;

  const activeCoursesList = useBackend ? backendCourses : DEMO_COURSES;

  const calculateModuleProgressPercentage = (courseId: string, moduleId: string): number => {
    if (useBackend) {
      const bp = backendCourseProgress[courseId];
      const mod = bp?.modules.find((m) => m.moduleId === moduleId);
      if (mod) return mod.isCompleted ? 100 : Math.min(99, Math.round(mod.progressPercentage));
      return 0;
    }
    const course = activeCoursesList.find((c) => c.id === courseId);
    if (!course) return 0;
    const module = course.modules.find((m) => m.id === moduleId);
    if (!module) return 0;

    const prog = courseProgress[courseId];
    if (!prog) return 0;

    let totalItems = module.videos.length + module.assignments.length + module.quizzes.length;
    if (totalItems === 0) return 0;

    let completedItems = 0;
    module.videos.forEach((v) => {
      if (prog.completedVideoIds.includes(v.id)) completedItems++;
    });
    module.assignments.forEach((a) => {
      if (prog.submittedAssignmentIds.includes(a.id)) completedItems++;
    });
    module.quizzes.forEach((q) => {
      if (prog.completedQuizIds.includes(q.id)) completedItems++;
    });

    return Math.round((completedItems / totalItems) * 100);
  };

  const calculateCourseProgressPercentage = (courseId: string): number => {
    if (useBackend) {
      const bp = backendCourseProgress[courseId];
      if (bp) return bp.isCompleted ? 100 : Math.min(99, Math.round(bp.progressPercentage));
      const cp = courseProgress[courseId];
      if (cp?.isCompleted) return 100;
      if (typeof cp?.progressPercentage === 'number') return Math.min(99, Math.round(cp.progressPercentage));
      return 0;
    }
    const course = activeCoursesList.find((c) => c.id === courseId);
    if (!course) return 0;

    const prog = courseProgress[courseId];
    if (!prog) return 0;

    if (prog.isCompleted) return 100;

    let totalActivities = 0;
    let completedActivities = 0;

    course.modules.forEach((mod) => {
      totalActivities += mod.videos.length + mod.assignments.length + mod.quizzes.length;
      mod.videos.forEach((v) => {
        if (prog.completedVideoIds.includes(v.id)) completedActivities++;
      });
      mod.assignments.forEach((a) => {
        if (prog.submittedAssignmentIds.includes(a.id)) completedActivities++;
      });
      mod.quizzes.forEach((q) => {
        if (prog.completedQuizIds.includes(q.id)) completedActivities++;
      });
    });

    if (totalActivities === 0) return 0;
    return Math.min(99, Math.round((completedActivities / totalActivities) * 100));
  };

  const markVideoCompleted = (courseId: string, videoId: string) => {
    if (useBackend) return;
    setCourseProgress((prev) => {
      const current = prev[courseId] || {
        courseId,
        enrolledDate: new Date().toLocaleDateString('en-GB'),
        completedVideoIds: [],
        submittedAssignmentIds: [],
        completedQuizIds: [],
        quizScores: {},
        isCompleted: false,
      };

      if (current.completedVideoIds.includes(videoId)) return prev;

      return {
        ...prev,
        [courseId]: {
          ...current,
          completedVideoIds: [...current.completedVideoIds, videoId],
        },
      };
    });
  };

  const submitAssignment = (courseId: string, assignmentId: string, fileName: string, content?: string) => {
    setCourseProgress((prev) => {
      const current = prev[courseId] || {
        courseId,
        enrolledDate: new Date().toLocaleDateString('en-GB'),
        completedVideoIds: [],
        submittedAssignmentIds: [],
        completedQuizIds: [],
        quizScores: {},
        isCompleted: false,
      };

      return {
        ...prev,
        [courseId]: {
          ...current,
          submittedAssignmentIds: Array.from(new Set([...current.submittedAssignmentIds, assignmentId])),
          assignmentSubmissions: {
            ...current.assignmentSubmissions,
            [assignmentId]: {
              submittedAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
              fileName,
              content,
            },
          },
        },
      };
    });
  };

  const submitModuleQuiz = (courseId: string, quizId: string, score: number) => {
    setCourseProgress((prev) => {
      const current = prev[courseId] || {
        courseId,
        enrolledDate: new Date().toLocaleDateString('en-GB'),
        completedVideoIds: [],
        submittedAssignmentIds: [],
        completedQuizIds: [],
        quizScores: {},
        isCompleted: false,
      };

      return {
        ...prev,
        [courseId]: {
          ...current,
          completedQuizIds: Array.from(new Set([...current.completedQuizIds, quizId])),
          quizScores: {
            ...current.quizScores,
            [quizId]: score,
          },
        },
      };
    });
  };

  const generateCertificateForCourse = (courseId: string): Certificate | null => {
    const course = activeCoursesList.find((c) => c.id === courseId);
    if (!course) return null;

    const certId = `CERT-TREDA-${courseId.toUpperCase().slice(-6)}-${Date.now().toString().slice(-4)}`;
    const newCert: Certificate = {
      id: certId,
      courseId,
      courseTitle: course.title,
      learnerName: userProfile.name,
      issueDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' }),
      certificateNumber: certId,
      verificationCode: `TRD-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
      organization: 'Training and Research Development Association (TREDA), Bangalore',
      signatoryName: 'Rev. Fr. Director & Dr. Thomas Mathew',
      signatoryTitle: 'Clinical Directorate & Chairman, TREDA Academic Council',
    };

    setCertificates((prev) => {
      if (prev.some((c) => c.courseId === courseId)) return prev;
      return [...prev, newCert];
    });

    return newCert;
  };

  const submitFinalAssessment = (courseId: string, score: number): { passed: boolean; score: number } => {
    if (useBackend) throw new Error('Course finals require server grading.');
    const passed = score >= 70;
    setCourseProgress((prev) => {
      const current = prev[courseId] || {
        courseId,
        enrolledDate: new Date().toLocaleDateString('en-GB'),
        completedVideoIds: [],
        submittedAssignmentIds: [],
        completedQuizIds: [],
        quizScores: {},
        isCompleted: false,
      };

      let certId = current.certificateId;
      if (passed && !certId) {
        const cert = generateCertificateForCourse(courseId);
        certId = cert?.id;
      }

      return {
        ...prev,
        [courseId]: {
          ...current,
          finalAssessmentAttempted: true,
          finalAssessmentScore: score,
          isCompleted: passed,
          completedDate: passed ? new Date().toLocaleDateString('en-GB') : undefined,
          certificateId: certId,
        },
      };
    });

    return { passed, score };
  };

  const submitCourseFeedback = (feedback: Omit<CourseFeedback, 'submittedAt'>) => {
    setCourseProgress((prev) => {
      const current = prev[feedback.courseId];
      if (!current) return prev;
      return {
        ...prev,
        [feedback.courseId]: {
          ...current,
          feedbackSubmitted: true,
        },
      };
    });
  };

  const addDiscussionThread = (
    courseId: string,
    title: string,
    content: string,
    tags: string[],
    moduleId?: string
  ) => {
    const newThread: DiscussionThread = {
      id: `thread_${Date.now()}`,
      courseId,
      moduleId,
      authorName: userProfile.name,
      authorRole: 'Learner',
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      title,
      content,
      upvotes: 1,
      tags: tags.length ? tags : ['General Doubt'],
      replies: [],
    };
    setDiscussionThreads((prev) => [newThread, ...prev]);
  };

  const addDiscussionReply = (threadId: string, content: string) => {
    const newReply: DiscussionReply = {
      id: `rep_${Date.now()}`,
      threadId,
      authorName: userProfile.name,
      authorRole: 'Learner',
      date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      content,
      isInstructor: false,
    };

    setDiscussionThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, replies: [...t.replies, newReply] } : t))
    );
  };

  const upvoteDiscussion = (threadId: string) => {
    setDiscussionThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, upvotes: t.upvotes + 1 } : t))
    );
  };

  const bookTrainerSession = (
    trainerId: string,
    trainerName: string,
    date: string,
    timeSlot: string,
    notes: string
  ): SessionBooking => {
    const booking: SessionBooking = {
      id: `book_${Date.now()}`,
      trainerId,
      trainerName,
      date,
      timeSlot,
      learnerName: userProfile.name,
      learnerEmail: userProfile.email,
      notes,
      status: 'Confirmed',
      bookedAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    };
    setSessionBookings((prev) => [booking, ...prev]);
    return booking;
  };

  const updateUserProfile = (updated: Partial<UserProfileData>) => {
    setUserProfile((prev) => ({ ...prev, ...updated }));
  };

  const setActiveCourse = (
    courseId: string | null,
    moduleId: string | null = null,
    videoId: string | null = null
  ) => {
    setActiveCourseId(courseId);
    setActiveModuleId(moduleId);
    setActiveVideoId(videoId);
  };

  return (
    <CourseLearningContext.Provider
      value={{
        courses: activeCoursesList,
        enrolledCourseIds,
        courseProgress,
        backendCourseProgress,
        loadCourseProgress,
        completeTextOrExternalLesson,
        discussionThreads,
        sessionBookings,
        certificates,
        userProfile,
        activeCourseId,
        activeModuleId,
        activeVideoId,
        courseError,
        isLoadingCourses,
        loadCourseDetail,
        loadLessonDetail,
        enrollCourse,
        cancelEnrolment,
        isEnrolled,
        getProgress,
        calculateCourseProgressPercentage,
        calculateModuleProgressPercentage,
        markVideoCompleted,
        submitAssignment,
        submitModuleQuiz,
        submitFinalAssessment,
        submitCourseFeedback,
        addDiscussionThread,
        addDiscussionReply,
        upvoteDiscussion,
        bookTrainerSession,
        acceptSavedProfile: (profile) => {
          if (profile.id !== currentUserId) return;
          authService.acceptSavedProfile(profile);
          setUserProfile(profileFields(profile));
        },
        updateUserProfile,
        setActiveCourse,
        generateCertificateForCourse,
      }}
    >
      {children}
    </CourseLearningContext.Provider>
  );
};

export const useCourseLearning = () => {
  const context = useContext(CourseLearningContext);
  if (!context) {
    throw new Error('useCourseLearning must be used within a CourseLearningProvider');
  }
  return context;
};

