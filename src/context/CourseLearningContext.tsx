import React, { createContext, useContext, useState, useEffect } from 'react';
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

interface UserProfileData {
  name: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  qualification: string;
}

interface CourseLearningContextType {
  courses: Course[];
  enrolledCourseIds: string[];
  courseProgress: Record<string, CourseProgress>;
  discussionThreads: DiscussionThread[];
  sessionBookings: SessionBooking[];
  certificates: Certificate[];
  userProfile: UserProfileData;
  activeCourseId: string | null;
  activeModuleId: string | null;
  activeVideoId: string | null;
  enrollCourse: (courseId: string) => boolean;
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
  updateUserProfile: (profile: Partial<UserProfileData>) => void;
  setActiveCourse: (courseId: string | null, moduleId?: string | null, videoId?: string | null) => void;
  generateCertificateForCourse: (courseId: string) => Certificate | null;
}

const CourseLearningContext = createContext<CourseLearningContextType | undefined>(undefined);

const STORAGE_KEY_PREFIX = 'treda_portal_';

export const CourseLearningProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const currentUser = authService.getCurrentUser();

  // 1. Enrolled Courses
  const [enrolledCourseIds, setEnrolledCourseIds] = useState<string[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}enrolled`);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* ignore */ }
    }
    // Default enrolled course for demonstration
    return ['course_addiction_counselling'];
  });

  // 2. Course Progress Map
  const [courseProgress, setCourseProgress] = useState<Record<string, CourseProgress>>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}progress`);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* ignore */ }
    }
    // Initial progress with Module 1 completed, Module 2 in progress
    return {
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
    };
  });

  // 3. Discussion Threads
  const [discussionThreads, setDiscussionThreads] = useState<DiscussionThread[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}discussions`);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* ignore */ }
    }
    return INITIAL_DISCUSSION_THREADS;
  });

  // 4. Session Bookings
  const [sessionBookings, setSessionBookings] = useState<SessionBooking[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}bookings`);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* ignore */ }
    }
    return [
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
    ];
  });

  // 5. Certificates Earned
  const [certificates, setCertificates] = useState<Certificate[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}certificates`);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* ignore */ }
    }
    return [];
  });

  // 6. User Profile Information
  const [userProfile, setUserProfile] = useState<UserProfileData>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}user_profile`);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* ignore */ }
    }
    return {
      name: currentUser?.name || 'Anita Sharma',
      email: currentUser?.email || 'learner@treda.org',
      phone: currentUser?.phone || '+91 98450 12345',
      dateOfBirth: currentUser?.dateOfBirth || '1996-08-15',
      address: currentUser?.address || 'Koramangala 4th Block, Bengaluru, Karnataka 560034',
      qualification: currentUser?.qualification || 'BA in Applied Psychology (Bangalore University)',
    };
  });

  // Navigation State inside learning player
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeModuleId, setActiveModuleId] = useState<string | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  // Sync to local storage
  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}enrolled`, JSON.stringify(enrolledCourseIds));
  }, [enrolledCourseIds]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}progress`, JSON.stringify(courseProgress));
  }, [courseProgress]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}discussions`, JSON.stringify(discussionThreads));
  }, [discussionThreads]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}bookings`, JSON.stringify(sessionBookings));
  }, [sessionBookings]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}certificates`, JSON.stringify(certificates));
  }, [certificates]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}user_profile`, JSON.stringify(userProfile));
  }, [userProfile]);

  const enrollCourse = (courseId: string): boolean => {
    if (enrolledCourseIds.includes(courseId)) return false;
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

  const isEnrolled = (courseId: string): boolean => enrolledCourseIds.includes(courseId);

  const getProgress = (courseId: string): CourseProgress | null => courseProgress[courseId] || null;

  const calculateModuleProgressPercentage = (courseId: string, moduleId: string): number => {
    const course = DEMO_COURSES.find((c) => c.id === courseId);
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
    const course = DEMO_COURSES.find((c) => c.id === courseId);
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
    const course = DEMO_COURSES.find((c) => c.id === courseId);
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
        courses: DEMO_COURSES,
        enrolledCourseIds,
        courseProgress,
        discussionThreads,
        sessionBookings,
        certificates,
        userProfile,
        activeCourseId,
        activeModuleId,
        activeVideoId,
        enrollCourse,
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

