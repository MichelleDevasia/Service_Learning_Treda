import React, { createContext, useContext, useState, useEffect } from 'react';
import type {
  SemesterId,
  Subject,
  SubjectResourceCategory,
  AcademicEvent,
  ToDoTask,
  QuizSubmission,
} from '../types/student';
import {
  MSW_SUBJECTS,
  ACADEMIC_CALENDAR_EVENTS,
  INITIAL_STUDENT_TODOS,
  SAMPLE_STUDENT_PROFILE,
} from '../data/studentData';
import { authService } from '../services/authService';

interface StudentProfileView {
  id: string;
  name: string;
  email: string;
  studentId: string;
  programme: string;
  programmeCode: string;
  department: string;
  academicYear: string;
  currentSemester: string;
  affiliatedUniversity: string;
  role: 'student';
  phone: string;
  dateOfBirth: string;
  avatarUrl: string;
}

interface StudentPortalSemester {
  id: string;
  semesterNumber: number;
  name: string;
}

interface StudentPortalContextType {
  profile: StudentProfileView;
  subjects: Subject[];
  activeSemester: SemesterId;
  currentSemesterNumber: number;
  enrolmentSemesters: StudentPortalSemester[];
  activeSubject: Subject | null;
  activeCategory: SubjectResourceCategory;
  calendarEvents: AcademicEvent[];
  todos: ToDoTask[];
  quizSubmissions: Record<string, QuizSubmission>;
  studentSubmissions: Record<string, { submittedAt: string; fileName: string; fileSize: string }>;
  academicError: string | null;
  setSemester: (sem: SemesterId) => void;
  selectSubject: (subjectId: string | null, category?: SubjectResourceCategory) => void;
  selectCategory: (category: SubjectResourceCategory) => void;
  addTodo: (text: string, dueDate: string, priority: 'low' | 'medium' | 'high', category: string) => void;
  editTodo: (id: string, updates: Partial<Pick<ToDoTask, 'text' | 'dueDate' | 'priority' | 'category'>>) => void;
  toggleTodo: (id: string) => void;
  deleteTodo: (id: string) => void;
  submitStudentAssignment: (subjectId: string, assignmentId: string, fileName: string) => void;
  recordQuizSubmission: (quizId: string, answers: Record<string, number>, score: number, maxScore: number) => QuizSubmission;
  jumpToChapterContent: (subjectId: string, chapterId: string, resourceType: SubjectResourceCategory) => void;
}

const StudentPortalContext = createContext<StudentPortalContextType | undefined>(undefined);

const STORAGE_KEY_PREFIX = 'treda_student_';

