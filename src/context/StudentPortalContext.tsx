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

interface StudentPortalContextType {
  profile: typeof SAMPLE_STUDENT_PROFILE;
  subjects: Subject[];
  activeSemester: SemesterId;
  activeSubject: Subject | null;
  activeCategory: SubjectResourceCategory;
  calendarEvents: AcademicEvent[];
  todos: ToDoTask[];
  quizSubmissions: Record<string, QuizSubmission>;
  studentSubmissions: Record<string, { submittedAt: string; fileName: string; fileSize: string }>;
  setSemester: (sem: SemesterId) => void;
  selectSubject: (subjectId: string | null, category?: SubjectResourceCategory) => void;
  selectCategory: (category: SubjectResourceCategory) => void;
  addTodo: (text: string, dueDate: string, priority: 'low' | 'medium' | 'high', category: string) => void;
  toggleTodo: (id: string) => void;
  deleteTodo: (id: string) => void;
  submitStudentAssignment: (subjectId: string, assignmentId: string, fileName: string) => void;
  recordQuizSubmission: (quizId: string, answers: Record<string, number>, score: number, maxScore: number) => QuizSubmission;
  jumpToChapterContent: (subjectId: string, chapterId: string, resourceType: SubjectResourceCategory) => void;
}

const StudentPortalContext = createContext<StudentPortalContextType | undefined>(undefined);

const STORAGE_KEY_PREFIX = 'treda_student_';

export const StudentPortalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeSemester, setActiveSemesterState] = useState<SemesterId>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}active_sem`);
    if (saved) {
      const num = parseInt(saved, 10);
      if (num >= 1 && num <= 4) return num as SemesterId;
    }
    return 2; // Default to Semester 2 (In-Progress)
  });

  const [activeSubjectId, setActiveSubjectId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<SubjectResourceCategory>('videos');

  const [todos, setTodos] = useState<ToDoTask[]>(() => {
    const saved = localStorage.getItem(`${STORAGE_KEY_PREFIX}todos`);
    if (saved) {
      try { return JSON.parse(saved); } catch { /* ignore */ }
    }
    return INITIAL_STUDENT_TODOS;
  });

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
    localStorage.setItem(`${STORAGE_KEY_PREFIX}todos`, JSON.stringify(todos));
  }, [todos]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}quiz_results`, JSON.stringify(quizSubmissions));
  }, [quizSubmissions]);

  useEffect(() => {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}submissions`, JSON.stringify(studentSubmissions));
  }, [studentSubmissions]);

  const activeSubject = activeSubjectId
    ? MSW_SUBJECTS.find((s) => s.id === activeSubjectId) || null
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
        profile: SAMPLE_STUDENT_PROFILE,
        subjects: MSW_SUBJECTS,
        activeSemester,
        activeSubject,
        activeCategory,
        calendarEvents: ACADEMIC_CALENDAR_EVENTS,
        todos,
        quizSubmissions,
        studentSubmissions,
        setSemester,
        selectSubject,
        selectCategory,
        addTodo,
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

