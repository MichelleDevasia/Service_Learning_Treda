import { useStudentText } from '../../../i18n/useStudentText';
import { courseAccessLabel, useCourseAccessExpired } from '../../../services/courseAccess';
import { CourseBookings } from './CourseBookings';
import { CourseFinals } from './CourseFinals';
import { CourseDiscussionForum } from '../../common/CourseDiscussionForum';
import { useModuleActivities } from './useModuleActivities';
import { ModuleAssessments } from './ModuleAssessments';
import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Video,
  FileText,
  HelpCircle,
  MessageSquare,
  CalendarCheck,
  Award,
  Star,
  ThumbsUp,
  Send,
  Upload,
  X,
  Download,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import type { Course, CourseModule, CourseVideo, CourseAssignment, CourseQuiz } from '../../../types/course';
import { DEMO_TRAINERS } from '../../../data/coursesData';
import { useCourseLearning, type LearnerLessonDetail } from '../../../context/CourseLearningContext';
import { authService } from '../../../services/authService';

interface CourseLearningEnvironmentProps {
  course: Course;
  onExit: () => void;
}

const requestDiscussions = authService.request.bind(authService);

export const CourseLearningEnvironment: React.FC<CourseLearningEnvironmentProps> = ({
  course,
  onExit,
}) => {
  const ui = useStudentText();
  const {
    getProgress,
    calculateCourseProgressPercentage,
    calculateModuleProgressPercentage,
    backendCourseProgress,
    loadCourseProgress,
    completeTextOrExternalLesson,
    markVideoCompleted,
    submitAssignment,
    submitModuleQuiz,
    submitFinalAssessment,
    submitCourseFeedback,
    discussionThreads,
    addDiscussionThread,
    addDiscussionReply,
    upvoteDiscussion,
    sessionBookings,
    bookTrainerSession,
    certificates,
    userProfile,
    loadLessonDetail,
  } = useCourseLearning();

  const useBackend = authService.isBackendConfigured();
  const expired = useCourseAccessExpired(course);

  const progress = getProgress(course.id);
  const overallPct = calculateCourseProgressPercentage(course.id);
  const backendProgress = backendCourseProgress[course.id];
  const [completingTextLesson, setCompletingTextLesson] = useState(false);
  const [progressError, setProgressError] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const refreshProgress = async () => {
    setProgressError(!(await loadCourseProgress(course.id)));
  };

  useEffect(() => {
    if (useBackend) {
      void refreshProgress();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course.id, useBackend]);

  // Active module & activity tab
  const [activeModuleIndex, setActiveModuleIndex] = useState(0);
  const currentModule: CourseModule | undefined = course.modules[activeModuleIndex] || course.modules[0];

  const activities = useModuleActivities(course.id, useBackend && !expired ? currentModule?.id : undefined);
  const reloadActivities = () => {
    activities.reload();
    void refreshProgress();
  };

  // Learning mode tabs
  const [learningTab, setLearningTab] = useState<
    'learn' | 'discussions' | 'book-session' | 'final-assessment' | 'feedback' | 'certificate'
  >(expired ? 'final-assessment' : 'learn');

  // Active activity inside module
  const [activeActivityType, setActiveActivityType] = useState<'video' | 'assignment' | 'quiz'>('video');
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [lessonDetail, setLessonDetail] = useState<LearnerLessonDetail | null>(null);
  const [lessonLoading, setLessonLoading] = useState(false);
  const [lessonError, setLessonError] = useState<string | null>(null);
  const activeAssignmentIndex = 0;
  const activeQuizIndex = 0;

  const activeLessonSummary = expired ? null : currentModule?.videos?.[activeVideoIndex] || null;
  const lessonStatuses = backendProgress?.modules.find((m) => m.moduleId === currentModule?.id)?.lessons;
  const activeStatus = lessonStatuses?.find((lesson) => lesson.lessonId === activeLessonSummary?.id);
  const selectModule = (index: number) => {
    if (index !== activeModuleIndex) setActiveVideoIndex(0);
    setActiveModuleIndex(index);
    setActiveActivityType('video');
  };
  const [videoPlayback, setVideoPlayback] = useState<{
    provider: string;
    playbackUrl: string | null;
    mimeType: string | null;
    processingStatus: string;
    isActive: boolean;
  } | null>(null);
  const [videoProgress, setVideoProgress] = useState<{
    sessionId: string | null;
    lastPositionSeconds: number;
    maxWatchedSeconds: number;
    accumulatedWatchedSeconds: number;
    watchedPercentage: number;
    isCompleted: boolean;
    completedAt: string | null;
    seekWarning: string | null;
  }>({
    sessionId: null,
    lastPositionSeconds: 0,
    maxWatchedSeconds: 0,
    accumulatedWatchedSeconds: 0,
    watchedPercentage: 0,
    isCompleted: false,
    completedAt: null,
    seekWarning: null,
  });
  const videoElRef = React.useRef<HTMLVideoElement | null>(null);
  const videoSeqRef = React.useRef<number>(0);
  const videoQueue = React.useRef(Promise.resolve());
  const lastVideoTick = React.useRef(0);
  const maxWatchedRef = React.useRef<number>(0);
  const videoSessionIdRef = React.useRef<string | null>(null);

  const [docViewer, setDocViewer] = useState<{
    materialId: string;
    lessonId: string;
    title: string;
    viewerType: 'pdf' | 'docx_sections' | 'unsupported';
    previewSupported: boolean;
    unsupportedReason?: string | null;
    pdfObjectUrl?: string | null;
    downloadUrl?: string | null;
    totalPages: number;
    currentPage: number;
    visitedPages: number[];
    reachedEnd: boolean;
    accumulatedActiveSeconds: number;
    effectiveRequiredReadingSeconds: number | null;
    readingDurationSource: 'document_override' | 'course_default' | 'unconfigured';
    isEligibleForCompletion: boolean;
    isCompleted: boolean;
    completedAt: string | null;
    hasPublishedAssessment?: boolean;
    assessmentPassed?: boolean;
    rereadingRequired?: boolean;
    retakeUnlocked?: boolean;
    rereadingCycleNumber?: number | null;
    rereadingStatus?: string | null;
    reviewPositionPolicy?: 'beginning' | 'previous_position' | null;
    startingPage?: number | null;
    completing?: boolean;
    completionError?: string | null;
    readingError?: string | null;
    inactivityPaused: boolean;
    sessionId: string | null;
    sections: Array<{ pageNumber: number; title: string; paragraphs: string[] }>;
  } | null>(null);
  const [docViewerLoading, setDocViewerLoading] = useState(false);
  const [docAssessmentModal, setDocAssessmentModal] = useState<{
    lessonId: string;
    materialId: string;
    title: string;
    description?: string | null;
    contentVersion: number;
    questions: Array<{
      id: string;
      questionText: string;
      options: Array<{ id: string; text: string }>;
      displayOrder: number;
    }>;
    answers: Record<string, string>;
    submitting: boolean;
    error: string | null;
    result: {
      correctCount: number;
      totalQuestions: number;
      scorePercentage: number;
      passed: boolean;
      submittedAt: string;
      triggeredRereadingCycle?: {
        cycleNumber: number;
        reviewPositionPolicy: 'beginning' | 'previous_position';
        startingPage: number;
        requiredReadingSeconds: number;
        accumulatedActiveSeconds: number;
        reachedEnd: boolean;
        status: string;
      } | null;
      feedback: Array<{
        questionId: string;
        selectedOptionId: string;
        correctOptionId: string;
        isCorrect: boolean;
        explanation?: string | null;
      }>;
    } | null;
    retakeLocked?: boolean;
    retakeUnlocked?: boolean;
    activeRereadingCycle?: {
      cycleNumber: number;
      reviewPositionPolicy: 'beginning' | 'previous_position';
      startingPage: number;
      requiredReadingSeconds: number;
      accumulatedActiveSeconds: number;
      reachedEnd: boolean;
      status: string;
    } | null;
  } | null>(null);
  const docSeqRef = React.useRef<number>(0);
  const docLastActivityRef = React.useRef<number>(Date.now());
  const docViewerRef = React.useRef(docViewer);
  docViewerRef.current = docViewer;

  const sendVideoProgressHeartbeat = async (
    lessonId: string,
    sessionId: string,
    isPlaying: boolean,
  ) => {
    const el = videoElRef.current;
    if (!el || videoSessionIdRef.current !== sessionId) return;
    // Snapshot the interval now. Queue writes so a pause or end cannot overtake it.
    const payload = {
      sequence: ++videoSeqRef.current,
      currentPositionSeconds: el.currentTime || 0,
      isPlaying,
      playbackRate: el.playbackRate || 1,
      isTabVisible: document.visibilityState === 'visible',
    };
    videoQueue.current = videoQueue.current.then(async () => {
      try {
        const res = await authService.request<{
          lastPositionSeconds: number;
          maxWatchedSeconds: number;
          accumulatedWatchedSeconds: number;
          watchedPercentage: number;
          isCompleted: boolean;
          completedAt: string | null;
          seekRejected: boolean;
          allowedMaxPositionSeconds: number;
        }>(
          `/api/v1/courses/${course.id}/lessons/${lessonId}/video/session/${sessionId}/progress`,
          {
            method: 'POST',
            body: JSON.stringify(payload),
          },
        );
        if (res.isCompleted) void refreshProgress();
        if (videoSessionIdRef.current !== sessionId) return;
        setSaveError(null);
        maxWatchedRef.current = res.seekRejected
          ? res.maxWatchedSeconds
          : Math.max(maxWatchedRef.current, res.maxWatchedSeconds);
        if (res.seekRejected && el) {
          el.currentTime = res.allowedMaxPositionSeconds;
        }

        setVideoProgress((prev) => ({
          ...prev,
          lastPositionSeconds: res.lastPositionSeconds,
          maxWatchedSeconds: res.maxWatchedSeconds,
          accumulatedWatchedSeconds: res.accumulatedWatchedSeconds,
          watchedPercentage: res.watchedPercentage ?? prev.watchedPercentage,
          isCompleted: res.isCompleted ?? prev.isCompleted,
          completedAt: res.completedAt ?? prev.completedAt,
          seekWarning: res.seekRejected
            ? 'Forward skipping into unwatched sections is disabled.'
            : null,
        }));
      } catch {
        if (videoSessionIdRef.current === sessionId) {
          setSaveError('Could not save video progress. Check your connection and replay the last section.');
        }
      }
    });
  };

  const sendDocProgressHeartbeat = async (overridePage?: number, overrideEnd?: boolean) => {
    const cur = docViewerRef.current;
    if (!cur || !cur.sessionId || !useBackend || cur.completing) return;
    if (cur.isCompleted && (!cur.rereadingRequired || cur.rereadingStatus === 'awaiting_rereading')) return;
    const sequence = ++docSeqRef.current;
    const page = overridePage ?? cur.currentPage;
    const reachedEnd = overrideEnd ?? cur.reachedEnd;
    const hasRecentActivity = Date.now() - docLastActivityRef.current < 15000;
    try {
      const res = await authService.request<{
        currentPage: number;
        totalPages: number;
        visitedPages: number[];
        reachedEnd: boolean;
        accumulatedActiveSeconds: number;
        effectiveRequiredReadingSeconds: number | null;
        readingDurationSource: 'document_override' | 'course_default' | 'unconfigured';
        isEligibleForCompletion: boolean;
        isCompleted: boolean;
        completedAt: string | null;
        hasPublishedAssessment: boolean;
        assessmentPassed: boolean;
        rereadingRequired: boolean;
        retakeUnlocked: boolean;
        rereadingCycleNumber?: number | null;
        rereadingStatus?: string | null;
        reviewPositionPolicy?: 'beginning' | 'previous_position' | null;
        startingPage?: number | null;
        inactivityPaused: boolean;
      }>(
        `/api/v1/courses/${course.id}/lessons/${cur.lessonId}/materials/${cur.materialId}/reading/${cur.sessionId}/progress`,
        {
          method: 'POST',
          body: JSON.stringify({
            sequence,
            currentPage: page,
            totalPages: Math.max(1, cur.totalPages),
            scrollPercent: reachedEnd || page >= cur.totalPages ? 100 : Math.round((page / cur.totalPages) * 100),
            reachedEnd,
            isTabVisible: document.visibilityState === 'visible',
            hasRecentActivity,
          }),
        },
      );
      if (sequence !== docSeqRef.current || docViewerRef.current?.sessionId !== cur.sessionId) return;
      if (res.isCompleted && (!cur.isCompleted || cur.retakeUnlocked !== res.retakeUnlocked)) {
        void refreshProgress();
      }
      setDocViewer((prev) =>
        prev && prev.sessionId === cur.sessionId
          ? {
              ...prev,
              readingError: null,
              currentPage: res.currentPage,
              totalPages: res.totalPages,
              visitedPages: res.visitedPages,
              reachedEnd: res.reachedEnd,
              accumulatedActiveSeconds: res.accumulatedActiveSeconds,
              effectiveRequiredReadingSeconds: res.effectiveRequiredReadingSeconds,
              readingDurationSource: res.readingDurationSource,
              isEligibleForCompletion: res.isEligibleForCompletion,
              isCompleted: res.isCompleted,
              completedAt: res.completedAt,
              hasPublishedAssessment: res.hasPublishedAssessment,
              assessmentPassed: res.assessmentPassed,
              rereadingRequired: res.rereadingRequired,
              retakeUnlocked: res.retakeUnlocked,
              rereadingCycleNumber: res.rereadingCycleNumber,
              rereadingStatus: res.rereadingStatus,
              reviewPositionPolicy: res.reviewPositionPolicy,
              startingPage: res.startingPage,
              inactivityPaused: res.inactivityPaused,
            }
          : prev,
      );
    } catch {
      if (sequence !== docSeqRef.current) return;
      setDocViewer((prev) => prev && prev.sessionId === cur.sessionId
        ? { ...prev, readingError: 'Reading progress could not be saved. Please check your connection and try again.' }
        : prev);
    }
  };

  const openDocumentViewer = async (materialId: string) => {
    if (!useBackend || !activeLessonSummary) return;
    setDocViewerLoading(true);
    docSeqRef.current = 0;
    docLastActivityRef.current = Date.now();
    try {
      const data = await authService.request<{
        materialId: string;
        title: string;
        viewerType: 'pdf' | 'docx_sections' | 'unsupported';
        previewSupported: boolean;
        unsupportedReason?: string | null;
        streamUrl?: string | null;
        downloadUrl?: string | null;
        totalPages: number;
        sections: Array<{ pageNumber: number; title: string; paragraphs: string[] }>;
      }>(
        `/api/v1/courses/${course.id}/lessons/${activeLessonSummary.id}/materials/${materialId}/view`,
      );
      let pdfObjectUrl: string | null = null;
      if (data.viewerType === 'pdf' && data.streamUrl) {
        const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
        const resp = await fetch(`${apiBase}${data.streamUrl}`, { credentials: 'include' });
        if (!resp.ok) throw new Error('Unable to load this PDF. Reopen it to try again.');
        pdfObjectUrl = URL.createObjectURL(await resp.blob());
      }
      let sessionId: string | null = null;
      let savedPage = 1;
      let visitedPages = [1];
      let reachedEnd = false;
      let accumulatedActiveSeconds = 0;
      let effectiveRequiredReadingSeconds: number | null = null;
      let readingDurationSource: 'document_override' | 'course_default' | 'unconfigured' = 'unconfigured';
      let isEligibleForCompletion = false;
      let isCompleted = false;
      let completedAt: string | null = null;
      let hasPublishedAssessment = false;
      let assessmentPassed = false;
      let rereadingRequired = false;
      let retakeUnlocked = false;
      let rereadingCycleNumber: number | null = null;
      let rereadingStatus: string | null = null;
      let reviewPositionPolicy: 'beginning' | 'previous_position' | null = null;
      let startingPage: number | null = null;
      if (data.previewSupported) {
        try {
          const startRes = await authService.request<{
            sessionId: string;
            progress: {
              currentPage: number;
              visitedPages: number[];
              reachedEnd: boolean;
              accumulatedActiveSeconds: number;
              effectiveRequiredReadingSeconds: number | null;
              readingDurationSource: 'document_override' | 'course_default' | 'unconfigured';
              isEligibleForCompletion: boolean;
              isCompleted: boolean;
              completedAt: string | null;
              hasPublishedAssessment: boolean;
              assessmentPassed: boolean;
              rereadingRequired: boolean;
              retakeUnlocked: boolean;
              rereadingCycleNumber?: number | null;
              rereadingStatus?: string | null;
              reviewPositionPolicy?: 'beginning' | 'previous_position' | null;
              startingPage?: number | null;
            };
          }>(
            `/api/v1/courses/${course.id}/lessons/${activeLessonSummary.id}/materials/${materialId}/reading/start`,
            { method: 'POST' },
          );
          sessionId = startRes.sessionId;
          savedPage = Math.max(1, Math.min(startRes.progress.currentPage || 1, Math.max(1, data.totalPages)));
          visitedPages = startRes.progress.visitedPages?.length ? startRes.progress.visitedPages : [savedPage];
          reachedEnd = startRes.progress.reachedEnd;
          accumulatedActiveSeconds = startRes.progress.accumulatedActiveSeconds || 0;
          effectiveRequiredReadingSeconds = startRes.progress.effectiveRequiredReadingSeconds ?? null;
          readingDurationSource = startRes.progress.readingDurationSource || 'unconfigured';
          isEligibleForCompletion = Boolean(startRes.progress.isEligibleForCompletion);
          isCompleted = Boolean(startRes.progress.isCompleted);
          completedAt = startRes.progress.completedAt ?? null;
          hasPublishedAssessment = Boolean(startRes.progress.hasPublishedAssessment);
          assessmentPassed = Boolean(startRes.progress.assessmentPassed);
          rereadingRequired = Boolean(startRes.progress.rereadingRequired);
          retakeUnlocked = Boolean(startRes.progress.retakeUnlocked);
          rereadingCycleNumber = startRes.progress.rereadingCycleNumber ?? null;
          rereadingStatus = startRes.progress.rereadingStatus ?? null;
          reviewPositionPolicy = startRes.progress.reviewPositionPolicy ?? null;
          startingPage = startRes.progress.startingPage ?? null;
        } catch (error) {
          if (pdfObjectUrl) URL.revokeObjectURL(pdfObjectUrl);
          throw error;
        }
      }
      setDocViewer({
        ...data,
        lessonId: activeLessonSummary.id,
        pdfObjectUrl,
        currentPage: savedPage,
        visitedPages,
        reachedEnd,
        accumulatedActiveSeconds,
        effectiveRequiredReadingSeconds,
        readingDurationSource,
        isEligibleForCompletion,
        isCompleted,
        completedAt,
        hasPublishedAssessment,
        assessmentPassed,
        rereadingRequired,
        retakeUnlocked,
        rereadingCycleNumber,
        rereadingStatus,
        reviewPositionPolicy,
        startingPage,
        completing: false,
        completionError: null,
        inactivityPaused: false,
        sessionId,
      });
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to open document viewer.');
    } finally {
      setDocViewerLoading(false);
    }
  };

  const handleCompleteDocument = async () => {
    const cur = docViewerRef.current;
    if (!cur || !useBackend || !cur.isEligibleForCompletion || cur.isCompleted || cur.completing) {
      return;
    }
    setDocViewer((prev) =>
      prev ? { ...prev, completing: true, completionError: null } : prev,
    );
    try {
      const res = await authService.request<{
        isEligibleForCompletion: boolean;
        isCompleted: boolean;
        completedAt: string | null;
        hasPublishedAssessment: boolean;
        assessmentPassed: boolean;
      }>(
        `/api/v1/courses/${course.id}/lessons/${cur.lessonId}/materials/${cur.materialId}/complete`,
        { method: 'POST' },
      );
      if (res.isCompleted) {
        void refreshProgress();
      }
      setDocViewer((prev) =>
        prev && prev.materialId === cur.materialId
          ? {
              ...prev,
              completing: false,
              isEligibleForCompletion: res.isEligibleForCompletion,
              isCompleted: res.isCompleted,
              completedAt: res.completedAt,
              hasPublishedAssessment: res.hasPublishedAssessment,
              assessmentPassed: res.assessmentPassed,
            }
          : prev,
      );
    } catch (err) {
      setDocViewer((prev) =>
        prev && prev.materialId === cur.materialId
          ? {
              ...prev,
              completing: false,
              completionError: err instanceof Error ? err.message : 'Unable to complete document yet.',
            }
          : prev,
      );
    }
  };

  const openDocumentAssessment = async () => {
    const cur = docViewerRef.current;
    if (!cur || !useBackend) return;
    try {
      const data = await authService.request<{
        id: string;
        title: string;
        description?: string | null;
        contentVersion: number;
        retakeLocked?: boolean;
        retakeUnlocked?: boolean;
        activeRereadingCycle?: {
          cycleNumber: number;
          reviewPositionPolicy: 'beginning' | 'previous_position';
          startingPage: number;
          requiredReadingSeconds: number;
          accumulatedActiveSeconds: number;
          reachedEnd: boolean;
          status: string;
        } | null;
        questions: Array<{
          id: string;
          questionText: string;
          options: Array<{ id: string; text: string }>;
          displayOrder: number;
        }>;
        latestAttempt?: {
          correctCount: number;
          totalQuestions: number;
          scorePercentage: number;
          passed: boolean;
          submittedAt: string;
          triggeredRereadingCycle?: {
            cycleNumber: number;
            reviewPositionPolicy: 'beginning' | 'previous_position';
            startingPage: number;
            requiredReadingSeconds: number;
            accumulatedActiveSeconds: number;
            reachedEnd: boolean;
            status: string;
          } | null;
          feedback: Array<{
            questionId: string;
            selectedOptionId: string;
            correctOptionId: string;
            isCorrect: boolean;
            explanation?: string | null;
          }>;
        } | null;
      }>(`/api/v1/courses/${course.id}/lessons/${cur.lessonId}/materials/${cur.materialId}/assessment`);
      setDocAssessmentModal({
        lessonId: cur.lessonId,
        materialId: cur.materialId,
        title: data.title,
        description: data.description,
        contentVersion: data.contentVersion,
        questions: data.questions,
        answers: {},
        submitting: false,
        error: null,
        retakeLocked: Boolean(data.retakeLocked),
        retakeUnlocked: Boolean(data.retakeUnlocked),
        activeRereadingCycle: data.activeRereadingCycle ?? null,
        result: data.retakeUnlocked ? null : (data.latestAttempt ?? null),
      });
    } catch (err) {
      setDocViewer((prev) =>
        prev
          ? { ...prev, completionError: err instanceof Error ? err.message : 'Unable to load assessment.' }
          : prev,
      );
    }
  };

  const handleSubmitDocAssessment = async () => {
    if (!docAssessmentModal || docAssessmentModal.submitting) return;
    const unanswered = docAssessmentModal.questions.some(
      (q) => !docAssessmentModal.answers[q.id],
    );
    if (unanswered) {
      setDocAssessmentModal((prev) =>
        prev ? { ...prev, error: 'Please answer all 3 questions before submitting.' } : prev,
      );
      return;
    }
    setDocAssessmentModal((prev) => (prev ? { ...prev, submitting: true, error: null } : prev));
    try {
      const res = await authService.request<{
        correctCount: number;
        totalQuestions: number;
        scorePercentage: number;
        passed: boolean;
        submittedAt: string;
        triggeredRereadingCycle?: {
          cycleNumber: number;
          reviewPositionPolicy: 'beginning' | 'previous_position';
          startingPage: number;
          requiredReadingSeconds: number;
          accumulatedActiveSeconds: number;
          reachedEnd: boolean;
          status: string;
        } | null;
        feedback: Array<{
          questionId: string;
          selectedOptionId: string;
          correctOptionId: string;
          isCorrect: boolean;
          explanation?: string | null;
        }>;
      }>(
        `/api/v1/courses/${course.id}/lessons/${docAssessmentModal.lessonId}/materials/${docAssessmentModal.materialId}/assessment/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            clientSubmissionId: `${docAssessmentModal.materialId}-${Date.now()}`,
            answers: docAssessmentModal.questions.map((q) => ({
              questionId: q.id,
              selectedOptionId: docAssessmentModal.answers[q.id],
            })),
          }),
        },
      );
      setDocAssessmentModal((prev) =>
        prev
          ? {
              ...prev,
              submitting: false,
              result: res,
              retakeLocked: !res.passed,
              retakeUnlocked: false,
              activeRereadingCycle: res.triggeredRereadingCycle ?? null,
            }
          : prev,
      );
      if (res.passed) {
        setDocViewer((prev) =>
          prev
            ? { ...prev, assessmentPassed: true, rereadingRequired: false, retakeUnlocked: false }
            : prev,
        );
        void refreshProgress();
      } else if (res.triggeredRereadingCycle) {
        void refreshProgress();
        setDocViewer((prev) =>
          prev
            ? {
                ...prev,
                rereadingRequired: true,
                retakeUnlocked: false,
                rereadingCycleNumber: res.triggeredRereadingCycle!.cycleNumber,
                rereadingStatus: res.triggeredRereadingCycle!.status,
                reviewPositionPolicy: res.triggeredRereadingCycle!.reviewPositionPolicy,
                startingPage: res.triggeredRereadingCycle!.startingPage,
                currentPage: res.triggeredRereadingCycle!.startingPage,
                reachedEnd: false,
                accumulatedActiveSeconds: 0,
              }
            : prev,
        );
      }
    } catch (err) {
      setDocAssessmentModal((prev) =>
        prev
          ? {
              ...prev,
              submitting: false,
              error: err instanceof Error ? err.message : 'Failed to submit assessment.',
            }
          : prev,
      );
    }
  };

  const closeDocumentViewer = () => {
    const cur = docViewerRef.current;
    if (cur?.sessionId && useBackend) {
      void sendDocProgressHeartbeat().finally(() => {
        void authService
          .request(
            `/api/v1/courses/${course.id}/lessons/${cur.lessonId}/materials/${cur.materialId}/reading/${cur.sessionId}/end`,
            { method: 'POST' },
          )
          .catch(() => undefined);
      });
    }
    if (cur?.pdfObjectUrl) {
      URL.revokeObjectURL(cur.pdfObjectUrl);
    }
    setDocViewer(null);
  };

  React.useEffect(() => {
    if (!docViewer?.sessionId || !useBackend) return;
    const markActivity = () => {
      docLastActivityRef.current = Date.now();
    };
    window.addEventListener('keydown', markActivity);
    window.addEventListener('mousemove', markActivity);
    const interval = window.setInterval(() => {
      void sendDocProgressHeartbeat();
    }, 10000);
    const onVis = () => {
      void sendDocProgressHeartbeat();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('keydown', markActivity);
      window.removeEventListener('mousemove', markActivity);
      document.removeEventListener('visibilitychange', onVis);
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docViewer?.sessionId, useBackend]);

  React.useEffect(() => {
    if (!useBackend || !activeLessonSummary) {
      setLessonDetail(null);
      setLessonError(null);
      setVideoPlayback(null);
      videoSessionIdRef.current = null;
      return;
    }
    let mounted = true;
    const lessonId = activeLessonSummary.id;
    setLessonLoading(true);
    setLessonError(null);
    setVideoPlayback(null);
    setSaveError(null);
    lastVideoTick.current = 0;
    videoSeqRef.current = 0;
    videoSessionIdRef.current = null;
    loadLessonDetail(course.id, lessonId)
      .then(async (res) => {
        if (!mounted) return;
        setLessonDetail(res);
        if ((res?.lessonType || 'video') === 'video') {
          try {
            const pb = await authService.request<{
              provider: string;
              playbackUrl: string | null;
              mimeType: string | null;
              processingStatus: string;
              isActive: boolean;
            }>(`/api/v1/courses/${course.id}/lessons/${lessonId}/video/playback`);
            if (!mounted) return;
            setVideoPlayback(pb);
            if (pb.provider === 'local' && pb.playbackUrl) {
              const startRes = await authService.request<{
                sessionId: string;
                progress: {
                  lastPositionSeconds: number;
                  maxWatchedSeconds: number;
                  accumulatedWatchedSeconds: number;
                  watchedPercentage: number;
                  isCompleted: boolean;
                  completedAt: string | null;
                };
              }>(`/api/v1/courses/${course.id}/lessons/${lessonId}/video/session/start`, {
                method: 'POST',
              });
              if (!mounted) return;
              videoSessionIdRef.current = startRes.sessionId;
              maxWatchedRef.current = startRes.progress.maxWatchedSeconds;
              setVideoProgress({
                sessionId: startRes.sessionId,
                lastPositionSeconds: startRes.progress.lastPositionSeconds,
                maxWatchedSeconds: startRes.progress.maxWatchedSeconds,
                accumulatedWatchedSeconds: startRes.progress.accumulatedWatchedSeconds,
                watchedPercentage: startRes.progress.watchedPercentage ?? 0,
                isCompleted: Boolean(startRes.progress.isCompleted),
                completedAt: startRes.progress.completedAt ?? null,
                seekWarning: null,
              });
            }
          } catch {
            if (mounted) {
              setVideoPlayback(null);
              setLessonError('Playback could not start. Reload the lesson to try again.');
            }
          }
        }
      })
      .catch((err) => {
        if (!mounted) return;
        setLessonError(err instanceof Error ? err.message : 'Failed to load lesson details.');
        setLessonDetail(null);
      })
      .finally(() => {
        if (mounted) setLessonLoading(false);
      });
    return () => {
      mounted = false;
      if (videoSessionIdRef.current && useBackend) {
        const sessionId = videoSessionIdRef.current;
        videoSessionIdRef.current = null;
        void videoQueue.current.then(() => authService.request(
          `/api/v1/courses/${course.id}/lessons/${lessonId}/video/session/${sessionId}/end`,
          { method: 'POST' },
        )).catch(() => undefined);
      }
    };
  }, [useBackend, course.id, activeLessonSummary?.id]);

  // Assignment submission form
  const [assignmentFile, setAssignmentFile] = useState('');
  const [assignmentNotes, setAssignmentNotes] = useState('');
  const [assignmentSubmittedBanner, setAssignmentSubmittedBanner] = useState(false);

  // Quiz running state
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizScoreCard, setQuizScoreCard] = useState<{ score: number; passed: boolean } | null>(null);

  // Final assessment state
  const [faAnswers, setFaAnswers] = useState<Record<string, number>>({});
  const [faResult, setFaResult] = useState<{ score: number; passed: boolean } | null>(null);
  const [faSubmitted, setFaSubmitted] = useState(false);

  // Discussion state
  const [newThreadTitle, setNewThreadTitle] = useState('');
  const [newThreadContent, setNewThreadContent] = useState('');
  const [newThreadTag, setNewThreadTag] = useState('Clinical Question');
  const [replyInput, setReplyInput] = useState<Record<string, string>>({});
  const [showNewThreadModal, setShowNewThreadModal] = useState(false);

  // Trainer booking state
  const [selectedTrainer, setSelectedTrainer] = useState(DEMO_TRAINERS[0]);
  const [bookingDate, setBookingDate] = useState(DEMO_TRAINERS[0].availableDates[0]);
  const [bookingSlot, setBookingSlot] = useState(DEMO_TRAINERS[0].availableSlots[0]);
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSuccessModal, setBookingSuccessModal] = useState(false);

  // Feedback form state
  const [feedbackRatings, setFeedbackRatings] = useState({
    overall: 5,
    content: 5,
    video: 5,
    trainer: 5,
    experience: 5,
  });
  const [feedbackSuggestions, setFeedbackSuggestions] = useState('');
  const [feedbackSubmittedSuccess, setFeedbackSubmittedSuccess] = useState(false);

  // Backend-managed Course Feedback state
  const useBackendFeedback = authService.isBackendConfigured();
  const [backendFeedbackForms, setBackendFeedbackForms] = useState<
    Array<{
      form: {
        id: string;
        title: string;
        description?: string | null;
        instructions?: string | null;
        allowResubmission: boolean;
        questions: Array<{
          id: string;
          sequenceOrder: number;
          questionType: 'star_rating' | 'text' | 'multiple_choice' | 'yes_no';
          questionText: string;
          isRequired: boolean;
          options?: string[] | null;
          ratingLabels?: Record<string, string> | null;
        }>;
      };
      hasSubmitted: boolean;
    }>
  >([]);
  const [backendFeedbackAnswers, setBackendFeedbackAnswers] = useState<
    Record<string, { ratingValue?: number; textValue?: string; choiceValue?: string; booleanValue?: boolean }>
  >({});
  const [backendFeedbackError, setBackendFeedbackError] = useState<string | null>(null);
  const [submittingBackendFeedback, setSubmittingBackendFeedback] = useState(false);

  const loadBackendCourseFeedback = async () => {
    if (!useBackendFeedback || !course.id) return;
    setBackendFeedbackError(null);
    try {
      const items = await authService.request<typeof backendFeedbackForms>(
        `/api/v1/courses/${course.id}/feedback-forms`,
      );
      setBackendFeedbackForms(items);
    } catch (err) {
      setBackendFeedbackError(
        err instanceof Error ? err.message : 'Failed to load course feedback form.',
      );
    }
  };

  useEffect(() => {
    if (learningTab === 'feedback' && useBackendFeedback) {
      void loadBackendCourseFeedback();
    }
  }, [learningTab, useBackendFeedback, course.id]);

  const handleBackendFeedbackSubmit = async (
    e: React.FormEvent,
    formItem: (typeof backendFeedbackForms)[number]['form'],
  ) => {
    e.preventDefault();
    setBackendFeedbackError(null);
    for (const q of formItem.questions) {
      const ans = backendFeedbackAnswers[q.id];
      if (!q.isRequired) continue;
      if (
        !ans ||
        (q.questionType === 'star_rating' && !ans.ratingValue) ||
        (q.questionType === 'text' && !ans.textValue?.trim()) ||
        (q.questionType === 'multiple_choice' && !ans.choiceValue) ||
        (q.questionType === 'yes_no' && ans.booleanValue === undefined)
      ) {
        setBackendFeedbackError(`Please answer required question: "${q.questionText}"`);
        return;
      }
    }
    setSubmittingBackendFeedback(true);
    try {
      await authService.request(`/api/v1/feedback-forms/${formItem.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          answers: formItem.questions
            .map((q) => {
              const ans = backendFeedbackAnswers[q.id];
              if (!ans) return null;
              return { questionId: q.id, ...ans };
            })
            .filter(Boolean),
        }),
      });
      await loadBackendCourseFeedback();
    } catch (err) {
      setBackendFeedbackError(
        err instanceof Error ? err.message : 'Failed to submit course feedback.',
      );
    } finally {
      setSubmittingBackendFeedback(false);
    }
  };

  // Helpers
  const activeVideo: CourseVideo | undefined = currentModule?.videos?.[activeVideoIndex];
  const activeAssignment: CourseAssignment | undefined = currentModule?.assignments?.[activeAssignmentIndex];
  const activeQuiz: CourseQuiz | undefined = currentModule?.quizzes?.[activeQuizIndex];

  const currentModulePct = currentModule ? calculateModuleProgressPercentage(course.id, currentModule.id) : 0;

  const isVideoDone = (vidId: string) => progress?.completedVideoIds.includes(vidId) || false;
  const isAssignmentDone = (asgId: string) => progress?.submittedAssignmentIds.includes(asgId) || false;

  // Filter discussion threads for this course
  const courseDiscussions = discussionThreads.filter((t) => t.courseId === course.id);

  // Handle Video Completion
  const handleCompleteActiveVideo = () => {
    if (activeVideo) {
      markVideoCompleted(course.id, activeVideo.id);
    }
  };

  // Handle Assignment Submission
  const handleSubmitAssignmentForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAssignment) return;
    const fileName = assignmentFile || `${userProfile.name.replace(' ', '_')}_Assignment_${currentModule.number}.pdf`;
    submitAssignment(course.id, activeAssignment.id, fileName, assignmentNotes);
    setAssignmentSubmittedBanner(true);
    setTimeout(() => setAssignmentSubmittedBanner(false), 3000);
  };

  // Handle Module Quiz Submission
  const handleScoreModuleQuiz = () => {
    if (!activeQuiz) return;
    let correct = 0;
    activeQuiz.questions.forEach((q) => {
      if (quizAnswers[q.id] === q.correctIndex) correct++;
    });
    const percentage = Math.round((correct / activeQuiz.questions.length) * 100);
    submitModuleQuiz(course.id, activeQuiz.id, percentage);
    setQuizScoreCard({ score: percentage, passed: percentage >= activeQuiz.passingScore });
  };

  // Handle Final Assessment Submission
  const handleScoreFinalAssessment = () => {
    if (course.finalAssessment.questions.length === 0) return;
    let correct = 0;
    course.finalAssessment.questions.forEach((q) => {
      if (faAnswers[q.id] === q.correctIndex) correct++;
    });
    const percentage = Math.round((correct / course.finalAssessment.questions.length) * 100);
    const res = submitFinalAssessment(course.id, percentage);
    setFaResult(res);
    setFaSubmitted(true);
  };

  // Handle Trainer Booking
  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();
    bookTrainerSession(
      selectedTrainer.id,
      selectedTrainer.trainerName,
      bookingDate,
      bookingSlot,
      bookingNotes
    );
    setBookingSuccessModal(true);
  };

  // Handle Feedback Submission
  const handleSendFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    submitCourseFeedback({
      courseId: course.id,
      learnerName: userProfile.name,
      overallRating: feedbackRatings.overall,
      contentQualityRating: feedbackRatings.content,
      videoQualityRating: feedbackRatings.video,
      trainerEffectivenessRating: feedbackRatings.trainer,
      learningExperienceRating: feedbackRatings.experience,
      suggestions: feedbackSuggestions,
    });
    setFeedbackSubmittedSuccess(true);
  };

  const earnedCertificate = certificates.find((c) => c.courseId === course.id);

  return (
    <div className="space-y-6 text-left">
      {/* Top Header Navigation */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onExit}
            className="p-2 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white cursor-pointer transition-colors"
            title={ui("Return to Course Overview")}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <span className="text-[10px] font-mono text-teal-400 font-bold uppercase tracking-wider block">
              {ui("Active Learning Environment •")} {course.level}
            </span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate max-w-md sm:max-w-xl">
              {course.title}
            </h1>
          </div>
        </div>

        {/* Global Progress Bar */}
        <div className="flex items-center gap-4 self-start md:self-auto">
          <div className="w-40 sm:w-52 text-right">
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-400 font-medium">
                {backendProgress?.isCompleted ? ui('Course Completed') : ui('Course Progress')}
              </span>
              <span className="font-mono font-bold text-teal-400">{overallPct}%</span>
            </div>
            {backendProgress?.isCompleted && backendProgress.completedAt && (
              <p className="text-[10px] text-emerald-300 mt-1">
                {ui("Completed on")} {new Date(backendProgress.completedAt).toLocaleDateString()}
              </p>
            )}
            <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
              <div
                className="h-full bg-gradient-to-r from-teal-500 to-emerald-400 rounded-full transition-all duration-300"
                style={{ width: `${overallPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {useBackend && <p className={expired ? 'text-sm text-amber-300' : 'text-sm text-slate-400'}>
        {courseAccessLabel(course, expired)}
      </p>}
      {/* Mode Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 pb-1 border-b border-slate-800 text-xs">
        {[
          { id: 'learn', label: '1. Modular Learning', icon: <Video className="w-3.5 h-3.5" /> },
          { id: 'discussions', label: '2. Discussion Forum', icon: <MessageSquare className="w-3.5 h-3.5" /> },
          { id: 'book-session', label: '3. Book a Session with TREDA', icon: <CalendarCheck className="w-3.5 h-3.5" /> },
          { id: 'final-assessment', label: '4. Final Assessment', icon: <HelpCircle className="w-3.5 h-3.5" /> },
          { id: 'feedback', label: '5. Course Feedback', icon: <Star className="w-3.5 h-3.5" /> },
          { id: 'certificate', label: '6. Certification', icon: <Award className="w-3.5 h-3.5" /> },
        ].map((tab) => (
          <button
            key={tab.id}
            disabled={expired && (tab.id === 'learn' || tab.id === 'discussions')}
            onClick={() => setLearningTab(tab.id as typeof learningTab)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-semibold transition-all cursor-pointer disabled:opacity-50 ${
              learningTab === tab.id
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-850'
            }`}
          >
            {tab.icon}
            <span>{ui(tab.label)}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: MODULAR LEARNING ENVIRONMENT */}
      {expired && (learningTab === 'learn' || learningTab === 'discussions') &&
        <p className="rounded-xl bg-slate-900 p-4 text-slate-200">{ui("Access has ended. You can still view your progress, finals and certificates.")}</p>}
      {!expired && learningTab === 'learn' && !currentModule && (
        <div className="p-10 rounded-3xl bg-slate-900 border border-slate-800 text-center space-y-4">
          <BookOpen className="w-10 h-10 text-slate-500 mx-auto" />
          <h3 className="text-base font-bold text-white">{ui("Course Content Not Available Yet")}</h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            {ui("No published modules or lessons are currently available for this course. Please check back soon or return to the course overview.")}
          </p>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{ui("Back to Course Overview")}</span>
          </button>
        </div>
      )}
      {!expired && learningTab === 'learn' && currentModule && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Learning Canvas (8 cols) */}
          <div className="lg:col-span-8 space-y-5">
            {/* Activity Type Switcher Pills */}
            <div className="flex flex-wrap gap-2 items-center justify-between p-2 rounded-xl bg-slate-950 border border-slate-800">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  onClick={() => setActiveActivityType('video')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    activeActivityType === 'video'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>{useBackend ? 'Lessons' : 'Video Lecture'} ({currentModule.videos.length})</span>
                </button>

                <button
                  onClick={() => setActiveActivityType('assignment')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    activeActivityType === 'assignment'
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{ui("Assignment")} ({useBackend ? activities.data?.assignments.length ?? '...' : currentModule.assignments.length})</span>
                </button>

                <button
                  onClick={() => setActiveActivityType('quiz')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    activeActivityType === 'quiz'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>{ui("Module Quiz (")}{useBackend ? activities.data?.quizzes.length ?? '...' : currentModule.quizzes.length})</span>
                </button>
              </div>

              <div className="hidden sm:flex items-center gap-3 text-[11px] font-mono">
                {(() => {
                  const modProg = backendProgress?.modules.find((m) => m.moduleId === currentModule.id);
                  return (
                    <span className={modProg?.isCompleted ? 'text-emerald-300 font-semibold' : 'text-teal-400 font-semibold'}>
                      {ui("Module:")} {currentModulePct}%
                      {modProg
                        ? modProg.isCompleted
                          ? ' (Completed)'
                          : ` (${modProg.completedActivities}/${modProg.totalActivities})`
                        : ''}
                    </span>
                  );
                })()}
                <span className="text-slate-400">
                  {ui("Est. Duration:")} {currentModule.estimatedMinutes} {ui("Mins")}
                </span>
              </div>
            </div>

            {useBackend && activeActivityType !== 'video' && (
              <ModuleAssessments key={currentModule.id} type={activeActivityType}
                base={'/api/v1/courses/' + course.id} refresh={reloadActivities}
                data={activities.data} error={activities.error} />
            )}

            {/* A. VIDEO PLAYER ACTIVITY */}
            {activeActivityType === 'video' && !activeVideo && (
              <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400 space-y-2">
                <Video className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="font-semibold text-slate-200">{ui("No lessons published in this module yet.")}</p>
                <p>{ui("Check the assignment and quiz tabs for other activities.")}</p>
              </div>
            )}
            {activeActivityType === 'video' && activeVideo && (
              <div className="space-y-4">
                {currentModule.videos.length > 1 && (
                  <div className="flex flex-wrap gap-2">
                    {currentModule.videos.map((vid, vIdx) => (
                      <button
                        key={vid.id}
                        onClick={() => setActiveVideoIndex(vIdx)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                          activeVideoIndex === vIdx
                            ? 'bg-teal-600 text-white shadow'
                            : 'bg-slate-900 border border-slate-850 text-slate-400 hover:text-white'
                        }`}
                      >
                        {useBackend ? vid.title : 'Lecture ' + (vIdx + 1) + ': ' + vid.durationFormatted}
                        {lessonStatuses?.some((l) => l.lessonId === vid.id && l.isCompleted) && ' (Completed)'}
                      </button>
                    ))}
                  </div>
                )}
                {/* Lesson Content Viewer (supports video, document, text, external_resource) */}
                {lessonLoading && (
                  <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-xs text-slate-300">
                    {ui("Loading lesson content...")}
                  </div>
                )}
                {lessonError && (
                  <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
                    {lessonError}
                  </div>
                )}
                {!lessonLoading && !lessonError && (
                  <>
                    {(!useBackend || (lessonDetail?.lessonType || 'video') === 'video') && (
                      lessonDetail?.videoProvider === 'local' && videoPlayback?.playbackUrl ? (
                        <div className="space-y-2">
                          <div className="relative aspect-video rounded-2xl bg-black border border-slate-800 overflow-hidden shadow-2xl">
                            <video
                              ref={videoElRef}
                              controls
                              controlsList="nodownload"
                              preload="metadata"
                              crossOrigin="use-credentials"
                              src={`${(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')}${videoPlayback.playbackUrl}`}
                              onLoadedMetadata={(e) => {
                                const el = e.currentTarget;
                                if (videoProgress.lastPositionSeconds > 0 && el.duration > videoProgress.lastPositionSeconds) {
                                  el.currentTime = videoProgress.lastPositionSeconds;
                                }
                              }}
                              onSeeking={(e) => {
                                const el = e.currentTarget;
                                if (el.currentTime > maxWatchedRef.current + 1.5) {
                                  el.currentTime = maxWatchedRef.current;
                                  setVideoProgress((prev) => ({
                                    ...prev,
                                    seekWarning: 'Forward skipping into unwatched sections is disabled.',
                                  }));
                                }
                              }}
                              onTimeUpdate={(e) => {
                                const el = e.currentTarget;
                                if (!el.paused && el.currentTime > maxWatchedRef.current) {
                                  maxWatchedRef.current = el.currentTime;
                                }
                                if (
                                  videoProgress.sessionId &&
                                  !el.paused &&
                                  Math.abs(el.currentTime - lastVideoTick.current) >= 5
                                ) {
                                  lastVideoTick.current = el.currentTime;
                                  void sendVideoProgressHeartbeat(
                                    activeLessonSummary!.id,
                                    videoProgress.sessionId,
                                    true,
                                  );
                                }
                              }}
                              onPause={(event) => {
                                // Pause precedes ended. Send the watched interval exactly once.
                                if (!event.currentTarget.ended && videoProgress.sessionId && activeLessonSummary) {
                                  lastVideoTick.current = event.currentTarget.currentTime;
                                  void sendVideoProgressHeartbeat(activeLessonSummary.id, videoProgress.sessionId, true);
                                }
                              }}
                              onEnded={() => {
                                if (videoProgress.sessionId && activeLessonSummary) {
                                  void sendVideoProgressHeartbeat(
                                    activeLessonSummary.id,
                                    videoProgress.sessionId,
                                    true,
                                  );
                                }
                              }}
                              className="w-full h-full"
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-[11px] text-slate-300">
                            <span className="flex flex-wrap items-center gap-2">
                              <span>
                                {ui("Watched:")} <strong className="text-white">{Math.round(videoProgress.watchedPercentage)}%</strong> {ui("· Resume:")}{' '}
                                <strong className="text-teal-400">{Math.round(videoProgress.lastPositionSeconds)}s</strong> {ui("· Max Watched:")}{' '}
                                <strong className="text-white">{Math.round(videoProgress.maxWatchedSeconds)}s</strong>
                              </span>
                              {videoProgress.isCompleted && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30">
                                  {ui("Completed")}{videoProgress.completedAt ? ` · ${new Date(videoProgress.completedAt).toLocaleDateString()}` : ''}
                                </span>
                              )}
                            </span>
                            {videoProgress.seekWarning && (
                              <span className="text-amber-300 font-semibold">{videoProgress.seekWarning}</span>
                            )}
                          </div>
                        </div>
                      ) : lessonDetail?.videoProvider === 'bunny' && !lessonDetail.resourceUrl ? (
                        <div className="p-6 rounded-2xl bg-slate-950 border border-indigo-500/30 space-y-2 text-left">
                          <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold uppercase tracking-wider">
                            <Video className="w-4 h-4" />
                            <span>{ui("Bunny Stream Video Lesson")}</span>
                          </div>
                          <p className="text-xs text-slate-300">
                            {ui("Video ID:")} <span className="font-mono text-indigo-300">{lessonDetail.bunnyVideoId || ui('Pending')}</span> •{' '}
                            {lessonDetail.videoResolution || 'HD'} •{' '}
                            {lessonDetail.isTranscoded ? 'Transcoded' : 'Processing'}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Playback will activate once Bunny Stream CDN credentials are configured for this environment.
                          </p>
                        </div>
                      ) : (lessonDetail?.resourceUrl || activeVideo.videoUrl) ? (
                        <div className="relative aspect-video rounded-2xl bg-black border border-slate-800 overflow-hidden shadow-2xl">
                          <iframe
                            src={lessonDetail?.resourceUrl || activeVideo.videoUrl}
                            title={lessonDetail?.title || activeVideo.title}
                            className="w-full h-full"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                      ) : (
                        <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
                          {ui("No video stream URL is configured for this lesson yet.")}
                        </div>
                      )
                    )}

                    {useBackend && lessonDetail?.lessonType === 'document' && (
                      <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 space-y-3 text-left">
                        <div className="flex items-center gap-2 text-teal-400 text-xs font-bold uppercase tracking-wider">
                          <FileText className="w-4 h-4" />
                          <span>{ui("Document Lesson")}</span>
                        </div>
                        <p className="text-xs text-slate-300">{lessonDetail.description || 'Review the attached lesson document below.'}</p>
                        {lessonDetail.resourceUrl && (
                          <a
                            href={lessonDetail.resourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{ui("Open Lesson Document")}</span>
                          </a>
                        )}
                      </div>
                    )}

                    {useBackend && lessonDetail?.lessonType === 'text' && (
                      <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 space-y-3 text-left">
                        <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
                          <BookOpen className="w-4 h-4" />
                          <span>{ui("Reading Lesson")}</span>
                        </div>
                        <div className="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                          {lessonDetail.contentText || lessonDetail.description || 'No reading content provided.'}
                        </div>
                        {(() => {
                          const lp = backendProgress?.modules
                            .flatMap((m) => m.lessons)
                            .find((l) => l.lessonId === lessonDetail.id);
                          return lp?.isCompleted ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-semibold border border-emerald-500/30">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {ui("Lesson Completed")}
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={completingTextLesson}
                              onClick={async () => {
                                setCompletingTextLesson(true);
                                try {
                                  await completeTextOrExternalLesson(course.id, lessonDetail.id);
                                  setSaveError(null);
                                } catch {
                                  setSaveError('Unable to save completion. Please try again.');
                                } finally {
                                  setCompletingTextLesson(false);
                                }
                              }}
                              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs text-white font-bold cursor-pointer"
                            >
                              {completingTextLesson ? 'Saving...' : 'Mark Lesson as Completed'}
                            </button>
                          );
                        })()}
                      </div>
                    )}

                    {useBackend && lessonDetail?.lessonType === 'external_resource' && (
                      <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800 space-y-3 text-left">
                        <div className="flex items-center gap-2 text-blue-400 text-xs font-bold uppercase tracking-wider">
                          <ExternalLink className="w-4 h-4" />
                          <span>{ui("External Learning Resource")}</span>
                        </div>
                        <p className="text-xs text-slate-300">{lessonDetail.description || 'Open the external resource to complete this lesson.'}</p>
                        <div className="flex flex-wrap items-center gap-3">
                          {lessonDetail.resourceUrl && (
                            <a
                              href={lessonDetail.resourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>{ui("Launch External Resource")}</span>
                            </a>
                          )}
                          {(() => {
                            const lp = backendProgress?.modules
                              .flatMap((m) => m.lessons)
                              .find((l) => l.lessonId === lessonDetail.id);
                            return lp?.isCompleted ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-semibold border border-emerald-500/30">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {ui("Lesson Completed")}
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={completingTextLesson}
                                onClick={async () => {
                                  setCompletingTextLesson(true);
                                  try {
                                    await completeTextOrExternalLesson(course.id, lessonDetail.id);
                                    setSaveError(null);
                                  } catch {
                                    setSaveError('Unable to save completion. Please try again.');
                                  } finally {
                                    setCompletingTextLesson(false);
                                  }
                                }}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs text-white font-bold cursor-pointer"
                              >
                                {completingTextLesson ? 'Saving...' : 'Mark Lesson as Completed'}
                              </button>
                            );
                          })()}
                        </div>
                      </div>
                    )}

                    {useBackend && (
                      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 text-left">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                          {ui("Attached Learning Materials (")}{lessonDetail?.materials.length || 0})
                        </h3>
                        {!lessonDetail || lessonDetail.materials.length === 0 ? (
                          <p className="text-xs text-slate-500">{ui("No additional learning materials attached to this lesson.")}</p>
                        ) : (
                          <div className="space-y-2">
                            {lessonDetail.materials.map((mat) => (
                              <div
                                key={mat.id}
                                className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-white truncate">{mat.title}</div>
                                  <div className="text-[11px] text-slate-400">
                                    {mat.materialType.toUpperCase()}
                                    {mat.fileType ? ` • ${mat.fileType}` : ''}
                                    {mat.fileSize ? ` • ${mat.fileSize}` : ''}
                                    {mat.languageCode ? ` • ${mat.languageCode.toUpperCase()}` : ''}
                                  </div>
                                  {mat.description && (
                                    <p className="text-[11px] text-slate-400 mt-1">{mat.description}</p>
                                  )}
                                </div>
                                {mat.fileUrl && (
                                  mat.fileUrl.startsWith('/api/') ? (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        disabled={docViewerLoading}
                                        onClick={() => void openDocumentViewer(mat.id)}
                                        className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs text-white font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                      >
                                        <BookOpen className="w-3.5 h-3.5" />
                                        <span>{docViewerLoading ? ui('Opening...') : ui('View')}</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
                                          try {
                                            const resp = await fetch(`${apiBase}${mat.fileUrl}`, {
                                              credentials: 'include',
                                            });
                                            if (!resp.ok) {
                                              const errData = await resp.json().catch(() => ({}));
                                              alert(
                                                errData.detail ||
                                                  (resp.status === 401
                                                    ? 'Your session has expired. Please sign in again.'
                                                    : `Failed to download material (status ${resp.status}).`)
                                              );
                                              return;
                                            }
                                            const blob = await resp.blob();
                                            const disp = resp.headers.get('content-disposition') || '';
                                            const match = disp.match(/filename="?([^"]+)"?/i);
                                            const filename = match?.[1] || `${mat.title}`;
                                            const objUrl = URL.createObjectURL(blob);
                                            const a = document.createElement('a');
                                            a.href = objUrl;
                                            a.download = filename;
                                            document.body.appendChild(a);
                                            a.click();
                                            a.remove();
                                            URL.revokeObjectURL(objUrl);
                                          } catch {
                                            alert('Network error occurred while downloading the material.');
                                          }
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-teal-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                        <span>{ui("Download")}</span>
                                      </button>
                                    </div>
                                  ) : (
                                    <a
                                      href={mat.fileUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-teal-300 font-semibold shrink-0 inline-flex items-center gap-1"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                      <span>{ui("Open")}</span>
                                    </a>
                                  )
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-mono text-teal-400 font-semibold">
                        {ui("Module")} {currentModule.number} • {useBackend ? ui('Lesson') : 'Video Lecture'}
                      </span>
                      <h2 className="text-base sm:text-lg font-bold text-white">
                        {activeVideo.title}
                      </h2>
                    </div>

                    {useBackend ? (
                      <span role="status" className="text-xs font-semibold text-teal-300">
                        {activeStatus?.isCompleted ? ui('Lesson completed') : activeStatus?.pendingReason || 'Checking lesson progress...'}
                      </span>
                    ) : (
                      <button
                        onClick={handleCompleteActiveVideo}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer self-start sm:self-auto ${
                          isVideoDone(activeVideo.id)
                            ? 'bg-emerald-950/80 border border-emerald-600 text-emerald-300'
                            : 'bg-teal-600 hover:bg-teal-500 text-white shadow'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{isVideoDone(activeVideo.id) ? 'Completed ✓' : ui('Mark as Complete')}</span>
                      </button>
                    )}
                  </div>
                  {saveError && <p role="alert" className="text-xs text-rose-300">{saveError}</p>}
                  {progressError && <button type="button" className="text-xs text-amber-300" onClick={refreshProgress}>
                    {ui("Progress unavailable. Retry")}
                  </button>}

                  <p className="text-xs text-slate-300 leading-relaxed">
                    {activeVideo.description}
                  </p>

                  <div className="pt-3 border-t border-slate-800 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      {ui("Core Learning Takeaways:")}
                    </span>
                    <ul className="space-y-1 text-xs text-slate-300">
                      {activeVideo.keyTakeaways.map((takeaway, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-teal-400 mt-1.5 shrink-0" />
                          <span>{takeaway}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* B. ASSIGNMENT ACTIVITY */}
            {!useBackend && activeActivityType === 'assignment' && (
              <div className="space-y-4">
                {activeAssignment ? (
                  <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                      <div>
                        <span className="text-xs font-mono text-amber-400 font-semibold">
                          {ui("Module")} {currentModule.number} {ui("Assignment")}
                        </span>
                        <h3 className="text-base font-bold text-white">
                          {activeAssignment.title}
                        </h3>
                      </div>

                      <span
                        className={`px-3 py-1 rounded-xl text-xs font-semibold self-start sm:self-auto ${
                          isAssignmentDone(activeAssignment.id)
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {isAssignmentDone(activeAssignment.id) ? 'Submitted for Review' : ui('Pending Submission')}
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {activeAssignment.description}
                    </p>

                    <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2 text-xs">
                      <strong className="text-white block font-semibold">{ui("Detailed Instructions:")}</strong>
                      <p className="text-slate-300 leading-relaxed">{activeAssignment.instructions}</p>
                      <div className="flex items-center gap-4 text-[11px] text-slate-400 pt-2 border-t border-slate-900">
                        <span>{ui("Expected Time:")} <strong className="text-white">{activeAssignment.estimatedMinutes} {ui("Minutes")}</strong></span>
                        <span>•</span>
                        <span>{ui("Maximum Score:")} <strong className="text-white">{activeAssignment.maxMarks} {ui("Marks")}</strong></span>
                      </div>
                    </div>

                    {/* Rubric */}
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        {ui("Grading Criteria:")}
                      </span>
                      <div className="flex flex-wrap gap-2 text-xs">
                        {activeAssignment.rubric.map((r, i) => (
                          <span key={i} className="px-2.5 py-1 rounded-lg bg-slate-950 text-slate-300 border border-slate-800">
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>

                    {assignmentSubmittedBanner && (
                      <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-700 text-xs text-emerald-200 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{ui("Assignment submitted successfully! Module completion percentage updated.")}</span>
                      </div>
                    )}

                    {/* Submission Form */}
                    <form onSubmit={handleSubmitAssignmentForm} className="pt-2 space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          {ui("Upload Assignment File / Document")}
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="file"
                            id="asg-file-input"
                            className="hidden"
                            onChange={(e) => {
                              if (e.target.files && e.target.files[0]) {
                                setAssignmentFile(e.target.files[0].name);
                              }
                            }}
                          />
                          <label
                            htmlFor="asg-file-input"
                            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-teal-400 text-xs font-semibold cursor-pointer border border-slate-700 inline-flex items-center gap-1.5"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>{ui("Choose Document (PDF/DOCX)")}</span>
                          </label>
                          <span className="text-xs text-slate-400 truncate">
                            {assignmentFile || 'No file chosen (A standard template will be submitted if omitted)'}
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-300 mb-1">
                          Submission Reflections / Clinical Rationale (Optional)
                        </label>
                        <textarea
                          rows={3}
                          value={assignmentNotes}
                          onChange={(e) => setAssignmentNotes(e.target.value)}
                          placeholder="Type any case analysis notes, reflections, or questions for the evaluator..."
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                        />
                      </div>

                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer transition-colors shadow"
                      >
                        {isAssignmentDone(activeAssignment.id) ? 'Upload Revised Document' : 'Submit Assignment for Grading'}
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
                    {ui("No assignment required for this module.")}
                  </div>
                )}
              </div>
            )}

            {/* C. MODULE QUIZ ACTIVITY */}
            {!useBackend && activeActivityType === 'quiz' && (
              <div className="space-y-4">
                {activeQuiz ? (
                  <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
                      <div>
                        <span className="text-xs font-mono text-blue-400 font-semibold">
                          {ui("Module")} {currentModule.number} {ui("Knowledge Check")}
                        </span>
                        <h3 className="text-base font-bold text-white">
                          {activeQuiz.title}
                        </h3>
                      </div>
                      <span className="text-xs text-slate-400">
                        {activeQuiz.questions.length} {ui("Questions • Pass:")} {activeQuiz.passingScore}%
                      </span>
                    </div>

                    {quizScoreCard && (
                      <div
                        className={`p-4 rounded-xl border text-xs space-y-1 ${
                          quizScoreCard.passed
                            ? 'bg-emerald-950/40 border-emerald-700 text-emerald-200'
                            : 'bg-rose-950/40 border-rose-700 text-rose-200'
                        }`}
                      >
                        <strong className="block text-sm">
                          {quizScoreCard.passed ? 'Quiz Passed! (+ Module Progress Updated)' : 'Score: ' + quizScoreCard.score + '%'}
                        </strong>
                        <p>
                          {ui("Your calculated score:")} <strong>{quizScoreCard.score}%</strong>. Detailed correct answers are highlighted below.
                        </p>
                      </div>
                    )}

                    <div className="space-y-4">
                      {activeQuiz.questions.map((q, qIndex) => {
                        const chosen = quizAnswers[q.id];
                        return (
                          <div
                            key={q.id}
                            className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5"
                          >
                            <h4 className="text-xs sm:text-sm font-semibold text-white">
                              {qIndex + 1}. {q.question}
                            </h4>

                            <div className="space-y-1.5">
                              {q.options.map((opt, optIndex) => {
                                const isSelected = chosen === optIndex;
                                const isCorrect = q.correctIndex === optIndex;

                                let optBorder = 'border-slate-800 bg-slate-900 text-slate-300';
                                if (quizScoreCard) {
                                  if (isCorrect) optBorder = 'border-emerald-600 bg-emerald-950/80 text-emerald-200 font-bold';
                                  else if (isSelected && !isCorrect) optBorder = 'border-rose-600 bg-rose-950/80 text-rose-200 line-through';
                                } else if (isSelected) {
                                  optBorder = 'border-teal-500 bg-teal-950 text-white font-medium ring-1 ring-teal-500';
                                }

                                return (
                                  <button
                                    key={optIndex}
                                    onClick={() =>
                                      !quizScoreCard &&
                                      setQuizAnswers((prev) => ({ ...prev, [q.id]: optIndex }))
                                    }
                                    className={`w-full p-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer flex items-center justify-between ${optBorder}`}
                                  >
                                    <span>
                                      <strong className="mr-1.5">{String.fromCharCode(65 + optIndex)}.</strong>
                                      {opt}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>

                            {quizScoreCard && (
                              <p className="text-[11px] text-teal-300 pt-1 leading-relaxed">
                                <strong>{ui("Rationale:")}</strong> {q.explanation}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-2 flex justify-end gap-3">
                      {quizScoreCard ? (
                        <button
                          onClick={() => {
                            setQuizScoreCard(null);
                            setQuizAnswers({});
                          }}
                          className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          {ui("Retake Quiz")}
                        </button>
                      ) : (
                        <button
                          onClick={handleScoreModuleQuiz}
                          className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer transition-colors shadow"
                        >
                          {ui("Submit Quiz Answers")}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
                    {ui("No quiz attached to this module.")}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Module Navigation Sidebar (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {ui("Course Modules (")}{course.modules.length})
                </span>
                <span className="text-xs font-bold text-teal-400">
                  {ui("Module")} {currentModule.number} {ui("of")} {course.modules.length}
                </span>
              </div>

              {/* Module List with completion percentages */}
              <div className="space-y-3">
                {course.modules.map((mod, idx) => {
                  const isCurrent = activeModuleIndex === idx;
                  const modPct = calculateModuleProgressPercentage(course.id, mod.id);

                  return (
                    <button
                      key={mod.id}
                      onClick={() => selectModule(idx)}
                      className={`w-full p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
                        isCurrent
                          ? 'bg-slate-950 border-teal-500 ring-1 ring-teal-500/50 shadow'
                          : 'bg-slate-950/60 hover:bg-slate-850 border-slate-850 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-teal-400">
                          {ui("Module")} {mod.number}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-slate-400">
                          {modPct}{ui("% Completed")}
                        </span>
                      </div>

                      <h4 className="text-xs font-bold text-white line-clamp-1">
                        {mod.title}
                      </h4>

                      {/* Mini Progress Bar */}
                      <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
                        <div
                          className="h-full bg-teal-400 rounded-full"
                          style={{ width: `${modPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Prev / Next Module Navigation */}
              <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                <button
                  disabled={activeModuleIndex === 0}
                  onClick={() => selectModule(activeModuleIndex - 1)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-slate-200 cursor-pointer disabled:cursor-not-allowed"
                >
                  {ui("Previous Module")}
                </button>
                <button
                  disabled={activeModuleIndex === course.modules.length - 1}
                  onClick={() => selectModule(activeModuleIndex + 1)}
                  className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed"
                >
                  {ui("Next Module")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DISCUSSION FORUM */}
      {!expired && learningTab === 'discussions' && useBackend && (
        <CourseDiscussionForum key={course.id} courseId={course.id} request={requestDiscussions} />
      )}
      {learningTab === 'discussions' && !useBackend && (
        <div className="space-y-5">
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">
                Course Discussion Forum & Clinical Doubt Clearing
              </h3>
              <p className="text-xs text-slate-400">
                Engage with fellow practitioners, clinical supervisors, and faculty experts.
              </p>
            </div>

            <button
              onClick={() => setShowNewThreadModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer transition-colors shadow self-start sm:self-auto"
            >
              <MessageSquare className="w-4 h-4" />
              <span>{ui("Post New Question")}</span>
            </button>
          </div>

          {/* Threads List */}
          <div className="space-y-4">
            {courseDiscussions.length === 0 ? (
              <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400 space-y-2">
                <MessageSquare className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="font-semibold text-slate-200">{ui("No discussions started yet.")}</p>
                <p>Be the first to post a question or clinical reflection for this course.</p>
              </div>
            ) : (
            courseDiscussions.map((thread) => (
              <div
                key={thread.id}
                className="p-5 sm:p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-bold text-teal-300">{thread.authorName}</span>
                      <span className="text-[10px] text-slate-400">({thread.authorRole})</span>
                      <span className="text-[10px] text-slate-500">• {thread.date}</span>
                    </div>
                    <h4 className="text-sm sm:text-base font-bold text-white">
                      {thread.title}
                    </h4>
                  </div>

                  <button
                    onClick={() => upvoteDiscussion(thread.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-teal-500 text-slate-300 hover:text-teal-400 text-xs cursor-pointer transition-colors shrink-0"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>{thread.upvotes}</span>
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed bg-slate-950/60 p-3.5 rounded-xl border border-slate-850">
                  {thread.content}
                </p>

                {/* Replies list */}
                <div className="space-y-2.5 pl-4 sm:pl-6 border-l-2 border-slate-800 ml-2">
                  {thread.replies.map((reply) => (
                    <div
                      key={reply.id}
                      className={`p-3.5 rounded-xl text-xs space-y-1 ${
                        reply.isInstructor
                          ? 'bg-teal-950/40 border border-teal-700/60 text-slate-200'
                          : 'bg-slate-950 border border-slate-850 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <strong className={reply.isInstructor ? 'text-teal-300' : 'text-white'}>
                          {reply.authorName}
                        </strong>
                        {reply.isInstructor && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-teal-500/20 text-teal-300 border border-teal-500/40">
                            {ui("Faculty Answer")}
                          </span>
                        )}
                        <span className="text-[10px] text-slate-500">• {reply.date}</span>
                      </div>
                      <p className="leading-relaxed">{reply.content}</p>
                    </div>
                  ))}

                  {/* Add Reply Input */}
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Write a peer reply or clarification..."
                      value={replyInput[thread.id] || ''}
                      onChange={(e) =>
                        setReplyInput((prev) => ({ ...prev, [thread.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && replyInput[thread.id]?.trim()) {
                          addDiscussionReply(thread.id, replyInput[thread.id].trim());
                          setReplyInput((prev) => ({ ...prev, [thread.id]: '' }));
                        }
                      }}
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                    />
                    <button
                      onClick={() => {
                        if (replyInput[thread.id]?.trim()) {
                          addDiscussionReply(thread.id, replyInput[thread.id].trim());
                          setReplyInput((prev) => ({ ...prev, [thread.id]: '' }));
                        }
                      }}
                      className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
            )}
          </div>

          {/* New Question Modal */}
          {showNewThreadModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
              <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 text-left shadow-2xl space-y-4 relative">
                <button
                  onClick={() => setShowNewThreadModal(false)}
                  className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>

                <h3 className="text-base font-bold text-white">{ui("Post New Discussion Topic")}</h3>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newThreadTitle.trim() || !newThreadContent.trim()) return;
                    addDiscussionThread(course.id, newThreadTitle.trim(), newThreadContent.trim(), [newThreadTag]);
                    setNewThreadTitle('');
                    setNewThreadContent('');
                    setShowNewThreadModal(false);
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      {ui("Question / Topic Headline")}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Managing boundary issues in home visits..."
                      value={newThreadTitle}
                      onChange={(e) => setNewThreadTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      {ui("Category Tag")}
                    </label>
                    <select
                      value={newThreadTag}
                      onChange={(e) => setNewThreadTag(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 focus:outline-none"
                    >
                      <option value="Clinical Question">Clinical Question</option>
                      <option value="Assignment Doubt">Assignment Doubt</option>
                      <option value="Pharmacology Query">Pharmacology Query</option>
                      <option value="Ethics & Law">Ethics & Law</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Detailed Explanation / Context
                    </label>
                    <textarea
                      rows={4}
                      required
                      placeholder="Provide full clinical background or video reference..."
                      value={newThreadContent}
                      onChange={(e) => setNewThreadContent(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowNewThreadModal(false)}
                      className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      {ui("Cancel")}
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
                    >
                      {ui("Publish Topic")}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BOOK A SESSION WITH TREDA */}
      {learningTab === 'book-session' && useBackend && <CourseBookings key={course.id} courseId={course.id} accessExpired={expired} />}
      {learningTab === 'book-session' && !useBackend && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
            <span className="text-xs font-mono font-bold uppercase text-teal-400">
              One-on-One Faculty Supervision
            </span>
            <h3 className="text-base sm:text-lg font-bold text-white">
              Book a Dedicated Mentorship Session with a TREDA Trainer
            </h3>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Learners enrolled in certification courses can schedule individual 1-on-1 virtual mentoring sessions with senior clinical consultants, psychiatrists, and psychotherapy supervisors to discuss complex field cases or clarification.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Trainer Selection List */}
            <div className="lg:col-span-7 space-y-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Available Demonstration Faculty Trainers:
              </h4>

              <div className="space-y-3">
                {DEMO_TRAINERS.map((trainer) => {
                  const isSelected = selectedTrainer.id === trainer.id;
                  return (
                    <div
                      key={trainer.id}
                      onClick={() => {
                        setSelectedTrainer(trainer);
                        setBookingDate(trainer.availableDates[0]);
                        setBookingSlot(trainer.availableSlots[0]);
                      }}
                      className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer flex items-start gap-4 ${
                        isSelected
                          ? 'bg-slate-950 border-teal-500 ring-1 ring-teal-500/50 shadow-md'
                          : 'bg-slate-900 hover:bg-slate-850 border-slate-800'
                      }`}
                    >
                      <img
                        src={trainer.avatarUrl}
                        alt={trainer.trainerName}
                        className="w-12 h-12 rounded-xl object-cover border border-teal-500/40 shrink-0"
                      />
                      <div className="space-y-1 text-xs min-w-0">
                        <div className="flex items-center justify-between">
                          <h5 className="font-bold text-white text-sm">{trainer.trainerName}</h5>
                          {isSelected && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-teal-500/20 text-teal-300 border border-teal-500/40">
                              {ui("Selected")}
                            </span>
                          )}
                        </div>
                        <span className="text-teal-400 font-medium block">{trainer.designation}</span>
                        <span className="text-slate-400 block font-mono text-[11px]">{trainer.specialization}</span>
                        <p className="text-slate-300 leading-relaxed pt-1 line-clamp-2">{trainer.bio}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Booking Form Card */}
            <div className="lg:col-span-5 rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4 shadow-xl">
              <h4 className="text-sm font-bold text-white">
                Schedule Session with {selectedTrainer.trainerName.split(',')[0]}
              </h4>

              <form onSubmit={handleConfirmBooking} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Select Available Consultation Date:
                  </label>
                  <select
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none"
                  >
                    {selectedTrainer.availableDates.map((date) => (
                      <option key={date} value={date}>
                        {date}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Select Preferred Time Slot:
                  </label>
                  <select
                    value={bookingSlot}
                    onChange={(e) => setBookingSlot(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none"
                  >
                    {selectedTrainer.availableSlots.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Session Agenda / Key Clinical Questions:
                  </label>
                  <textarea
                    rows={3}
                    required
                    placeholder="Specify the topics or cases you wish to discuss..."
                    value={bookingNotes}
                    onChange={(e) => setBookingNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-400">
                  Demonstration booking engine: instant confirmation simulated locally.
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer transition-colors shadow-lg"
                >
                  {ui("Submit Session Request")}
                </button>
              </form>
            </div>
          </div>

          {/* Past / Confirmed Bookings */}
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <h4 className="text-sm font-bold text-white">Your Booked Trainer Consultations</h4>
            {sessionBookings.length === 0 ? (
              <p className="text-xs text-slate-400">{ui("No sessions scheduled yet.")}</p>
            ) : (
              <div className="space-y-2">
                {sessionBookings.map((b) => (
                  <div
                    key={b.id}
                    className="p-3.5 rounded-xl bg-slate-950 border border-slate-850 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <strong className="text-white block">{b.trainerName}</strong>
                      <span className="text-slate-400 text-[11px]">
                        {ui("Slot:")} {b.date} at {b.timeSlot} • Agenda: &ldquo;{b.notes}&rdquo;
                      </span>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-teal-500/20 text-teal-300 border border-teal-500/40 self-start sm:self-auto">
                      {b.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Booking Success Modal */}
          {bookingSuccessModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
              <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-teal-600/70 p-6 text-center shadow-2xl space-y-4">
                <CheckCircle2 className="w-12 h-12 text-teal-400 mx-auto" />
                <h3 className="text-base font-bold text-white">Session Request Confirmed!</h3>
                <p className="text-xs text-slate-300">
                  Your mentorship consultation with <strong>{selectedTrainer.trainerName}</strong> has been registered for <strong>{bookingDate}</strong> at <strong>{bookingSlot}</strong>.
                </p>
                <button
                  onClick={() => setBookingSuccessModal(false)}
                  className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
                >
                  {ui("Close & View Schedule")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: FINAL COURSE ASSESSMENT */}
      {useBackend && (learningTab === 'final-assessment' || learningTab === 'certificate') && (
        <CourseFinals key={course.id + learningTab} courseId={course.id} showCertificate={learningTab === 'certificate'} />
      )}

      {!useBackend && learningTab === 'final-assessment' && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
            <span className="text-xs font-mono font-bold uppercase text-teal-400">
              Accreditation Requirement
            </span>
            <h3 className="text-base sm:text-lg font-bold text-white">
              {course.finalAssessment.title}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
              {course.finalAssessment.instructions}
            </p>
            <div className="flex flex-wrap gap-4 text-xs text-slate-400 pt-2 border-t border-slate-800">
              <span>{ui("Duration:")} <strong className="text-white">{course.finalAssessment.durationMinutes} {ui("Minutes")}</strong></span>
              <span>•</span>
              <span>{ui("Total Questions:")} <strong className="text-white">{course.finalAssessment.questions.length} MCQs</strong></span>
              <span>•</span>
              <span>{ui("Passing Threshold:")} <strong className="text-teal-400">{course.finalAssessment.passingPercentage}%</strong></span>
            </div>
          </div>

          {faSubmitted && faResult ? (
            <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-5 text-center">
              <div
                className={`p-6 rounded-2xl border max-w-lg mx-auto space-y-2 ${
                  faResult.passed ? 'bg-emerald-950/40 border-emerald-700' : 'bg-rose-950/40 border-rose-700'
                }`}
              >
                <Award className={`w-14 h-14 mx-auto ${faResult.passed ? 'text-emerald-400' : 'text-rose-400'}`} />
                <h3 className="text-xl font-extrabold text-white">
                  {faResult.passed ? 'Congratulations! You Passed the Final Assessment!' : 'Assessment Attempt Recorded'}
                </h3>
                <p className="text-xs text-slate-200">
                  {ui("Final Examination Score:")} <strong className="text-lg text-white">{faResult.score}%</strong> (Passing benchmark: {course.finalAssessment.passingPercentage}%)
                </p>
                {faResult.passed && (
                  <p className="text-xs text-emerald-300 pt-1 font-semibold">
                    Your official TREDA Certificate of Competency has been unlocked and generated in the Certification tab!
                  </p>
                )}
              </div>

              <div className="flex justify-center gap-3">
                <button
                  onClick={() => {
                    setFaSubmitted(false);
                    setFaAnswers({});
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold hover:bg-slate-700 cursor-pointer"
                >
                  {ui("Retake Assessment")}
                </button>
                {faResult.passed && (
                  <button
                    onClick={() => setLearningTab('certificate')}
                    className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
                  >
                    View Official Certificate →
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {course.finalAssessment.questions.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400 space-y-2">
                  <Award className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="font-semibold text-slate-200">{ui("Final Assessment Not Configured Yet")}</p>
                  <p>{ui("No final examination questions are available for this course yet.")}</p>
                </div>
              ) : (
                <>
                  {course.finalAssessment.questions.map((q, qIndex) => {
                const chosen = faAnswers[q.id];
                return (
                  <div
                    key={q.id}
                    className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
                  >
                    <h4 className="text-xs sm:text-sm font-semibold text-white">
                      {ui("Question")} {qIndex + 1}: {q.question}
                    </h4>

                    <div className="space-y-2">
                      {q.options.map((option, optIdx) => {
                        const isSelected = chosen === optIdx;
                        return (
                          <button
                            key={optIdx}
                            onClick={() => setFaAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                            className={`w-full p-3 rounded-xl border text-left text-xs transition-all cursor-pointer flex items-center justify-between ${
                              isSelected
                                ? 'bg-teal-950 border-teal-500 text-white font-medium ring-1 ring-teal-500'
                                : 'bg-slate-950 hover:bg-slate-850 border-slate-850 text-slate-300'
                            }`}
                          >
                            <span>
                              <strong className="mr-2">{String.fromCharCode(65 + optIdx)}.</strong>
                              {option}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  {ui("Answered")} {Object.keys(faAnswers).length} {ui("of")} {course.finalAssessment.questions.length} {ui("questions")}
                </span>
                <button
                  onClick={handleScoreFinalAssessment}
                  disabled={Object.keys(faAnswers).length === 0}
                  className="px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer transition-colors shadow"
                >
                  {ui("Submit Final Assessment")}
                </button>
              </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: COURSE FEEDBACK */}
      {learningTab === 'feedback' && (
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-2 text-center">
            <h3 className="text-base font-bold text-white">{ui("Course Feedback & Quality Evaluation")}</h3>
            <p className="text-xs text-slate-400">
              {ui("Help TREDA Academic Directorate maintain institutional excellence in mental health instruction.")}
            </p>
          </div>

          {useBackendFeedback ? (
            <div className="space-y-4">
              {backendFeedbackError && (
                <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                  {backendFeedbackError}
                </div>
              )}
              {backendFeedbackForms.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-400">
                  {ui("No feedback form has been published for this course yet.")}
                </div>
              ) : (
                backendFeedbackForms.map(({ form, hasSubmitted }) => (
                  <div
                    key={form.id}
                    className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-5"
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                      <div>
                        <h4 className="text-sm font-bold text-white">{form.title}</h4>
                        {(form.instructions || form.description) && (
                          <p className="text-xs text-slate-400 mt-1">
                            {form.instructions || form.description}
                          </p>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          hasSubmitted
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {hasSubmitted ? ui('Submitted') : ui('Pending')}
                      </span>
                    </div>

                    {hasSubmitted && !form.allowResubmission ? (
                      <div className="p-6 rounded-xl bg-emerald-950/40 border border-emerald-700/60 text-center space-y-2">
                        <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                        <div className="text-sm font-bold text-white">
                          {ui("Feedback Submitted!")}
                        </div>
                        <p className="text-xs text-emerald-300">
                          {ui("Thank you. Your response has been recorded.")}
                        </p>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => void handleBackendFeedbackSubmit(e, form)}
                        className="space-y-4 text-xs"
                      >
                        {form.questions.map((q) => {
                          const current = backendFeedbackAnswers[q.id] || {};
                          const labels = q.ratingLabels || {
                            '1': 'Very Poor',
                            '2': 'Poor',
                            '3': 'Average',
                            '4': 'Good',
                            '5': 'Excellent',
                          };
                          return (
                            <div
                              key={q.id}
                              className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2"
                            >
                              <div className="font-semibold text-slate-100">
                                {q.sequenceOrder}. {q.questionText}{' '}
                                {q.isRequired ? (
                                  <span className="text-rose-400">{ui("* Required")}</span>
                                ) : (
                                  <span className="text-slate-500">{ui("(Optional)")}</span>
                                )}
                              </div>

                              {q.questionType === 'star_rating' && (
                                <div className="flex flex-wrap items-center gap-2">
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <button
                                      key={star}
                                      type="button"
                                      onClick={() =>
                                        setBackendFeedbackAnswers((prev) => ({
                                          ...prev,
                                          [q.id]: { ...prev[q.id], ratingValue: star },
                                        }))
                                      }
                                      className="p-1 cursor-pointer"
                                      title={labels[String(star)] || `${star} Stars`}
                                    >
                                      <Star
                                        className={`w-5 h-5 ${
                                          star <= (current.ratingValue || 0)
                                            ? 'text-amber-400 fill-amber-400'
                                            : 'text-slate-700'
                                        }`}
                                      />
                                    </button>
                                  ))}
                                  {current.ratingValue && (
                                    <span className="text-amber-300 font-semibold ml-2">
                                      {current.ratingValue} ★ —{' '}
                                      {labels[String(current.ratingValue)] || ''}
                                    </span>
                                  )}
                                </div>
                              )}

                              {q.questionType === 'text' && (
                                <textarea
                                  rows={3}
                                  value={current.textValue || ''}
                                  onChange={(e) =>
                                    setBackendFeedbackAnswers((prev) => ({
                                      ...prev,
                                      [q.id]: { ...prev[q.id], textValue: e.target.value },
                                    }))
                                  }
                                  placeholder={ui("Enter your feedback...")}
                                  className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-white outline-none focus:border-teal-500"
                                />
                              )}

                              {q.questionType === 'multiple_choice' && (
                                <div className="space-y-1.5">
                                  {(q.options || []).map((opt) => (
                                    <label
                                      key={opt}
                                      className="flex items-center gap-2 text-slate-300 cursor-pointer"
                                    >
                                      <input
                                        type="radio"
                                        name={`fb-${q.id}`}
                                        checked={current.choiceValue === opt}
                                        onChange={() =>
                                          setBackendFeedbackAnswers((prev) => ({
                                            ...prev,
                                            [q.id]: { ...prev[q.id], choiceValue: opt },
                                          }))
                                        }
                                      />
                                      <span>{opt}</span>
                                    </label>
                                  ))}
                                </div>
                              )}

                              {q.questionType === 'yes_no' && (
                                <div className="flex gap-3">
                                  {[
                                    { val: true, label: 'Yes' },
                                    { val: false, label: 'No' },
                                  ].map((opt) => (
                                    <button
                                      key={String(opt.val)}
                                      type="button"
                                      onClick={() =>
                                        setBackendFeedbackAnswers((prev) => ({
                                          ...prev,
                                          [q.id]: { ...prev[q.id], booleanValue: opt.val },
                                        }))
                                      }
                                      className={`px-3.5 py-1.5 rounded-lg border font-semibold ${
                                        current.booleanValue === opt.val
                                          ? 'bg-teal-600 border-teal-500 text-white'
                                          : 'bg-slate-900 border-slate-800 text-slate-300'
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        <button
                          type="submit"
                          disabled={submittingBackendFeedback}
                          className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-bold cursor-pointer"
                        >
                          {submittingBackendFeedback
                            ? ui('Submitting...')
                            : ui('Submit Course Feedback')}
                        </button>
                      </form>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : feedbackSubmittedSuccess ? (
            <div className="p-8 rounded-2xl bg-emerald-950/40 border border-emerald-700 text-center space-y-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <h4 className="text-base font-bold text-white">{ui("Thank You for Your Evaluation!")}</h4>
              <p className="text-xs text-emerald-300">
                Your feedback has been submitted to the TREDA Curriculum Quality Assurance Board.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSendFeedback} className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-5 text-xs">
              {[
                { key: 'overall', label: '1. Overall Course Quality & Relevance' },
                { key: 'content', label: '2. Scientific & Clinical Content Rigor' },
                { key: 'video', label: '3. Video Lecture & Audio Clarity' },
                { key: 'trainer', label: '4. Faculty Effectiveness & Empathy' },
                { key: 'experience', label: '5. Overall Learning Platform Experience' },
              ].map(({ key, label }) => (
                <div key={key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-850">
                  <span className="font-semibold text-slate-200">{label}</span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        type="button"
                        key={star}
                        onClick={() =>
                          setFeedbackRatings((prev) => ({ ...prev, [key]: star }))
                        }
                        className="p-1 cursor-pointer"
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= feedbackRatings[key as keyof typeof feedbackRatings]
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-slate-700'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              ))}

              <div>
                <label className="block font-semibold text-slate-300 mb-1">
                  Qualitative Suggestions for Future Curriculum Improvement:
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Share recommendations regarding case scenarios, assignments, or additional topics..."
                  value={feedbackSuggestions}
                  onChange={(e) => setFeedbackSuggestions(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer transition-colors shadow"
              >
                {ui("Submit Course Evaluation")}
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 6: COURSE CERTIFICATION */}
      {!useBackend && learningTab === 'certificate' && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-2">
            <h3 className="text-base font-bold text-white">Official Certificate of Competence</h3>
            <p className="text-xs text-slate-400">
              Verified qualification issued upon satisfaction of clinical assessment standards.
            </p>
          </div>

          {earnedCertificate || faResult?.passed ? (
            /* Render Authentic Certificate Canvas */
            <div className="max-w-2xl mx-auto rounded-3xl bg-slate-950 border-4 border-double border-teal-600/70 p-8 sm:p-12 text-center shadow-2xl relative">
              <span className="text-[11px] font-mono uppercase tracking-widest text-teal-400 font-bold block mb-1">
                TRAINING AND RESEARCH DEVELOPMENT ASSOCIATION (TREDA), BANGALORE
              </span>
              <span className="text-[10px] text-slate-400 tracking-wider block mb-6">
                DEPARTMENT OF PSYCHOSOCIAL REHABILITATION & CLINICAL ADDICTION STUDIES
              </span>

              <h2 className="text-xl sm:text-2xl font-serif font-extrabold text-white uppercase tracking-wider mb-2">
                Certificate of Competence
              </h2>
              <p className="text-xs text-slate-400 mb-6">
                This is to certify that
              </p>

              <h3 className="text-2xl sm:text-3xl font-serif font-bold text-teal-300 underline decoration-teal-500 underline-offset-8 mb-6">
                {userProfile.name}
              </h3>

              <p className="text-xs text-slate-300 max-w-lg mx-auto leading-relaxed mb-6">
                has successfully fulfilled all curricular requirements, clinical case analyses, interactive supervision sessions, and comprehensive examinations for
              </p>

              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-sm sm:text-base font-bold text-white mb-6">
                {course.title}
              </div>

              <div className="grid grid-cols-2 gap-6 pt-6 border-t border-slate-800 text-left text-xs">
                <div>
                  <span className="block text-[10px] uppercase font-bold text-slate-500">Certificate ID</span>
                  <span className="font-mono text-slate-200">{earnedCertificate?.certificateNumber || 'CERT-TREDA-ADD-8821'}</span>
                  <span className="block text-[10px] text-teal-400 mt-1">Verification: Valid</span>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] uppercase font-bold text-slate-500">Date of Award</span>
                  <span className="text-slate-200">{earnedCertificate?.issueDate || '01 Nov 2026'}</span>
                  <span className="block text-[10px] text-slate-400 mt-1">Directorate Seal Applied</span>
                </div>
              </div>

              <div className="mt-8 flex justify-center gap-3">
                <button
                  onClick={() => alert(`Printing official certificate for "${userProfile.name}" - ${course.title} (PDF)`)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer shadow-lg"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Official Certificate (PDF)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-10 rounded-2xl bg-slate-900 border border-slate-800 text-center max-w-md mx-auto space-y-3">
              <Award className="w-12 h-12 text-slate-600 mx-auto" />
              <h4 className="text-base font-bold text-white">Certificate Locked</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                You must complete all 5 modules and score at least <strong>70%</strong> on the Final Assessment to unlock your official certificate.
              </p>
              <button
                onClick={() => setLearningTab('final-assessment')}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer"
              >
                Go to Final Assessment
              </button>
            </div>
          )}
        </div>
      )}
      {/* In-Platform Document Viewer Modal (Stage 3A) */}
      {!expired && docViewer && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-4xl max-h-[90vh] rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl flex flex-col overflow-hidden text-left">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">{docViewer.title}</h3>
                <p className="text-[11px] text-slate-400">
                  {docViewer.viewerType === 'pdf'
                    ? `PDF • Page ${docViewer.currentPage} / ${docViewer.totalPages} • Active Time: ${Math.floor(docViewer.accumulatedActiveSeconds / 60)}m ${docViewer.accumulatedActiveSeconds % 60}s`
                    : docViewer.viewerType === 'docx_sections'
                      ? `Word Document • Section ${docViewer.currentPage} / ${docViewer.totalPages} • Active Time: ${Math.floor(docViewer.accumulatedActiveSeconds / 60)}m ${docViewer.accumulatedActiveSeconds % 60}s`
                      : 'Document Preview Unavailable'}
                  {docViewer.effectiveRequiredReadingSeconds
                    ? ` / ${Math.floor(docViewer.effectiveRequiredReadingSeconds / 60)}m ${docViewer.effectiveRequiredReadingSeconds % 60}s required`
                    : ' • Required duration not configured'}
                  {docViewer.reachedEnd ? ' • End reached' : ''}
                  {docViewer.inactivityPaused ? ' • Timer paused (inactive/hidden)' : ''}
                </p>
                {docViewer.effectiveRequiredReadingSeconds && (
                  <div className="mt-1.5 w-64 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-teal-500 transition-all"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (docViewer.accumulatedActiveSeconds / docViewer.effectiveRequiredReadingSeconds) * 100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={closeDocumentViewer}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold cursor-pointer"
              >
                {ui("Close")}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 bg-slate-950">
              {docViewer.viewerType === 'pdf' && docViewer.pdfObjectUrl && (
                <div className="space-y-3">
                  <iframe
                    src={docViewer.pdfObjectUrl}
                    title={docViewer.title}
                    className="w-full h-[62vh] rounded-xl border border-slate-800 bg-white"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={docViewer.currentPage <= 1}
                        onClick={() => {
                          docLastActivityRef.current = Date.now();
                          const p = Math.max(1, docViewer.currentPage - 1);
                          setDocViewer((prev) => (prev ? { ...prev, currentPage: p } : prev));
                          void sendDocProgressHeartbeat(p, docViewer.reachedEnd);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-semibold cursor-pointer"
                      >
                        {ui("Prev")}
                      </button>
                      <span>{ui("Page")}</span>
                      <input
                        type="number"
                        min={1}
                        max={docViewer.totalPages}
                        value={docViewer.currentPage}
                        onChange={(e) => {
                          docLastActivityRef.current = Date.now();
                          const maxAllowed = Math.min(
                            docViewer.totalPages,
                            Math.max(...(docViewer.visitedPages.length ? docViewer.visitedPages : [1])) + 1,
                          );
                          const p = Math.max(1, Math.min(maxAllowed, Number(e.target.value) || 1));
                          setDocViewer((prev) => (prev ? { ...prev, currentPage: p } : prev));
                          void sendDocProgressHeartbeat(p, docViewer.reachedEnd);
                        }}
                        className="w-16 px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-white"
                      />
                      <span>{ui("of")} {docViewer.totalPages}</span>
                      <button
                        type="button"
                        disabled={docViewer.currentPage >= docViewer.totalPages}
                        onClick={() => {
                          docLastActivityRef.current = Date.now();
                          const p = Math.min(docViewer.totalPages, docViewer.currentPage + 1);
                          const atEnd = p >= docViewer.totalPages;
                          setDocViewer((prev) => (prev ? { ...prev, currentPage: p } : prev));
                          void sendDocProgressHeartbeat(p, docViewer.reachedEnd || atEnd);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white font-semibold cursor-pointer"
                      >
                        {ui("Next")}
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={docViewer.currentPage < docViewer.totalPages}
                      onClick={() => {
                        if (docViewer.currentPage < docViewer.totalPages) return;
                        docLastActivityRef.current = Date.now();
                        void sendDocProgressHeartbeat(docViewer.totalPages, true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-teal-300 font-semibold cursor-pointer"
                    >
                      {docViewer.reachedEnd
                        ? 'End of Document Recorded'
                        : docViewer.currentPage < docViewer.totalPages
                          ? `Navigate to Page ${docViewer.totalPages} to Finish`
                          : 'Confirm Final Page'}
                    </button>
                  </div>
                </div>
              )}

              {docViewer.viewerType === 'docx_sections' && (
                <div className="space-y-4">
                  <div className="p-5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-teal-400">
                      {docViewer.sections[docViewer.currentPage - 1]?.title}
                    </h4>
                    {(docViewer.sections[docViewer.currentPage - 1]?.paragraphs || []).map((p, idx) => (
                      <p key={idx} className="text-sm text-slate-200 leading-relaxed">
                        {p}
                      </p>
                    ))}
                  </div>

                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      disabled={docViewer.currentPage <= 1}
                      onClick={() => {
                        docLastActivityRef.current = Date.now();
                        const prevPage = Math.max(1, docViewer.currentPage - 1);
                        setDocViewer((prev) => (prev ? { ...prev, currentPage: prevPage } : prev));
                        void sendDocProgressHeartbeat(prevPage, docViewer.reachedEnd);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-white font-semibold cursor-pointer"
                    >
                      {ui("Previous Section")}
                    </button>
                    <span className="text-xs text-slate-400">
                      {ui("Section")} {docViewer.currentPage} / {docViewer.totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={docViewer.currentPage >= docViewer.totalPages}
                      onClick={() => {
                        docLastActivityRef.current = Date.now();
                        const nextPage = Math.min(docViewer.totalPages, docViewer.currentPage + 1);
                        const atEnd = docViewer.reachedEnd || nextPage >= docViewer.totalPages;
                        setDocViewer((prev) =>
                          prev ? { ...prev, currentPage: nextPage, reachedEnd: atEnd } : prev,
                        );
                        void sendDocProgressHeartbeat(nextPage, atEnd);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-xs text-white font-semibold cursor-pointer"
                    >
                      {ui("Next Section")}
                    </button>
                  </div>
                </div>
              )}

              {!docViewer.previewSupported && (
                <div className="p-6 rounded-xl bg-slate-900 border border-slate-800 text-center space-y-3">
                  <p className="text-xs text-amber-300">
                    {docViewer.unsupportedReason || 'In-platform preview is not supported for this file format.'}
                  </p>
                </div>
              )}
            </div>

            {/* Stage 3C.2 Document Completion Footer */}
            {docViewer.previewSupported && (
              <div className="px-5 py-3 border-t border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-300">
                  {docViewer.isCompleted ? (
                    <span className="text-emerald-300 font-semibold">
                      {docViewer.rereadingRequired ? (
                        <span className="text-amber-300">
                          {ui("Mandatory Rereading Cycle #")}{docViewer.rereadingCycleNumber || 1} ({docViewer.reviewPositionPolicy === 'previous_position' ? `Resumed p.${docViewer.startingPage}` : 'From Beginning'}{ui(") — Reach the end & complete full active reading time to unlock retake.")}
                        </span>
                      ) : docViewer.retakeUnlocked ? (
                        <span className="text-teal-300">
                          {ui("Rereading Cycle #")}{docViewer.rereadingCycleNumber || 1} {ui("completed — assessment retake is now unlocked!")}
                        </span>
                      ) : (
                        <>
                          {ui("Document completed")}
                          {docViewer.completedAt ? ` on ${new Date(docViewer.completedAt).toLocaleDateString()}` : ''}.
                          {docViewer.hasPublishedAssessment
                            ? docViewer.assessmentPassed
                              ? ' Knowledge assessment passed.'
                              : ' Knowledge assessment is now available.'
                            : ''}
                        </>
                      )}
                    </span>
                  ) : !docViewer.effectiveRequiredReadingSeconds ? (
                    <span className="text-amber-300">
                      {ui("Reading duration not configured yet by an administrator.")}
                    </span>
                  ) : !docViewer.reachedEnd ? (
                    <span>{ui("Reach the end of the document and complete the required reading duration to unlock completion.")}</span>
                  ) : !docViewer.isEligibleForCompletion ? (
                    <span>
                      {ui("Document end reached. Keep reading actively until")}{' '}
                      <strong className="text-white">
                        {Math.floor(docViewer.effectiveRequiredReadingSeconds / 60)}m{' '}
                        {docViewer.effectiveRequiredReadingSeconds % 60}s
                      </strong>{' '}
                      {ui("is reached.")}
                    </span>
                  ) : (
                    <span className="text-teal-300 font-semibold">
                      {ui("Reading requirements met. Confirm reading to continue.")}
                    </span>
                  )}
                  {docViewer.readingError && <p role="alert" className="text-rose-400">{docViewer.readingError}</p>}
                  {docViewer.completionError && (
                    <p className="text-rose-400 text-[11px] mt-1">{docViewer.completionError}</p>
                  )}
                </div>

                {!docViewer.isCompleted ? (
                  <button
                    type="button"
                    disabled={!docViewer.isEligibleForCompletion || docViewer.completing}
                    onClick={handleCompleteDocument}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-xs text-white font-bold cursor-pointer transition-colors"
                  >
                    {docViewer.completing ? 'Completing...' : 'Confirm reading'}
                  </button>
                ) : docViewer.hasPublishedAssessment ? (
                  <button
                    type="button"
                    disabled={Boolean(docViewer.rereadingRequired && !docViewer.retakeUnlocked)}
                    onClick={openDocumentAssessment}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-xs text-white font-bold cursor-pointer transition-colors"
                  >
                    {docViewer.assessmentPassed
                      ? 'View Assessment Result'
                      : docViewer.rereadingRequired && !docViewer.retakeUnlocked
                        ? 'Retake Locked (Rereading Required)'
                        : docViewer.retakeUnlocked
                          ? 'Retake 3-Question Assessment'
                          : 'Take 3-Question Assessment'}
                  </button>
                ) : null}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stage 3C.3 Learner Document Knowledge Assessment Modal */}
      {docAssessmentModal && (
        <div className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl flex flex-col overflow-hidden text-left">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">{docAssessmentModal.title}</h3>
                <p className="text-[11px] text-slate-400">
                  {ui("3 Questions · Pass mark: 2 / 3 correct · Document v")}{docAssessmentModal.contentVersion}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDocAssessmentModal(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold cursor-pointer"
              >
                {ui("Close")}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {docAssessmentModal.error && (
                <div className="px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-700/60 text-rose-200 text-xs">
                  {docAssessmentModal.error}
                </div>
              )}

              {docAssessmentModal.result ? (
                <div className="space-y-4">
                  <div
                    className={`p-4 rounded-xl border ${
                      docAssessmentModal.result.passed
                        ? 'bg-emerald-950/40 border-emerald-500/40'
                        : 'bg-rose-950/40 border-rose-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-sm font-bold ${
                          docAssessmentModal.result.passed ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {docAssessmentModal.result.passed ? 'Assessment Passed' : 'Assessment Failed'}
                      </span>
                      <span className="text-xs font-mono font-bold text-white">
                        {docAssessmentModal.result.correctCount} / {docAssessmentModal.result.totalQuestions} (
                        {Math.round(docAssessmentModal.result.scorePercentage)}%)
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-1">
                      {ui("Submitted")} {new Date(docAssessmentModal.result.submittedAt).toLocaleString()}
                    </p>
                  </div>

                  {docAssessmentModal.result.triggeredRereadingCycle && (
                    <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/40 text-xs text-amber-200 space-y-2">
                      <p className="font-semibold">
                        {ui("Mandatory Rereading Required (Cycle #")}{docAssessmentModal.result.triggeredRereadingCycle.cycleNumber})
                      </p>
                      <p className="text-[11px] text-amber-100/90">
                        {ui("Starting Position:")}{' '}
                        <strong>
                          {docAssessmentModal.result.triggeredRereadingCycle.reviewPositionPolicy === 'previous_position'
                            ? `Previous Reading Position (Page/Section ${docAssessmentModal.result.triggeredRereadingCycle.startingPage})`
                            : 'Beginning of Document (Page/Section 1)'}
                        </strong>{' '}
                        {ui("· Required Active Duration:")}{' '}
                        <strong>{docAssessmentModal.result.triggeredRereadingCycle.requiredReadingSeconds}s</strong>
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const matId = docAssessmentModal.materialId;
                          setDocAssessmentModal(null);
                          closeDocumentViewer();
                          void openDocumentViewer(matId);
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs cursor-pointer"
                      >
                        {ui("Start Mandatory Rereading")}
                      </button>
                    </div>
                  )}

                  {docAssessmentModal.questions.map((q, idx) => {
                    const fb = docAssessmentModal.result?.feedback.find((f) => f.questionId === q.id);
                    const selOpt = q.options.find((o) => o.id === fb?.selectedOptionId);
                    return (
                      <div key={q.id} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5 text-xs">
                        <p className="font-semibold text-white">
                          {idx + 1}. {q.questionText}
                        </p>
                        <p className={fb?.isCorrect ? 'text-emerald-300' : 'text-rose-300'}>
                          {ui("Your answer:")} {selOpt?.text || fb?.selectedOptionId} ({fb?.isCorrect ? ui('Correct') : ui('Incorrect')})
                        </p>
                        {fb?.explanation && (
                          <p className="text-[11px] text-slate-400">{fb.explanation}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-4">
                  {docAssessmentModal.description && (
                    <p className="text-xs text-slate-300">{docAssessmentModal.description}</p>
                  )}
                  {docAssessmentModal.questions.map((q, idx) => (
                    <div key={q.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5">
                      <p className="text-xs font-bold text-white">
                        {idx + 1}. {q.questionText}
                      </p>
                      <div className="space-y-1.5">
                        {q.options.map((opt) => (
                          <label
                            key={opt.id}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs text-slate-200 cursor-pointer"
                          >
                            <input
                              type="radio"
                              name={`doc_q_${q.id}`}
                              checked={docAssessmentModal.answers[q.id] === opt.id}
                              onChange={() =>
                                setDocAssessmentModal((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        error: null,
                                        answers: { ...prev.answers, [q.id]: opt.id },
                                      }
                                    : prev,
                                )
                              }
                            />
                            <span>{opt.text}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {!docAssessmentModal.result && (
              <div className="px-5 py-3 border-t border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDocAssessmentModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold cursor-pointer"
                >
                  {ui("Cancel")}
                </button>
                <button
                  type="button"
                  disabled={docAssessmentModal.submitting}
                  onClick={handleSubmitDocAssessment}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs text-white font-bold cursor-pointer"
                >
                  {docAssessmentModal.submitting ? ui('Submitting...') : 'Submit Assessment'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