export const StudentPortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const useBackend = authService.isBackendConfigured();
  const currentUserId = authService.getCurrentUser()?.id || null;
  const [backendSubjects, setBackendSubjects] = useState<Subject[]>([]);
  const [selectedBackendSubject, setSelectedBackendSubject] = useState<Subject | null>(null);
  const [academicError, setAcademicError] = useState<string | null>(null);
  const [currentSemesterNumber, setCurrentSemesterNumber] = useState<number>(useBackend ? 0 : 2);
  const [enrolmentSemesters, setEnrolmentSemesters] = useState<StudentPortalSemester[]>([]);
  const [backendProfile, setBackendProfile] = useState<StudentProfileView>(() => {
    const user = authService.getCurrentUser();
    if (!useBackend || !user) return SAMPLE_STUDENT_PROFILE;
    return {
      ...SAMPLE_STUDENT_PROFILE,
      name: user.name,
      studentId: user.studentId || SAMPLE_STUDENT_PROFILE.studentId,
      programme: user.programme || SAMPLE_STUDENT_PROFILE.programme,
      department: user.department || SAMPLE_STUDENT_PROFILE.department,
      academicYear: user.academicYear || SAMPLE_STUDENT_PROFILE.academicYear,
      currentSemester: user.currentSemester || SAMPLE_STUDENT_PROFILE.currentSemester,
      email: user.email,
      phone: user.phone || SAMPLE_STUDENT_PROFILE.phone,
    };
  });

  const [activeSemester, setActiveSemesterState] = useState<SemesterId>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}active_sem`);
    if (saved) {
      const num = parseInt(saved, 10);
      if (num >= 1 && num <= 4) return num as SemesterId;
    }
    return 2; // Default to Semester 2 (In-Progress)
  });

  useEffect(() => {
    if (!useBackend || !currentUserId) return;
    let mounted = true;
    setAcademicError(null);

    Promise.all([
      authService.request<{
        enrolment: {
          studentName: string;
          studentIdentifier: string;
          programmeCode: string;
          programmeName: string;
          academicYearLabel: string;
          currentSemesterNumber: number;
          currentSemesterName: string;
        };
        semesters: Array<{
          id: string;
          semesterNumber: number;
          name: string;
        }>;
      }>('/api/v1/student/academic/enrolment'),
      authService.request<
        Array<{
          id: string;
          code: string;
          name: string;
          semesterNumber: number;
          credits: number;
          facultyName?: string | null;
          facultyRole?: string | null;
          description?: string | null;
          colorAccent?: string | null;
        }>
      >('/api/v1/student/academic/subjects'),
    ])
      .then(([enrolRes, subjList]) => {
        if (!mounted) return;
        setAcademicError(null);
        const e = enrolRes.enrolment;
        setBackendProfile((prev) => ({
          ...prev,
          name: e.studentName || prev.name,
          studentId: e.studentIdentifier || prev.studentId,
          programme: e.programmeName || prev.programme,
          programmeCode: e.programmeCode || prev.programmeCode,
          academicYear: e.academicYearLabel || prev.academicYear,
          currentSemester: e.currentSemesterName || prev.currentSemester,
        }));
        setCurrentSemesterNumber(e.currentSemesterNumber);
        setEnrolmentSemesters(
          (enrolRes.semesters || []).map((s) => ({
            id: s.id,
            semesterNumber: s.semesterNumber,
            name: s.name,
          }))
        );
        if (e.currentSemesterNumber >= 1) {
          setActiveSemesterState(e.currentSemesterNumber as SemesterId);
        }
        setBackendSubjects(
          subjList.map((s) => ({
            id: s.id,
            code: s.code,
            name: s.name,
            semester: s.semesterNumber as SemesterId,
            academicYear: e.academicYearLabel,
            credits: s.credits,
            facultyName: s.facultyName || 'TREDA Faculty',
            facultyRole: s.facultyRole || 'Faculty',
            description: s.description || '',
            colorAccent: s.colorAccent || 'emerald',
            chapters: [],
            videos: [],
            assignments: [],
            resources: [],
            syllabusUnits: [],
            pyqPapers: [],
            submittedDocs: [],
          }))
        );
      })
      .catch((err) => {
        if (!mounted) return;
        setAcademicError(err instanceof Error ? err.message : 'Failed to load academic records.');
        setCurrentSemesterNumber(0);
        setEnrolmentSemesters([]);
        setBackendSubjects([]);
      });

    return () => {
      mounted = false;
    };
  }, [useBackend, currentUserId]);

  const [activeSubjectId, setActiveSubjectId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<SubjectResourceCategory>('videos');

  const todoStorageKey = `${STORAGE_KEY_PREFIX}todos_${currentUserId || 'guest'}`;

  const [todos, setTodos] = useState<ToDoTask[]>(() => {
    const saved = localStorage.getItem(todoStorageKey);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* ignore */ }
    }
    return useBackend ? [] : INITIAL_STUDENT_TODOS;
  });

  // Reload student-private todos whenever the authenticated student changes
  useEffect(() => {
    const saved = localStorage.getItem(todoStorageKey);
    if (saved) {
      try {
        setTodos(JSON.parse(saved));
        return;
      } catch { /* ignore */ }
    }
    setTodos(useBackend ? [] : INITIAL_STUDENT_TODOS);
  }, [todoStorageKey, useBackend]);

  const [quizSubmissions, setQuizSubmissions] = useState<Record<string, QuizSubmission>>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}quiz_results`);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* ignore */ }
    }
    return {};
  });

  const [studentSubmissions, setStudentSubmissions] = useState<
    Record<string, { submittedAt: string; fileName: string; fileSize: string }>
  >(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}submissions`);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* ignore */ }
    }
    return {
      asg_201_1: {
        submittedAt: '12 Apr 2026',
        fileName: 'Priya_Sharma_MSW201_Genogram_CaseStudy.pdf',
        fileSize: '2.6 MB',
      },
    };
  });

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}active_sem`, activeSemester.toString());
  }, [activeSemester]);

  useEffect(() => {
    localStorage.setItem(todoStorageKey, JSON.stringify(todos));
  }, [todos, todoStorageKey]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}quiz_results`, JSON.stringify(quizSubmissions));
  }, [quizSubmissions]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}submissions`, JSON.stringify(studentSubmissions));
  }, [studentSubmissions]);

  const subjectsList = useBackend ? backendSubjects : MSW_SUBJECTS;
  const activeSubject = activeSubjectId
    ? (useBackend && selectedBackendSubject?.id === activeSubjectId
        ? selectedBackendSubject
        : subjectsList.find((s) => s.id === activeSubjectId) || null)
    : null;

  const setSemester = (sem: SemesterId) => {
    setActiveSemesterState(sem);
    // If current active subject doesn't belong to this semester, reset it
    if (activeSubject && activeSubject.semester !== sem) {
      setActiveSubjectId(null);
    }
  };

  const selectSubject = (subjectId: string | null, category: SubjectResourceCategory = 'videos') => {
    setActiveSubjectId(subjectId);
    setActiveCategory(category);
    if (useBackend && subjectId) {
      authService
        .request<{
          subject: {
            id: string;
            code: string;
            name: string;
            semesterNumber: number;
            credits: number;
            facultyName?: string | null;
            facultyRole?: string | null;
            description?: string | null;
            colorAccent?: string | null;
          };
          chapters: Array<{
            id: string;
            chapterNumber: number;
            title: string;
            topics: string[];
            learningOutcomes: string[];
            recommendedHours?: number | null;
          }>;
          materials: Array<{
            id: string;
            chapterId?: string | null;
            materialType: string;
            folder?: string | null;
            title: string;
            description?: string | null;
            fileUrl?: string | null;
            durationSeconds?: number | null;
            fileType?: string | null;
            fileSize?: string | null;
            originalFilename?: string | null;
            mimeType?: string | null;
            keyTakeaways: string[];
            createdAt: string;
          }>;
        }>(`/api/v1/student/academic/subjects/${subjectId}`)
        .then((res) => {
          const chMap = new Map(res.chapters.map((c) => [c.id, c.title]));
          const videos = res.materials
            .filter((m) => m.materialType === 'video')
            .map((m) => ({
              id: m.id,
              title: m.title,
              chapterId: m.chapterId || '',
              chapterName: (m.chapterId && chMap.get(m.chapterId)) || 'General',
              duration: m.durationSeconds ? `${Math.max(1, Math.round(m.durationSeconds / 60))}m` : '15m',
              videoUrl: m.fileUrl || '',
              description: m.description || '',
              uploadedDate: m.createdAt.slice(0, 10),
              keyTakeaways: m.keyTakeaways || [],
            }));
          const inferFileType = (
            fileType?: string | null,
            originalFilename?: string | null,
            mimeType?: string | null
          ): 'PDF' | 'DOC' | 'PPT' => {
            const lowerName = (originalFilename || '').toLowerCase();
            const lowerMime = (mimeType || '').toLowerCase();
            const lowerLabel = (fileType || '').toLowerCase();
            if (
              fileType === 'DOC' ||
              lowerName.endsWith('.doc') ||
              lowerName.endsWith('.docx') ||
              lowerMime.includes('word') ||
              lowerLabel.includes('word')
            ) {
              return 'DOC';
            }
            if (
              fileType === 'PPT' ||
              lowerName.endsWith('.ppt') ||
              lowerName.endsWith('.pptx') ||
              lowerMime.includes('powerpoint') ||
              lowerMime.includes('presentation') ||
              lowerLabel.includes('powerpoint')
            ) {
              return 'PPT';
            }
            return 'PDF';
          };

          const resources = res.materials
            .filter((m) => m.materialType === 'document' || m.materialType === 'link' || m.materialType === 'syllabus')
            .map((m) => ({
              id: m.id,
              title: m.title,
              chapterId: m.chapterId || '',
              chapterName: (m.chapterId && chMap.get(m.chapterId)) || 'General',
              fileType: inferFileType(m.fileType, m.originalFilename, m.mimeType),
              fileSize: m.fileSize || '1.0 MB',
              description: m.description || '',
              downloadUrl: m.fileUrl || undefined,
              author: res.subject.facultyName || 'TREDA Faculty',
            }));
          const pyqPapers = res.materials
            .filter((m) => m.materialType === 'pyq')
            .map((m) => ({
              id: m.id,
              examYear: m.createdAt.slice(0, 4),
              examSession: m.title,
              examType: 'End Semester',
              totalMarks: 100,
              duration: '3 Hours',
              downloadUrl: m.fileUrl || undefined,
              fileSize: m.fileSize || '1.0 MB',
            }));
          setSelectedBackendSubject({
            id: res.subject.id,
            code: res.subject.code,
            name: res.subject.name,
            semester: res.subject.semesterNumber as SemesterId,
            academicYear: backendProfile.academicYear,
            credits: res.subject.credits,
            facultyName: res.subject.facultyName || 'TREDA Faculty',
            facultyRole: res.subject.facultyRole || 'Faculty',
            description: res.subject.description || '',
            colorAccent: res.subject.colorAccent || 'emerald',
            chapters: res.chapters.map((c) => ({
              id: c.id,
              number: c.chapterNumber,
              title: c.title,
              hasVideos: videos.some((v) => v.chapterId === c.id),
              hasAssignments: false,
              hasResources: resources.some((r) => r.chapterId === c.id),
            })),
            videos,
            assignments: [],
            resources,
            syllabusUnits: res.chapters.map((c) => ({
              unitNumber: c.chapterNumber,
              title: c.title,
              topics: c.topics || [],
              learningOutcomes: c.learningOutcomes || [],
              recommendedHours: c.recommendedHours || 10,
            })),
            pyqPapers,
            submittedDocs: [],
          });
        })
        .catch((err) => {
          setAcademicError(err instanceof Error ? err.message : 'Failed to load subject details.');
        });
    }
  };

  const selectCategory = (category: SubjectResourceCategory) => {
    setActiveCategory(category);
  };

  const jumpToChapterContent = (subjectId: string, _chapterId: string, resourceType: SubjectResourceCategory) => {
    setActiveSubjectId(subjectId);
    setActiveCategory(resourceType);
  };

  const addTodo = (text: string, dueDate: string, priority: 'low' | 'medium' | 'high', category: string) => {
    const newTodo: ToDoTask = {
      id: `todo_${Date.now()}`,
      text,
      dueDate,
      priority,
      category: category || 'General Academic',
      completed: false,
    };
    setTodos((prev) => [newTodo, ...prev]);
  };

  const editTodo = (
    id: string,
    updates: Partial<Pick<ToDoTask, 'text' | 'dueDate' | 'priority' | 'category'>>,
  ) => {
    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates } : t))
    );
  };

  const toggleTodo = (id: string) => {
    setTodos((prev) =>
      prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t))
    );
  };

  const deleteTodo = (id: string) => {
    setTodos((prev) => prev.filter((t) => t.id !== id));
  };

  const submitStudentAssignment = (subjectId: string, assignmentId: string, fileName: string) => {
    const record = {
      submittedAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
      fileName,
      fileSize: '1.9 MB',
    };
    setStudentSubmissions((prev) => ({
      ...prev,
      [assignmentId]: record,
    }));

    // Also add to subject's submittedDocs locally
    const subj = MSW_SUBJECTS.find((s) => s.id === subjectId);
    if (subj) {
      const already = subj.submittedDocs.some((d) => d.assignmentId === assignmentId);
      if (!already) {
        subj.submittedDocs.unshift({
          id: `subdoc_${Date.now()}`,
          title: `Assignment Submission (${assignmentId})`,
          subjectId,
          assignmentId,
          submittedDate: record.submittedAt,
          fileName,
          fileSize: record.fileSize,
          status: 'Under Review',
          facultyNotes: 'Uploaded via portal. Pending supervisor review.',
        });
      }
    }
  };

  const recordQuizSubmission = (
    quizId: string,
    answers: Record<string, number>,
    score: number,
    maxScore: number
  ): QuizSubmission => {
    const percentage = Math.round((score / maxScore) * 100);
    const submission: QuizSubmission = {
      quizId,
      answers,
      score,
      maxScore,
      percentage,
      passed: percentage >= 70,
      completedAt: new Date().toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    setQuizSubmissions((prev) => ({
      ...prev,
      [quizId]: submission,
    }));

    return submission;
  };

  return (
    <StudentPortalContext.Provider
      value={{
        profile: useBackend ? backendProfile : SAMPLE_STUDENT_PROFILE,
        subjects: subjectsList,
        activeSemester,
        currentSemesterNumber: useBackend ? currentSemesterNumber : 2,
        enrolmentSemesters: useBackend ? enrolmentSemesters : [],
        activeSubject,
        activeCategory,
        calendarEvents: ACADEMIC_CALENDAR_EVENTS,
        todos,
        quizSubmissions,
        studentSubmissions,
        academicError,
        setSemester,
        selectSubject,
        selectCategory,
        addTodo,
        editTodo,
        toggleTodo,
        deleteTodo,
        submitStudentAssignment,
        recordQuizSubmission,
        jumpToChapterContent,
      }}
    >
      {children}
    </StudentPortalContext.Provider>
  );
};

export const useStudentPortal = () => {
  const context = useContext(StudentPortalContext);
  if (!context) {
    throw new Error('useStudentPortal must be used within a StudentPortalProvider');
  }
  return context;
};

