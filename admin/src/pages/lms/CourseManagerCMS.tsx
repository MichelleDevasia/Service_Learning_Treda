import SeekSetting from './SeekSetting';
import { CourseAccessSettings, type AccessPolicy } from '../../components/lms/CourseAccessSettings';
import { CertificateSettings } from './CertificateLibrary';
import { CourseFinalsAdmin } from '../../components/lms/CourseFinalsAdmin';
import { CourseDiscussionForum } from '../../../../src/components/common/CourseDiscussionForum';
import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  PlusCircle,
  Video,
  Trash2,
  Clock,
  Layers,
  ToggleLeft,
  ToggleRight,
  AlertTriangle,
  Archive,
  CheckCircle2,
  FileText,
  UserPlus,
  Users,
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Pencil,
  ExternalLink,
  AlignLeft,
  Upload,
} from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';
import { adminDataService } from '../../services/adminDataService';
import type { Course } from '../../types/admin';

interface BackendCategory {
  id: string;
  name: string;
  slug: string;
}

interface BackendCourseListItem extends AccessPolicy {
  id: string;
  categoryId: string;
  categoryName: string;
  title: string;
  slug: string;
  language: string;
  estimatedHours: number;
  defaultDocReadingSeconds?: number | null;
  difficultyLevel: 'Beginner' | 'Intermediate' | 'Advanced';
  price: number;
  isFree: boolean;
  status: 'published' | 'draft' | 'archived';
  enrolledCount: number;
  modulesCount: number;
  instructors: Array<{ displayName: string; designation?: string | null; bio?: string | null }>;
}

interface BackendInstructor {
  id: string;
  displayName: string;
  designation?: string | null;
  organization?: string | null;
  bio?: string | null;
  isPrimary: boolean;
}

interface BackendLessonMaterial {
  id: string;
  lessonId: string;
  materialType: 'video' | 'document' | 'link';
  title: string;
  description?: string | null;
  fileUrl?: string | null;
  fileType?: string | null;
  fileSize?: string | null;
  requiredReadingSeconds?: number | null;
  effectiveRequiredReadingSeconds?: number | null;
  readingDurationSource?: 'document_override' | 'course_default' | 'unconfigured';
  contentVersion?: number;
  languageCode: string;
  isPublished: boolean;
}

type LessonType = 'video' | 'document' | 'text' | 'external_resource';

interface BackendLesson {
  id: string;
  moduleId: string;
  title: string;
  description?: string | null;
  lessonType: LessonType;
  sequenceOrder: number;
  durationSeconds?: number | null;
  allowForwardSeek?: boolean;
  contentText?: string | null;
  resourceUrl?: string | null;
  videoProvider?: 'local' | 'bunny' | 'youtube' | 'html5' | null;
  bunnyVideoId?: string | null;
  videoMimeType?: string | null;
  videoFileSizeBytes?: number | null;
  videoUploadStatus?: string;
  videoProcessingStatus?: string;
  videoActive?: boolean;
  videoResolution?: string | null;
  isTranscoded: boolean;
  isPublished: boolean;
  materials: BackendLessonMaterial[];
}

interface ManagedLesson {
  id: string;
  moduleId: string;
  title: string;
  description: string;
  lessonType: LessonType;
  sequenceOrder: number;
  durationMinutes: number;
  durationSeconds?: number | null;
  allowForwardSeek?: boolean;
  contentText: string;
  resourceUrl: string;
  videoProvider: 'local' | 'bunny' | 'youtube' | 'html5';
  bunnyVideoId: string;
  videoUploadStatus?: string;
  videoProcessingStatus?: string;
  videoActive?: boolean;
  videoFileSizeBytes?: number | null;
  resolution: string;
  isTranscoded: boolean;
  isPublished: boolean;
  materials: BackendLessonMaterial[];
}

interface ManagedModule {
  id: string;
  courseId: string;
  title: string;
  description: string;
  order: number;
  estimatedMinutes?: number | null;
  isPublished: boolean;
  lessons: ManagedLesson[];
}

interface BackendCourseDetail extends BackendCourseListItem {
  instructors: BackendInstructor[];
  modules: Array<{
    id: string;
    courseId: string;
    title: string;
    description?: string | null;
    sequenceOrder: number;
    estimatedMinutes?: number | null;
    isPublished: boolean;
    lessons: BackendLesson[];
  }>;
}

const requestDiscussions = adminAuthService.request.bind(adminAuthService);

export const CourseManagerCMS: React.FC = () => {
  const useBackend = adminAuthService.isBackendConfigured();

  const [categories, setCategories] = useState<BackendCategory[]>([]);
  const [courses, setCourses] = useState<Course[]>(() =>
    useBackend ? [] : adminDataService.getCourses()
  );
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(() =>
    useBackend ? null : adminDataService.getCourses()[0] || null
  );
  const [modules, setModules] = useState<ManagedModule[]>(() =>
    useBackend
      ? []
      : adminDataService.getCourses()[0]
        ? adminDataService.getCourseModules(adminDataService.getCourses()[0].id).map((m) => ({
            id: m.id,
            courseId: m.courseId,
            title: m.title,
            description: '',
            order: m.order,
            isPublished: true,
            lessons: m.lessons.map((l, idx) => ({
              id: l.id,
              moduleId: m.id,
              title: l.title,
              description: '',
              lessonType: 'video',
              sequenceOrder: idx + 1,
              durationMinutes: l.durationMinutes,
              contentText: '',
              resourceUrl: '',
              videoProvider: 'bunny',
              bunnyVideoId: l.bunnyVideoId,
              resolution: l.resolution,
              isTranscoded: l.isTranscoded,
              isPublished: true,
              materials: [],
            })),
          }))
        : []
  );
  const [expandedModuleIds, setExpandedModuleIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState<boolean>(useBackend);
  const [apiError, setApiError] = useState<string | null>(null);
  const [apiSuccess, setApiSuccess] = useState<string | null>(null);
  const [courseInstructors, setCourseInstructors] = useState<BackendInstructor[]>([]);
  const [lessonMaterials, setLessonMaterials] = useState<Record<string, BackendLessonMaterial[]>>({});

  // New Course Modal
  const [showAddCourse, setShowAddCourse] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Clinical Psychology');
  const [language, setLanguage] = useState('English');
  const [hours, setHours] = useState(20);
  const [defaultDocReadingMinutes, setDefaultDocReadingMinutes] = useState('');
  const [courseDefaultReadingMinutes, setCourseDefaultReadingMinutes] = useState('');
  const [accessPolicy, setAccessPolicy] = useState<(AccessPolicy & { id: string }) | null>(null);
  const [level, setLevel] = useState<Course['level']>('Intermediate');
  const [isFree, setIsFree] = useState(false);
  const [price, setPrice] = useState(2999);
  const [instructorName, setInstructorName] = useState('Dr. Joseph Kurian');
  const [instructorTitle, setInstructorTitle] = useState('Senior Consultant Psychologist');

  // Module Add / Edit Modal
  const [showModuleModal, setShowModuleModal] = useState(false);
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [moduleTitle, setModuleTitle] = useState('');
  const [moduleDescription, setModuleDescription] = useState('');
  const [moduleEstimatedMinutes, setModuleEstimatedMinutes] = useState<string>('');
  const [modulePublished, setModulePublished] = useState(true);

  // Lesson Add / Edit Modal (supports Video, Document, Text, External Resource)
  const [showLessonModal, setShowLessonModal] = useState(false);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [targetModuleId, setTargetModuleId] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonDescription, setLessonDescription] = useState('');
  const [lessonType, setLessonType] = useState<LessonType>('video');
  const [lessonSequenceOrder, setLessonSequenceOrder] = useState<string>('');
  const [lessonPublished, setLessonPublished] = useState(true);
  const [lessonDuration, setLessonDuration] = useState(25);
  const [lessonContentText, setLessonContentText] = useState('');
  const [lessonResourceUrl, setLessonResourceUrl] = useState('');
  const [allowSeek, setAllowSeek] = useState(false);
  const [uploadSeek, setUploadSeek] = useState<Record<string, boolean>>({});
  const [lessonVideoProvider, setLessonVideoProvider] = useState<'local' | 'bunny' | 'youtube' | 'html5'>('local');
  const [bunnyId, setBunnyId] = useState('');
  const [lessonVideoResolution, setLessonVideoResolution] = useState('1080p Full HD');
  const [lessonIsTranscoded, setLessonIsTranscoded] = useState(true);

  // Assign Instructor Modal
  const [showAssignInstructor, setShowAssignInstructor] = useState(false);
  const [instDisplayName, setInstDisplayName] = useState('');
  const [instDesignation, setInstDesignation] = useState('');
  const [instOrg, setInstOrg] = useState('TREDA Research Association');
  const [instPrimary, setInstPrimary] = useState(false);

  // Add / Edit Lesson Material Modal
  const [showMaterialModal, setShowMaterialModal] = useState(false);
  const [editingMaterialId, setEditingMaterialId] = useState<string | null>(null);
  const [matTargetLessonId, setMatTargetLessonId] = useState('');
  const [matTargetLessonTitle, setMatTargetLessonTitle] = useState('');
  const [matUploadMode, setMatUploadMode] = useState<'file' | 'url'>('file');
  const [matSelectedFile, setMatSelectedFile] = useState<File | null>(null);
  const [matUploading, setMatUploading] = useState(false);
  const [matUploadProgress, setMatUploadProgress] = useState(0);
  const [matModalError, setMatModalError] = useState<string | null>(null);
  const [matType, setMatType] = useState<'document' | 'video' | 'link'>('document');
  const [matTitle, setMatTitle] = useState('');
  const [matDesc, setMatDesc] = useState('');
  const [matUrl, setMatUrl] = useState('');
  const [matFileType, setMatFileType] = useState('PDF');
  const [matPublished, setMatPublished] = useState(true);
  const [matRequiredReadingMinutes, setMatRequiredReadingMinutes] = useState('');

  // Stage 3C.3 Document Knowledge Assessment Editor & Results Modal
  const [showDocAssessModal, setShowDocAssessModal] = useState(false);
  const [docAssessMaterial, setDocAssessMaterial] = useState<BackendLessonMaterial | null>(null);
  const [docAssessTab, setDocAssessTab] = useState<'edit' | 'preview' | 'results'>('edit');
  const [docAssessLoading, setDocAssessLoading] = useState(false);
  const [docAssessSaving, setDocAssessSaving] = useState(false);
  const [docAssessError, setDocAssessError] = useState<string | null>(null);
  const [docAssessSuccess, setDocAssessSuccess] = useState<string | null>(null);
  const [docAssessTitle, setDocAssessTitle] = useState('');
  const [docAssessDesc, setDocAssessDesc] = useState('');
  const [docAssessPublished, setDocAssessPublished] = useState(false);
  const [docAssessReviewPolicy, setDocAssessReviewPolicy] = useState<'beginning' | 'previous_position'>('beginning');
  const [docAssessVersion, setDocAssessVersion] = useState(1);
  const [docAssessQuestions, setDocAssessQuestions] = useState<
    Array<{
      id?: string;
      questionText: string;
      options: Array<{ id: string; text: string }>;
      correctOptionId: string;
      explanation: string;
      displayOrder: number;
    }>
  >([]);
  const [docAssessAttempts, setDocAssessAttempts] = useState<
    Array<{
      id: string;
      assessmentTitle: string;
      contentVersion: number;
      userId: string;
      learnerName: string;
      learnerEmail: string;
      learnerRole: string;
      attemptNumber: number;
      unlockedByCycleNumber?: number | null;
      correctCount: number;
      totalQuestions: number;
      scorePercentage: number;
      passed: boolean;
      submittedAt: string;
      answers: Array<{
        questionId: string;
        questionText: string;
        selectedOptionId: string;
        selectedOptionText?: string | null;
        correctOptionText?: string | null;
        isCorrect: boolean;
      }>;
    }>
  >([]);
  const [selectedLearnerHistory, setSelectedLearnerHistory] = useState<{
    userId: string;
    learnerName: string;
    learnerEmail: string;
    learnerRole: string;
    materialTitle: string;
    currentContentVersion: number;
    currentStatus: string;
    timeline: Array<{
      itemType: 'document_completion' | 'assessment_attempt' | 'rereading_cycle';
      timestamp: string;
      contentVersion: number;
      completion?: {
        id: string;
        contentVersion: number;
        requiredReadingSeconds: number;
        accumulatedActiveSeconds: number;
        completedAt: string;
      } | null;
      attempt?: {
        id: string;
        contentVersion: number;
        attemptNumber: number;
        unlockedByCycleNumber?: number | null;
        correctCount: number;
        totalQuestions: number;
        scorePercentage: number;
        passed: boolean;
        submittedAt: string;
      } | null;
      cycle?: {
        id: string;
        cycleNumber: number;
        failedAttemptNumber: number;
        contentVersion: number;
        reviewPositionPolicy: 'beginning' | 'previous_position';
        startingPage: number;
        currentPage: number;
        totalPages: number;
        maxPageVisited: number;
        reachedEnd: boolean;
        requiredReadingSeconds: number;
        accumulatedActiveSeconds: number;
        elapsedWallSeconds: number;
        sessionsCount: number;
        status: string;
        startedAt?: string | null;
        completedAt?: string | null;
        sessions: Array<{
          id: string;
          startedAt: string;
          endedAt?: string | null;
          eligibleSeconds: number;
          elapsedWallSeconds: number;
          status: string;
        }>;
      } | null;
    }>;
  } | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [courseAnalytics, setCourseAnalytics] = useState<{
    totalEnrolments: number;
    activeLearners: number;
    completedLearners: number;
    cancelledEnrolments: number;
    suspendedEnrolments: number;
    overallCompletionRatePercentage: number;
    averageProgressPercentage: number;
    averageCompletionSeconds: number | null;
    totalVideoWatchedSeconds: number;
    totalDocActiveReadingSeconds: number;
    learners: Array<{
      userId: string;
      fullName: string;
      email: string;
      role: string;
      enrolmentStatus: string;
      enrolledAt: string;
      completedAt: string | null;
      progressPercentage: number;
      completedActivities: number;
      totalActivities: number;
      outstandingActivities: string[];
      modules: Array<{
        moduleId: string;
        title: string;
        progressPercentage: number;
        isCompleted: boolean;
      }>;
    }>;
  } | null>(null);
  const [showLearnerProgressList, setShowLearnerProgressList] = useState(false);

  const mapBackendCourse = (c: BackendCourseListItem): Course => ({
    id: c.id,
    title: c.title,
    slug: c.slug,
    category: c.categoryName || 'General',
    language: c.language,
    hours: c.estimatedHours,
    level: c.difficultyLevel,
    price: c.price,
    isFree: c.isFree,
    status: c.status === 'published' ? 'published' : 'draft',
    enrolledCount: c.enrolledCount,
    rating: 4.8,
    instructor: {
      name: c.instructors[0]?.displayName || 'TREDA Faculty',
      title: c.instructors[0]?.designation || 'Faculty Instructor',
      bio: c.instructors[0]?.bio || '',
    },
    modulesCount: c.modulesCount,
  });

  const loadBackendCourseDetail = useCallback(async (courseId: string) => {
    try {
      const [detail, analytics] = await Promise.all([
        adminAuthService.request<BackendCourseDetail>(
          `/api/v1/admin/courses/${courseId}`
        ),
        adminAuthService
          .request<NonNullable<typeof courseAnalytics>>(
            `/api/v1/admin/courses/${courseId}/analytics`
          )
          .catch(() => null),
      ]);
      setCourseAnalytics(analytics);
      setAccessPolicy({ id: courseId, accessEndsAt: detail.accessEndsAt, accessDays: detail.accessDays });
      setCourseDefaultReadingMinutes(
        detail.defaultDocReadingSeconds ? String(Math.round(detail.defaultDocReadingSeconds / 60)) : ''
      );
      setCourseInstructors(detail.instructors || []);
      const matMap: Record<string, BackendLessonMaterial[]> = {};
      detail.modules.forEach((m) => {
        m.lessons.forEach((l) => {
          matMap[l.id] = l.materials || [];
        });
      });
      setLessonMaterials(matMap);
      const mappedModules: ManagedModule[] = detail.modules.map((m) => ({
        id: m.id,
        courseId: m.courseId,
        title: m.title,
        description: m.description || '',
        order: m.sequenceOrder,
        estimatedMinutes: m.estimatedMinutes ?? null,
        isPublished: m.isPublished,
        lessons: m.lessons.map((l) => ({
          id: l.id,
          moduleId: l.moduleId || m.id,
          title: l.title,
          description: l.description || '',
          lessonType: l.lessonType || 'video',
          sequenceOrder: l.sequenceOrder,
          durationSeconds: l.durationSeconds,
          allowForwardSeek: l.allowForwardSeek,
          durationMinutes: l.durationSeconds ? Math.max(1, Math.round(l.durationSeconds / 60)) : 0,
          contentText: l.contentText || '',
          resourceUrl: l.resourceUrl || '',
          videoProvider: l.videoProvider || 'local',
          bunnyVideoId: l.bunnyVideoId || '',
          videoUploadStatus: l.videoUploadStatus || 'none',
          videoProcessingStatus: l.videoProcessingStatus || 'unconfigured',
          videoActive: l.videoActive ?? true,
          videoFileSizeBytes: l.videoFileSizeBytes ?? null,
          resolution: l.videoResolution || '1080p Full HD',
          isTranscoded: l.isTranscoded,
          isPublished: l.isPublished,
          materials: l.materials || [],
        })),
      }));
      setModules(mappedModules);
      setExpandedModuleIds((prev) => {
        const next = { ...prev };
        const hasAnyOpen = mappedModules.some((m) => next[m.id]);
        if (!hasAnyOpen && mappedModules.length > 0) {
          next[mappedModules[0].id] = true;
        }
        return next;
      });
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to load course modules.');
      setModules([]);
      setCourseInstructors([]);
      setLessonMaterials({});
    }
  }, []);

  const loadBackendCourses = useCallback(async () => {
    try {
      setLoading(true);
      setApiError(null);
      const [cats, coursePage] = await Promise.all([
        adminAuthService.request<BackendCategory[]>('/api/v1/admin/courses/categories'),
        adminAuthService.request<{ items: BackendCourseListItem[] }>(
          '/api/v1/admin/courses?page=1&page_size=50'
        ),
      ]);
      setCategories(cats);
      const mapped = coursePage.items.map(mapBackendCourse);
      setCourses(mapped);
      if (mapped.length > 0) {
        const nextSelected = mapped.find((c) => c.id === selectedCourse?.id) || mapped[0];
        setSelectedCourse(nextSelected);
        await loadBackendCourseDetail(nextSelected.id);
      } else {
        setSelectedCourse(null);
        setModules([]);
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to load courses from backend.');
      setCourses([]);
      setSelectedCourse(null);
      setModules([]);
    } finally {
      setLoading(false);
    }
  }, [loadBackendCourseDetail, selectedCourse?.id]);

  useEffect(() => {
    if (useBackend) {
      loadBackendCourses();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useBackend]);

  const mapMockModules = (courseId: string): ManagedModule[] =>
    adminDataService.getCourseModules(courseId).map((m) => ({
      id: m.id,
      courseId: m.courseId,
      title: m.title,
      description: '',
      order: m.order,
      isPublished: true,
      lessons: m.lessons.map((l, idx) => ({
        id: l.id,
        moduleId: m.id,
        title: l.title,
        description: '',
        lessonType: 'video',
        sequenceOrder: idx + 1,
        durationMinutes: l.durationMinutes,
        contentText: '',
        resourceUrl: '',
        videoProvider: 'bunny',
        bunnyVideoId: l.bunnyVideoId,
        resolution: l.resolution,
        isTranscoded: l.isTranscoded,
        isPublished: true,
        materials: [],
      })),
    }));

  const handleSelectCourse = async (course: Course) => {
    setSelectedCourse(course);
    setExpandedModuleIds({});
    if (useBackend) {
      setApiError(null);
      await loadBackendCourseDetail(course.id);
      return;
    }
    setModules(mapMockModules(course.id));
  };

  const handleToggleStatus = async (id: string) => {
    if (useBackend) {
      setApiError(null);
      const current = courses.find((c) => c.id === id);
      const action = current?.status === 'published' ? 'unpublish' : 'publish';
      try {
        await adminAuthService.request(`/api/v1/admin/courses/${id}/${action}`, {
          method: 'POST',
        });
        await loadBackendCourses();
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to update course status.');
      }
      return;
    }

    adminDataService.toggleCourseStatus(id);
    const updated = adminDataService.getCourses();
    setCourses(updated);
    if (selectedCourse?.id === id) {
      const match = updated.find((c) => c.id === id);
      if (match) setSelectedCourse(match);
    }
  };

  const handleArchiveCourse = async (id: string) => {
    if (!useBackend) return;
    setApiError(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/${id}/archive`, { method: 'POST' });
      await loadBackendCourses();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to archive course.');
    }
  };

  const handleDeleteCourse = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this course?')) return;
    if (useBackend) {
      setApiError(null);
      try {
        await adminAuthService.request(`/api/v1/admin/courses/${id}`, { method: 'DELETE' });
        await loadBackendCourses();
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to delete course.');
      }
      return;
    }

    adminDataService.deleteCourse(id);
    const updated = adminDataService.getCourses();
    setCourses(updated);
    setSelectedCourse(updated[0] || null);
    if (updated[0]) {
      setModules(mapMockModules(updated[0].id));
    } else {
      setModules([]);
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title) return;

    if (useBackend) {
      setApiError(null);
      try {
        let cat = categories.find((c) => c.name.toLowerCase() === category.trim().toLowerCase());
        if (!cat) {
          cat = await adminAuthService.request<BackendCategory>('/api/v1/admin/courses/categories', {
            method: 'POST',
            body: JSON.stringify({ name: category.trim() }),
          });
        }
        const created = await adminAuthService.request<BackendCourseListItem>('/api/v1/admin/courses', {
          method: 'POST',
          body: JSON.stringify({
            categoryId: cat.id,
            title: title.trim(),
            language: language.trim(),
            estimatedHours: hours,
            defaultDocReadingSeconds:
              defaultDocReadingMinutes.trim() && Number(defaultDocReadingMinutes) > 0
                ? Math.round(Number(defaultDocReadingMinutes) * 60)
                : undefined,
            difficultyLevel: level,
            isFree,
            price: isFree ? 0 : price,
            allowStudents: true,
            allowCommunityUsers: true,
            primaryInstructor: {
              displayName: instructorName.trim(),
              designation: instructorTitle.trim(),
              bio: 'Certified clinical faculty at TREDA Research Association.',
            },
          }),
        });
        setShowAddCourse(false);
        setTitle('');
        await loadBackendCourses();
        setSelectedCourse(mapBackendCourse(created));
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to create course.');
      }
      return;
    }

    const created = adminDataService.addCourse({
      title,
      slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      category,
      language,
      hours,
      level,
      isFree,
      price: isFree ? 0 : price,
      status: 'published',
      instructor: {
        name: instructorName,
        title: instructorTitle,
        bio: 'Certified clinical faculty at TREDA Research Association.',
      },
    });

    const updated = adminDataService.getCourses();
    setCourses(updated);
    setSelectedCourse(created);
    setModules([]);
    setShowAddCourse(false);
    setTitle('');
  };

  const toggleModuleExpand = (moduleId: string) => {
    setExpandedModuleIds((prev) => ({ ...prev, [moduleId]: !prev[moduleId] }));
  };

  const openAddModuleModal = () => {
    setEditingModuleId(null);
    setModuleTitle('');
    setModuleDescription('');
    setModuleEstimatedMinutes('');
    setModulePublished(true);
    setShowModuleModal(true);
  };

  const openEditModuleModal = (mod: ManagedModule) => {
    setEditingModuleId(mod.id);
    setModuleTitle(mod.title);
    setModuleDescription(mod.description || '');
    setModuleEstimatedMinutes(mod.estimatedMinutes != null ? String(mod.estimatedMinutes) : '');
    setModulePublished(mod.isPublished);
    setShowModuleModal(true);
  };

  const handleSaveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useBackend || !selectedCourse || moduleTitle.trim().length < 2) return;
    setApiError(null);
    setApiSuccess(null);
    const estMins = moduleEstimatedMinutes.trim() ? parseInt(moduleEstimatedMinutes, 10) : undefined;
    try {
      if (editingModuleId) {
        await adminAuthService.request(`/api/v1/admin/courses/modules/${editingModuleId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: moduleTitle.trim(),
            description: moduleDescription.trim() || undefined,
            estimatedMinutes: Number.isFinite(estMins) ? estMins : undefined,
            isPublished: modulePublished,
          }),
        });
        setApiSuccess(`Module "${moduleTitle.trim()}" updated.`);
      } else {
        const created = await adminAuthService.request<{ id: string }>(
          `/api/v1/admin/courses/${selectedCourse.id}/modules`,
          {
            method: 'POST',
            body: JSON.stringify({
              title: moduleTitle.trim(),
              description: moduleDescription.trim() || undefined,
              estimatedMinutes: Number.isFinite(estMins) ? estMins : undefined,
              isPublished: modulePublished,
            }),
          }
        );
        setExpandedModuleIds((prev) => ({ ...prev, [created.id]: true }));
        setApiSuccess(`Module "${moduleTitle.trim()}" created.`);
      }
      setShowModuleModal(false);
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to save module.');
    }
  };

  const handleToggleModulePublish = async (mod: ManagedModule) => {
    if (!useBackend || !selectedCourse) return;
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/modules/${mod.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: !mod.isPublished }),
      });
      setApiSuccess(`Module "${mod.title}" ${!mod.isPublished ? 'published' : 'set to draft'}.`);
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to update module publication.');
    }
  };

  const handleDeleteModule = async (mod: ManagedModule) => {
    if (!useBackend || !selectedCourse) return;
    if (!window.confirm(`Delete module "${mod.title}" and all its lessons?`)) return;
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/modules/${mod.id}`, {
        method: 'DELETE',
      });
      setApiSuccess(`Module "${mod.title}" deleted.`);
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to delete module.');
    }
  };

  const handleReorderModule = async (moduleIndex: number, direction: -1 | 1) => {
    if (!useBackend || !selectedCourse) return;
    const targetIndex = moduleIndex + direction;
    if (targetIndex < 0 || targetIndex >= modules.length) return;
    const reordered = [...modules];
    const [moved] = reordered.splice(moduleIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/${selectedCourse.id}/modules/reorder`, {
        method: 'PUT',
        body: JSON.stringify({ orderedIds: reordered.map((m) => m.id) }),
      });
      setApiSuccess('Module order updated.');
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to reorder modules.');
    }
  };

  const openAddLessonModal = (modId: string, presetType: LessonType = 'video') => {
    setEditingLessonId(null);
    setTargetModuleId(modId);
    setLessonTitle('');
    setLessonDescription('');
    setLessonType(presetType);
    const mod = modules.find((m) => m.id === modId);
    setLessonSequenceOrder(mod ? String(mod.lessons.length + 1) : '1');
    setLessonPublished(true);
    setLessonDuration(useBackend ? 1500 : 25);
    setLessonContentText('');
    setLessonResourceUrl('');
    setAllowSeek(false);
    setLessonVideoProvider('local');
    setBunnyId('');
    setLessonVideoResolution('1080p Full HD');
    setLessonIsTranscoded(true);
    setShowLessonModal(true);
  };

  const openEditLessonModal = (les: ManagedLesson) => {
    setEditingLessonId(les.id);
    setTargetModuleId(les.moduleId);
    setLessonTitle(les.title);
    setLessonDescription(les.description || '');
    setLessonType(les.lessonType);
    setLessonSequenceOrder(String(les.sequenceOrder));
    setLessonPublished(les.isPublished);
    setLessonDuration(useBackend ? (les.durationSeconds ?? 0) : les.durationMinutes || 15);
    setLessonContentText(les.contentText || '');
    setLessonResourceUrl(les.resourceUrl || '');
    setAllowSeek(les.allowForwardSeek ?? false);
    setLessonVideoProvider(les.videoProvider || 'local');
    setBunnyId(les.bunnyVideoId || '');
    setLessonVideoResolution(les.resolution || '1080p Full HD');
    setLessonIsTranscoded(les.isTranscoded);
    setShowLessonModal(true);
  };

  const handleUploadLessonVideo = async (lessonId: string, file: File, seek: boolean) => {
    if (!useBackend || !selectedCourse) return;
    setApiError(null);
    setApiSuccess(null);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('provider', 'local');
    formData.append('allowForwardSeek', String(seek));
    try {
      // Only the authorized uploader configures the target. A learner cannot set it.
      const probe = document.createElement('video');
      const url = URL.createObjectURL(file);
      try {
        const seconds = await new Promise<number>((resolve, reject) => {
          const fail = () => reject(new Error('Cannot read the video duration. Check the file and browser format support.'));
          const timeout = window.setTimeout(fail, 15000);
          probe.onloadedmetadata = () => {
            clearTimeout(timeout);
            if (!Number.isFinite(probe.duration) || probe.duration <= 0) return fail();
            resolve(Math.max(1, Math.round(probe.duration)));
          };
          probe.onerror = () => { clearTimeout(timeout); fail(); };
          probe.preload = 'metadata';
          probe.src = url;
        });
        formData.append('durationSeconds', String(seconds));
      } finally {
        URL.revokeObjectURL(url);
      }
      await adminAuthService.uploadFormData(
        `/api/v1/admin/courses/lessons/${lessonId}/video/upload`,
        formData,
      );
      setUploadSeek(prev => {
        const next = { ...prev };
        delete next[lessonId];
        return next;
      });
      setApiSuccess(`Local video "${file.name}" uploaded for lesson.`);
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to upload lesson video.');
    }
  };

  const handleDeleteLessonVideo = async (lessonId: string) => {
    if (!useBackend || !selectedCourse) return;
    if (!window.confirm('Remove/deactivate the uploaded video for this lesson?')) return;
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/lessons/${lessonId}/video`, {
        method: 'DELETE',
      });
      setApiSuccess('Lesson video removed.');
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to remove lesson video.');
    }
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetModuleId || lessonTitle.trim().length < 2) return;

    if (useBackend) {
      setApiError(null);
      setApiSuccess(null);

      if (lessonType === 'video' && lessonVideoProvider === 'bunny' && !bunnyId.trim() && !lessonResourceUrl.trim()) {
        setApiError('Enter a Bunny Stream Video ID or switch Video Provider to Local Video Storage.');
        return;
      }
      if (lessonType === 'text' && !lessonContentText.trim()) {
        setApiError('Enter lesson content for a text lesson.');
        return;
      }
      if (lessonType === 'external_resource' && !lessonResourceUrl.trim()) {
        setApiError('Enter an external resource URL.');
        return;
      }

      const seq = lessonSequenceOrder.trim() ? parseInt(lessonSequenceOrder, 10) : undefined;
      const payload: Record<string, unknown> = {
        title: lessonTitle.trim(),
        description: lessonDescription.trim() || undefined,
        lessonType,
        durationSeconds: lessonDuration > 0 ? lessonDuration : undefined,
        isPublished: lessonPublished,
      };
      if (!editingLessonId && seq && Number.isFinite(seq) && seq >= 1) {
        payload.sequenceOrder = seq;
      }
      if (lessonType === 'video') {
        if (lessonVideoProvider === 'local') payload.allowForwardSeek = allowSeek;
        payload.videoProvider = lessonVideoProvider;
        payload.bunnyVideoId = bunnyId.trim() || undefined;
        payload.resourceUrl = lessonResourceUrl.trim() || undefined;
        payload.videoResolution = lessonVideoResolution.trim() || '1080p Full HD';
        payload.isTranscoded = lessonIsTranscoded;
      } else if (lessonType === 'text') {
        payload.contentText = lessonContentText.trim();
      } else if (lessonType === 'external_resource' || lessonType === 'document') {
        payload.resourceUrl = lessonResourceUrl.trim() || undefined;
      }

      try {
        if (editingLessonId) {
          await adminAuthService.request(`/api/v1/admin/courses/lessons/${editingLessonId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          });
          setUploadSeek({});
          setApiSuccess(`Lesson "${lessonTitle.trim()}" updated.`);
        } else {
          await adminAuthService.request(`/api/v1/admin/courses/modules/${targetModuleId}/lessons`, {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          setExpandedModuleIds((prev) => ({ ...prev, [targetModuleId]: true }));
          setApiSuccess(`Lesson "${lessonTitle.trim()}" added.`);
        }
        setShowLessonModal(false);
        if (selectedCourse) {
          await loadBackendCourseDetail(selectedCourse.id);
        }
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to save lesson.');
      }
      return;
    }

    adminDataService.addLesson(targetModuleId, {
      title: lessonTitle,
      durationMinutes: lessonDuration,
      bunnyVideoId: bunnyId,
      resolution: '1080p Full HD',
      isTranscoded: true,
    });

    if (selectedCourse) {
      setModules(mapMockModules(selectedCourse.id));
    }
    setShowLessonModal(false);
  };

  const handleToggleLessonPublish = async (les: ManagedLesson) => {
    if (!useBackend || !selectedCourse) return;
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/lessons/${les.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: !les.isPublished }),
      });
      setApiSuccess(`Lesson "${les.title}" ${!les.isPublished ? 'published' : 'set to draft'}.`);
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to update lesson publication.');
    }
  };

  const handleDeleteLesson = async (les: ManagedLesson) => {
    if (!useBackend || !selectedCourse) return;
    if (!window.confirm(`Delete lesson "${les.title}"?`)) return;
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/lessons/${les.id}`, {
        method: 'DELETE',
      });
      setApiSuccess(`Lesson "${les.title}" deleted.`);
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to delete lesson.');
    }
  };

  const handleReorderLesson = async (mod: ManagedModule, lessonIndex: number, direction: -1 | 1) => {
    if (!useBackend || !selectedCourse) return;
    const targetIndex = lessonIndex + direction;
    if (targetIndex < 0 || targetIndex >= mod.lessons.length) return;
    const reordered = [...mod.lessons];
    const [moved] = reordered.splice(lessonIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/modules/${mod.id}/lessons/reorder`, {
        method: 'PUT',
        body: JSON.stringify({ orderedIds: reordered.map((l) => l.id) }),
      });
      setApiSuccess('Lesson order updated.');
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to reorder lessons.');
    }
  };

  const handleAssignInstructor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useBackend || !selectedCourse) return;
    if (instDisplayName.trim().length < 2) {
      setApiError('Instructor display name must be at least 2 characters.');
      return;
    }
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/${selectedCourse.id}/instructors`, {
        method: 'POST',
        body: JSON.stringify({
          displayName: instDisplayName.trim(),
          designation: instDesignation.trim() || undefined,
          organization: instOrg.trim() || undefined,
          isPrimary: instPrimary,
        }),
      });
      setShowAssignInstructor(false);
      setInstDisplayName('');
      setInstDesignation('');
      setInstPrimary(false);
      setApiSuccess('Instructor assigned to course.');
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to assign instructor.');
    }
  };

  const handleRemoveInstructor = async (instructorId: string) => {
    if (!useBackend || !selectedCourse) return;
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(
        `/api/v1/admin/courses/${selectedCourse.id}/instructors/${instructorId}`,
        { method: 'DELETE' }
      );
      setApiSuccess('Instructor removed from course.');
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to remove instructor.');
    }
  };

  const openAddMaterialModal = (lessonId: string, lessonTitleText: string) => {
    setEditingMaterialId(null);
    setMatTargetLessonId(lessonId);
    setMatTargetLessonTitle(lessonTitleText);
    setMatUploadMode('file');
    setMatSelectedFile(null);
    setMatUploadProgress(0);
    setMatModalError(null);
    setMatType('document');
    setMatTitle('');
    setMatDesc('');
    setMatUrl('');
    setMatFileType('PDF');
    setMatPublished(true);
    setMatRequiredReadingMinutes('');
    setShowMaterialModal(true);
  };

  const openEditMaterialModal = (mat: BackendLessonMaterial, lessonTitleText: string) => {
    setEditingMaterialId(mat.id);
    setMatTargetLessonId(mat.lessonId);
    setMatTargetLessonTitle(lessonTitleText);
    setMatUploadMode('url');
    setMatSelectedFile(null);
    setMatUploadProgress(0);
    setMatModalError(null);
    setMatType(mat.materialType);
    setMatTitle(mat.title);
    setMatDesc(mat.description || '');
    setMatUrl(mat.fileUrl || '');
    setMatFileType(mat.fileType || 'PDF');
    setMatPublished(mat.isPublished);
    setMatRequiredReadingMinutes(
      mat.requiredReadingSeconds ? String(Math.round(mat.requiredReadingSeconds / 60)) : ''
    );
    setShowMaterialModal(true);
  };

  const handleSaveCourseDefaultReadingDuration = async () => {
    if (!useBackend || !selectedCourse) return;
    const raw = courseDefaultReadingMinutes.trim();
    const seconds = raw ? Math.round(Number(raw) * 60) : null;
    if (raw && (!Number.isFinite(seconds) || (seconds as number) < 1 || (seconds as number) > 14400)) {
      setApiError('Course default reading duration must be between 1 and 240 minutes.');
      return;
    }
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/${selectedCourse.id}`, {
        method: 'PATCH',
        body: JSON.stringify(
          seconds === null
            ? { clearDefaultDocReadingSeconds: true }
            : { defaultDocReadingSeconds: seconds }
        ),
      });
      await loadBackendCourseDetail(selectedCourse.id);
      setApiSuccess(
        seconds === null
          ? 'Cleared course default document reading duration.'
          : `Saved course default document reading duration (${raw} min).`
      );
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to update course reading duration.');
    }
  };

  const makeBlankThreeQuestions = () =>
    [1, 2, 3].map((order) => ({
      questionText: '',
      options: [
        { id: 'opt_1', text: '' },
        { id: 'opt_2', text: '' },
        { id: 'opt_3', text: '' },
      ],
      correctOptionId: 'opt_1',
      explanation: '',
      displayOrder: order,
    }));

  const openDocAssessmentModal = async (mat: BackendLessonMaterial) => {
    if (!useBackend) return;
    setDocAssessMaterial(mat);
    setDocAssessTab('edit');
    setSelectedLearnerHistory(null);
    setDocAssessError(null);
    setDocAssessSuccess(null);
    setDocAssessLoading(true);
    setShowDocAssessModal(true);
    try {
      const [overview, attempts] = await Promise.all([
        adminAuthService.request<{
          materialId: string;
          currentContentVersion: number;
          currentAssessment: {
            id: string;
            title: string;
            description?: string | null;
            isPublished: boolean;
            reviewPositionPolicy?: 'beginning' | 'previous_position';
            contentVersion: number;
            questions: Array<{
              id: string;
              questionText: string;
              options: Array<{ id: string; text: string }>;
              correctOptionId: string;
              explanation?: string | null;
              displayOrder: number;
            }>;
          } | null;
        }>(`/api/v1/admin/courses/materials/${mat.id}/assessment`),
        adminAuthService.request<typeof docAssessAttempts>(
          `/api/v1/admin/courses/materials/${mat.id}/assessment/attempts`
        ),
      ]);
      setDocAssessVersion(overview.currentContentVersion);
      setDocAssessAttempts(attempts || []);
      if (overview.currentAssessment) {
        setDocAssessTitle(overview.currentAssessment.title);
        setDocAssessDesc(overview.currentAssessment.description || '');
        setDocAssessPublished(overview.currentAssessment.isPublished);
        setDocAssessReviewPolicy(overview.currentAssessment.reviewPositionPolicy || 'beginning');
        setDocAssessQuestions(
          overview.currentAssessment.questions.map((q) => ({
            id: q.id,
            questionText: q.questionText,
            options: q.options,
            correctOptionId: q.correctOptionId,
            explanation: q.explanation || '',
            displayOrder: q.displayOrder,
          }))
        );
      } else {
        setDocAssessTitle(`${mat.title} — Knowledge Check`);
        setDocAssessDesc('');
        setDocAssessPublished(false);
        setDocAssessReviewPolicy('beginning');
        setDocAssessQuestions(makeBlankThreeQuestions());
      }
    } catch (err) {
      setDocAssessError(err instanceof Error ? err.message : 'Failed to load document assessment.');
      setDocAssessQuestions(makeBlankThreeQuestions());
    } finally {
      setDocAssessLoading(false);
    }
  };

  const handleSaveDocAssessment = async (publishNow?: boolean) => {
    if (!docAssessMaterial) return;
    setDocAssessError(null);
    setDocAssessSuccess(null);
    if (docAssessQuestions.length !== 3) {
      setDocAssessError('Every document assessment must have exactly 3 questions.');
      return;
    }
    setDocAssessSaving(true);
    try {
      const saved = await adminAuthService.request<{
        isPublished: boolean;
        questions: typeof docAssessQuestions;
      }>(`/api/v1/admin/courses/materials/${docAssessMaterial.id}/assessment`, {
        method: 'PUT',
        body: JSON.stringify({
          title: docAssessTitle.trim(),
          description: docAssessDesc.trim() || undefined,
          publish: publishNow ?? docAssessPublished,
          reviewPositionPolicy: docAssessReviewPolicy,
          questions: docAssessQuestions.map((q, idx) => ({
            id: q.id,
            questionText: q.questionText.trim(),
            options: q.options.map((o) => ({ id: o.id, text: o.text.trim() })),
            correctOptionId: q.correctOptionId,
            explanation: q.explanation.trim() || undefined,
            displayOrder: idx + 1,
          })),
        }),
      });
      setDocAssessPublished(saved.isPublished);
      setDocAssessQuestions(
        saved.questions.map((q) => ({
          ...q,
          explanation: q.explanation || '',
        }))
      );
      setDocAssessSuccess(
        saved.isPublished
          ? `Published 3-question assessment for v${docAssessVersion}.`
          : `Saved draft 3-question assessment for v${docAssessVersion}.`
      );
    } catch (err) {
      setDocAssessError(err instanceof Error ? err.message : 'Failed to save assessment.');
    } finally {
      setDocAssessSaving(false);
    }
  };

  const handleToggleDocAssessmentPublish = async () => {
    if (!docAssessMaterial) return;
    setDocAssessError(null);
    setDocAssessSuccess(null);
    setDocAssessSaving(true);
    try {
      const endpoint = docAssessPublished ? 'unpublish' : 'publish';
      const res = await adminAuthService.request<{ isPublished: boolean }>(
        `/api/v1/admin/courses/materials/${docAssessMaterial.id}/assessment/${endpoint}`,
        { method: 'POST' }
      );
      setDocAssessPublished(res.isPublished);
      setDocAssessSuccess(res.isPublished ? 'Assessment published.' : 'Assessment unpublished.');
    } catch (err) {
      setDocAssessError(err instanceof Error ? err.message : 'Failed to change publication status.');
    } finally {
      setDocAssessSaving(false);
    }
  };

  const loadLearnerDocumentHistory = async (userId: string) => {
    if (!docAssessMaterial) return;
    setHistoryLoading(true);
    setDocAssessError(null);
    try {
      const hist = await adminAuthService.request<NonNullable<typeof selectedLearnerHistory>>(
        `/api/v1/admin/courses/materials/${docAssessMaterial.id}/assessment/learners/${userId}/history`
      );
      setSelectedLearnerHistory(hist);
    } catch (err) {
      setDocAssessError(err instanceof Error ? err.message : 'Failed to load learner history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSaveLessonMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useBackend || !matTargetLessonId) return;
    setMatModalError(null);
    if (matTitle.trim().length < 2) {
      setMatModalError('Material title must be at least 2 characters.');
      return;
    }
    setApiError(null);
    setApiSuccess(null);

    const parsedOverrideSeconds = matRequiredReadingMinutes.trim()
      ? Math.round(Number(matRequiredReadingMinutes) * 60)
      : null;
    if (
      matRequiredReadingMinutes.trim() &&
      (!Number.isFinite(parsedOverrideSeconds) ||
        (parsedOverrideSeconds as number) < 1 ||
        (parsedOverrideSeconds as number) > 14400)
    ) {
      setMatModalError('Document reading duration override must be between 1 and 240 minutes.');
      return;
    }

    if (editingMaterialId && matSelectedFile) {
      setMatUploading(true);
      setMatUploadProgress(0);
      try {
        const formData = new FormData();
        formData.append('file', matSelectedFile);
        formData.append('title', matTitle.trim());
        if (matDesc.trim()) formData.append('description', matDesc.trim());
        if (matFileType.trim()) formData.append('fileType', matFileType.trim());
        if (parsedOverrideSeconds !== null) {
          formData.append('requiredReadingSeconds', String(parsedOverrideSeconds));
        }
        await adminAuthService.uploadFormData(
          `/api/v1/admin/courses/materials/${editingMaterialId}/replace`,
          formData,
          (pct) => setMatUploadProgress(pct)
        );
        setShowMaterialModal(false);
        setMatSelectedFile(null);
        setApiSuccess(`Replaced document "${matTitle.trim()}" with "${matSelectedFile.name}".`);
        if (selectedCourse) {
          await loadBackendCourseDetail(selectedCourse.id);
        }
      } catch (err) {
        setMatModalError(err instanceof Error ? err.message : 'Failed to replace lesson material.');
      } finally {
        setMatUploading(false);
      }
      return;
    }

    if (!editingMaterialId && matUploadMode === 'file') {
      if (!matSelectedFile) {
        setMatModalError('Please choose a PDF, Word, or PowerPoint file to upload.');
        return;
      }
      setMatUploading(true);
      setMatUploadProgress(0);
      try {
        const formData = new FormData();
        formData.append('file', matSelectedFile);
        formData.append('title', matTitle.trim());
        if (matDesc.trim()) formData.append('description', matDesc.trim());
        if (matFileType.trim()) formData.append('fileType', matFileType.trim());
        formData.append('isPublished', String(matPublished));
        if (parsedOverrideSeconds !== null) {
          formData.append('requiredReadingSeconds', String(parsedOverrideSeconds));
        }
        await adminAuthService.uploadFormData(
          `/api/v1/admin/courses/lessons/${matTargetLessonId}/materials/upload`,
          formData,
          (pct) => setMatUploadProgress(pct)
        );
        setShowMaterialModal(false);
        setMatSelectedFile(null);
        setApiSuccess(`Uploaded "${matSelectedFile.name}" to lesson.`);
        if (selectedCourse) {
          await loadBackendCourseDetail(selectedCourse.id);
        }
      } catch (err) {
        setMatModalError(err instanceof Error ? err.message : 'Failed to upload lesson material.');
      } finally {
        setMatUploading(false);
      }
      return;
    }

    if (matUrl.trim() && !/^https?:\/\//i.test(matUrl.trim()) && !matUrl.trim().startsWith('/api/')) {
      setMatModalError('Resource URL must start with http:// or https://.');
      return;
    }

    try {
      if (editingMaterialId) {
        await adminAuthService.request(`/api/v1/admin/courses/materials/${editingMaterialId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: matTitle.trim(),
            description: matDesc.trim() || undefined,
            fileUrl: matUrl.trim() || undefined,
            fileType: matFileType.trim() || undefined,
            isPublished: matPublished,
            requiredReadingSeconds: parsedOverrideSeconds ?? undefined,
            clearRequiredReadingSeconds: parsedOverrideSeconds === null,
          }),
        });
        setApiSuccess(`Material "${matTitle.trim()}" updated.`);
      } else {
        await adminAuthService.request(`/api/v1/admin/courses/lessons/${matTargetLessonId}/materials`, {
          method: 'POST',
          body: JSON.stringify({
            materialType: matType,
            title: matTitle.trim(),
            description: matDesc.trim() || undefined,
            fileUrl: matUrl.trim() || undefined,
            fileType: matFileType.trim() || undefined,
            isPublished: matPublished,
            requiredReadingSeconds: parsedOverrideSeconds ?? undefined,
          }),
        });
        setApiSuccess('Learning material attached to lesson.');
      }
      setShowMaterialModal(false);
      if (selectedCourse) {
        await loadBackendCourseDetail(selectedCourse.id);
      }
    } catch (err) {
      setMatModalError(err instanceof Error ? err.message : 'Failed to save lesson material.');
    }
  };

  const handleToggleMaterialPublish = async (mat: BackendLessonMaterial) => {
    if (!useBackend || !selectedCourse) return;
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/materials/${mat.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: !mat.isPublished }),
      });
      setApiSuccess(`Material "${mat.title}" ${!mat.isPublished ? 'published' : 'unpublished'}.`);
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to update material.');
    }
  };

  const handleDeleteLessonMaterial = async (materialId: string) => {
    if (!useBackend || !selectedCourse) return;
    setApiError(null);
    setApiSuccess(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/materials/${materialId}`, {
        method: 'DELETE',
      });
      setApiSuccess('Lesson material removed.');
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to delete lesson material.');
    }
  };

  return (
    <div className="space-y-6 text-left animate-in fade-in duration-200">
      {/* Module Header */}
      <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
              Community LMS Engine
            </span>
            <span className="text-xs text-slate-400">
              Public Course Catalogue & Bunny Stream Video Hosting
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-indigo-400" />
            <span>Courses & Bunny Stream Video Manager</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage certificate programs for community learners, configure 5-module learning environments, and link Bunny Stream videos with HLS delivery.
          </p>
        </div>

        <button
          onClick={() => setShowAddCourse(true)}
          className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Create New Course</span>
        </button>
      </div>

      {/* Main Two-Column View */}
      {apiError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{apiError}</span>
        </div>
      )}
      {apiSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{apiSuccess}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Course Directory (5 cols) */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold px-1">
            <span>Available Courses ({courses.length})</span>
            <span className="text-[11px] text-slate-500">
              {loading ? 'Loading...' : 'Live on User Portal'}
            </span>
          </div>

          <div className="space-y-2.5">
            {!loading && courses.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500 bg-slate-900/60 rounded-2xl border border-slate-800">
                No courses created yet. Click &quot;Create New Course&quot; to add one.
              </div>
            )}
            {courses.map((crs) => {
              const isSelected = selectedCourse?.id === crs.id;
              const isPub = crs.status === 'published';
              return (
                <div
                  key={crs.id}
                  onClick={() => handleSelectCourse(crs)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-slate-800 border-indigo-500/60 shadow-lg'
                      : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-950/80 text-indigo-300 border border-indigo-800/40">
                      {crs.category}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleStatus(crs.id);
                        }}
                        className={`text-xs flex items-center gap-1 font-bold ${
                          isPub ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                        title="Toggle Publish / Draft"
                      >
                        {isPub ? <ToggleRight className="w-5 h-5 text-emerald-400" /> : <ToggleLeft className="w-5 h-5" />}
                        <span className="text-[10px] uppercase">{crs.status}</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCourse(crs.id);
                        }}
                        className="p-1 rounded text-slate-500 hover:text-rose-400"
                        title="Delete Course"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="text-xs font-bold text-white mt-2 leading-snug">
                    {crs.title}
                  </h3>

                  <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-1">
                    <span>{crs.language}</span>
                    <span>•</span>
                    <span>{crs.hours} Hours</span>
                    <span>•</span>
                    <span className="text-amber-400 font-semibold">
                      {crs.isFree ? 'Free Access' : `₹${crs.price.toLocaleString('en-IN')}`}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-slate-500 mt-3 pt-2 border-t border-slate-800/80">
                    <span>Instructor: {crs.instructor.name}</span>
                    <span className="text-emerald-400 font-semibold">{crs.enrolledCount} Learners</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Course Modules & Bunny Stream Video Integration (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {selectedCourse ? (
            <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-indigo-400">{selectedCourse.category}</span>
                    <span className="text-xs text-slate-500">• {selectedCourse.level}</span>
                  </div>
                  <h2 className="text-lg font-bold text-white mt-0.5">{selectedCourse.title}</h2>
                  <p className="text-xs text-slate-400">{selectedCourse.instructor.title}</p>
                  {useBackend && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="text-slate-400">Default Doc Reading (min):</span>
                      <input
                        type="number"
                        min={1}
                        max={240}
                        value={courseDefaultReadingMinutes}
                        onChange={(e) => setCourseDefaultReadingMinutes(e.target.value)}
                        placeholder="Unconfigured"
                        className="w-24 px-2 py-1 rounded-lg bg-slate-950 border border-slate-700 text-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleSaveCourseDefaultReadingDuration}
                        className="px-2.5 py-1 rounded-lg bg-teal-600/20 hover:bg-teal-600/30 border border-teal-500/40 text-teal-300 font-semibold cursor-pointer"
                      >
                        Save Default
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  {useBackend && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleArchiveCourse(selectedCourse.id)}
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Archive Course"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archive</span>
                      </button>
                      <button
                        type="button"
                        onClick={openAddModuleModal}
                        className="px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Add Module</span>
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => {
                      if (modules.length > 0) {
                        openAddLessonModal(modules[0].id, 'video');
                      } else {
                        alert('Please create a module first.');
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                    <span>Add Video Lesson</span>
                  </button>
                </div>
              </div>

              {/* Bunny Stream Integration Notice */}
              <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-800/40 text-xs text-indigo-200/90 flex items-start gap-2.5">
                <Video className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong className="text-indigo-300">Video lessons:</strong> Upload an MP4, WebM or Ogg file to the backend. Set skipping before upload or edit the lesson to change it later.
                </div>
              </div>

              {useBackend && (
                <details className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
                  <summary className="cursor-pointer font-semibold text-white">Course discussions</summary>
                  <div className="mt-3">
                    <CourseDiscussionForum key={selectedCourse.id} courseId={selectedCourse.id} request={requestDiscussions} moderator />
                  </div>
                </details>
              )}

              {useBackend && (
                <details className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
                  <summary className="cursor-pointer font-semibold text-white">Final assessments and certificates</summary>
                  <CertificateSettings key={selectedCourse.id} courseId={selectedCourse.id} title={selectedCourse.title} />
                  <div className="mt-3"><CourseFinalsAdmin key={selectedCourse.id} courseId={selectedCourse.id} /></div>
                </details>
              )}

              {useBackend && (
                <details className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
                  <summary className="cursor-pointer font-semibold text-white">Course access period</summary>
                  <div className="mt-3">
                    {accessPolicy?.id === selectedCourse.id ? <CourseAccessSettings key={selectedCourse.id}
                      courseId={selectedCourse.id} policy={accessPolicy} onSaved={saved => setAccessPolicy({
                        id: selectedCourse.id, accessEndsAt: saved.accessEndsAt, accessDays: saved.accessDays,
                      })} /> : <p className="text-sm text-slate-400">Waiting for course settings...</p>}
                  </div>
                </details>
              )}

              {/* Stage 3D Course Analytics & Learner Progress */}
              {useBackend && courseAnalytics && (
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-white">
                      Course Completion &amp; Learning Analytics
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowLearnerProgressList((prev) => !prev)}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-teal-300 cursor-pointer"
                    >
                      {showLearnerProgressList
                        ? 'Hide Learner Details'
                        : `View Learner Progress (${courseAnalytics.learners.length})`}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Enrolled / Active</span>
                      <strong className="text-white">
                        {courseAnalytics.totalEnrolments} total · {courseAnalytics.activeLearners} active
                      </strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Completed Learners</span>
                      <strong className="text-emerald-300">
                        {courseAnalytics.completedLearners} ({courseAnalytics.overallCompletionRatePercentage}%)
                      </strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Avg. Course Progress</span>
                      <strong className="text-teal-300">{courseAnalytics.averageProgressPercentage}%</strong>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                      <span className="text-[10px] text-slate-400 block">Avg. Elapsed Completion</span>
                      <strong className="text-indigo-300">
                        {courseAnalytics.averageCompletionSeconds !== null
                          ? courseAnalytics.averageCompletionSeconds >= 3600
                            ? `${Math.round(courseAnalytics.averageCompletionSeconds / 3600)}h`
                            : `${Math.max(1, Math.round(courseAnalytics.averageCompletionSeconds / 60))}m (${courseAnalytics.averageCompletionSeconds}s)`
                          : 'N/A'}
                      </strong>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-400 flex flex-wrap gap-4">
                    <span>
                      Active Video Watched: <strong className="text-slate-200">{courseAnalytics.totalVideoWatchedSeconds}s</strong>
                    </span>
                    <span>
                      Active Document Reading: <strong className="text-slate-200">{courseAnalytics.totalDocActiveReadingSeconds}s</strong>
                    </span>
                    <span>
                      Cancelled: <strong className="text-slate-300">{courseAnalytics.cancelledEnrolments}</strong> · Suspended:{' '}
                      <strong className="text-slate-300">{courseAnalytics.suspendedEnrolments}</strong>
                    </span>
                  </div>
                  {showLearnerProgressList && (
                    <div className="space-y-2 pt-2 border-t border-slate-800">
                      {courseAnalytics.learners.length === 0 ? (
                        <p className="text-[11px] text-slate-500">No active or completed learners yet.</p>
                      ) : (
                        courseAnalytics.learners.map((lr) => (
                          <div key={lr.userId} className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-[11px] space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <strong className="text-white">{lr.fullName}</strong>{' '}
                                <span className="text-slate-400">({lr.email} · {lr.role})</span>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded font-bold ${
                                  lr.enrolmentStatus === 'completed'
                                    ? 'bg-emerald-500/20 text-emerald-300'
                                    : 'bg-teal-500/20 text-teal-300'
                                }`}
                              >
                                {lr.progressPercentage}% ({lr.completedActivities}/{lr.totalActivities}) · {lr.enrolmentStatus.toUpperCase()}
                              </span>
                            </div>
                            <div className="text-slate-400">
                              Enrolled: {new Date(lr.enrolledAt).toLocaleDateString()}
                              {lr.completedAt ? ` · Completed: ${new Date(lr.completedAt).toLocaleDateString()}` : ''}
                            </div>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {lr.modules.map((m) => (
                                <span
                                  key={m.moduleId}
                                  className={`px-2 py-0.5 rounded text-[10px] ${
                                    m.isCompleted ? 'bg-emerald-950/60 text-emerald-300' : 'bg-slate-950 text-slate-300'
                                  }`}
                                >
                                  {m.title}: {m.progressPercentage}%
                                </span>
                              ))}
                            </div>
                            {lr.outstandingActivities.length > 0 && (
                              <div className="text-[10px] text-amber-300/90">
                                Outstanding: {lr.outstandingActivities.join(' | ')}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Course Instructors Management */}
              {useBackend && (
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <Users className="w-4 h-4 text-indigo-400" />
                      <span>Assigned Instructors ({courseInstructors.length})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAssignInstructor(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Assign Instructor</span>
                    </button>
                  </div>

                  {courseInstructors.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No instructors assigned to this course yet.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {courseInstructors.map((inst) => (
                        <div
                          key={inst.id}
                          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-white">{inst.displayName}</span>
                            {inst.designation && (
                              <span className="text-slate-400 ml-2">• {inst.designation}</span>
                            )}
                            {inst.isPrimary && (
                              <span className="ml-2 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-300">
                                Primary
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveInstructor(inst.id)}
                            className="p-1 rounded text-slate-500 hover:text-rose-400 cursor-pointer"
                            title="Remove Instructor"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Modules Accordion / List */}
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
                  <span>Structured Learning Modules ({modules.length})</span>
                  <span className="text-slate-500">5-Module Standard Format</span>
                </div>

                {modules.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 bg-slate-950 rounded-2xl border border-slate-800/80">
                    <Layers className="w-8 h-8 text-slate-600 mx-auto mb-2 opacity-50" />
                    <div>No modules configured for this course yet.</div>
                  </div>
                ) : (
                  modules.map((mod, modIdx) => {
                    const isExpanded = Boolean(expandedModuleIds[mod.id]);
                    return (
                      <div
                        key={mod.id}
                        className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => toggleModuleExpand(mod.id)}
                              className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
                              title={isExpanded ? 'Collapse module' : 'Expand module'}
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-indigo-400" />
                              ) : (
                                <ChevronRight className="w-4 h-4 text-slate-400" />
                              )}
                            </button>
                            <span className="w-5 h-5 rounded-full bg-indigo-600/20 text-indigo-400 text-[10px] font-bold flex items-center justify-center shrink-0">
                              {mod.order}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleModuleExpand(mod.id)}
                              className="text-xs font-bold text-white hover:text-indigo-300 text-left truncate cursor-pointer"
                            >
                              {mod.title}
                            </button>
                            {useBackend && (
                              <button
                                type="button"
                                onClick={() => handleToggleModulePublish(mod)}
                                className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase cursor-pointer ${
                                  mod.isPublished
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                                }`}
                                title="Toggle module publication"
                              >
                                {mod.isPublished ? 'Published' : 'Draft'}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-slate-400 mr-1">
                              {mod.lessons.length} {mod.lessons.length === 1 ? 'Lesson' : 'Lessons'}
                            </span>
                            {useBackend && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openAddLessonModal(mod.id, 'video')}
                                  className="px-2 py-1 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                                >
                                  <PlusCircle className="w-3 h-3" />
                                  <span>Add Lesson</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={modIdx === 0}
                                  onClick={() => handleReorderModule(modIdx, -1)}
                                  className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-30 text-slate-400 hover:text-white cursor-pointer"
                                  title="Move module up"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={modIdx === modules.length - 1}
                                  onClick={() => handleReorderModule(modIdx, 1)}
                                  className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-30 text-slate-400 hover:text-white cursor-pointer"
                                  title="Move module down"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModuleModal(mod)}
                                  className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-amber-300 cursor-pointer"
                                  title="Edit module"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteModule(mod)}
                                  className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-rose-400 cursor-pointer"
                                  title="Delete module"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {mod.description && isExpanded && (
                          <p className="text-[11px] text-slate-400 pl-7">{mod.description}</p>
                        )}

                        {isExpanded && (
                          <div className="space-y-2 pl-6">
                            {mod.lessons.length === 0 ? (
                              <div className="p-4 rounded-xl bg-slate-900/60 border border-dashed border-slate-800 text-center text-[11px] text-slate-500">
                                No lessons in this module yet. Click <strong className="text-indigo-300">+ Add Lesson</strong> to create Video, Document, Text, or External Resource lessons.
                              </div>
                            ) : (
                              mod.lessons.map((les, lesIdx) => {
                                const mats = lessonMaterials[les.id] || [];
                                const LessonIcon =
                                  les.lessonType === 'video'
                                    ? Video
                                    : les.lessonType === 'text'
                                      ? AlignLeft
                                      : les.lessonType === 'external_resource'
                                        ? ExternalLink
                                        : FileText;
                                const typeBadgeLabel =
                                  les.lessonType === 'external_resource'
                                    ? 'EXTERNAL'
                                    : les.lessonType.toUpperCase();

                                return (
                                  <div
                                    key={les.id}
                                    className="p-3 rounded-xl bg-slate-900 border border-slate-800/80 space-y-2 text-xs"
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                      <div className="flex items-start gap-2.5 min-w-0">
                                        <LessonIcon className="w-3.5 h-3.5 text-teal-400 shrink-0 mt-0.5" />
                                        <div className="min-w-0">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="text-[10px] font-mono text-slate-500">
                                              #{les.sequenceOrder}
                                            </span>
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                                              {typeBadgeLabel}
                                            </span>
                                            <span className="text-slate-200 font-semibold">{les.title}</span>
                                          </div>
                                          {les.description && (
                                            <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                                              {les.description}
                                            </p>
                                          )}
                                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                                            {les.lessonType === 'video' && (
                                              <>
                                                <span className="font-mono text-indigo-300">
                                                  {les.bunnyVideoId
                                                    ? `Bunny: ${les.bunnyVideoId}`
                                                    : les.videoProvider === 'local'
                                                      ? `Local (${les.videoUploadStatus || 'none'} / ${les.videoProcessingStatus || 'unconfigured'})`
                                                      : les.videoProvider}
                                                </span>
                                                <span>•</span>
                                                <span>{les.resolution}</span>
                                              </>
                                            )}
                                            {les.lessonType === 'external_resource' && les.resourceUrl && (
                                              <span className="font-mono text-teal-300 truncate max-w-xs">
                                                {les.resourceUrl}
                                              </span>
                                            )}
                                            {les.lessonType === 'text' && les.contentText && (
                                              <span className="text-slate-400 truncate max-w-xs">
                                                {les.contentText}
                                              </span>
                                            )}
                                            {les.durationMinutes > 0 && (
                                              <span className="flex items-center gap-1">
                                                <Clock className="w-3 h-3" />
                                                <span>{les.durationMinutes}m</span>
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {useBackend && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => handleToggleLessonPublish(les)}
                                              className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase cursor-pointer ${
                                                les.isPublished
                                                  ? 'bg-emerald-500/20 text-emerald-300'
                                                  : 'bg-slate-800 text-slate-400'
                                              }`}
                                              title="Toggle lesson publication"
                                            >
                                              {les.isPublished ? 'Published' : 'Draft'}
                                            </button>
                                            <button
                                              type="button"
                                              disabled={lesIdx === 0}
                                              onClick={() => handleReorderLesson(mod, lesIdx, -1)}
                                              className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 cursor-pointer"
                                              title="Move lesson up"
                                            >
                                              <ArrowUp className="w-3 h-3" />
                                            </button>
                                            <button
                                              type="button"
                                              disabled={lesIdx === mod.lessons.length - 1}
                                              onClick={() => handleReorderLesson(mod, lesIdx, 1)}
                                              className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-300 cursor-pointer"
                                              title="Move lesson down"
                                            >
                                              <ArrowDown className="w-3 h-3" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => openEditLessonModal(les)}
                                              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300 cursor-pointer"
                                              title="Edit lesson"
                                            >
                                              <Pencil className="w-3 h-3" />
                                            </button>
                                            {les.lessonType === 'video' && (
                                              <div>
                                              <SeekSetting value={uploadSeek[les.id] ?? les.allowForwardSeek ?? false}
                                                onChange={value => setUploadSeek(prev => ({ ...prev, [les.id]: value }))} />
                                              <label className="px-2 py-1 rounded-lg bg-indigo-950/70 hover:bg-indigo-900/70 border border-indigo-700/50 text-[10px] font-semibold text-indigo-200 cursor-pointer flex items-center gap-1">
                                                <Upload className="w-3 h-3" />
                                                <span>{les.videoUploadStatus === 'uploaded' ? 'Replace Video' : 'Upload Video'}</span>
                                                <input
                                                  type="file"
                                                  accept="video/mp4,video/webm,video/ogg,.mp4,.webm,.ogg"
                                                  className="hidden"
                                                  onChange={(e) => {
                                                    const f = e.target.files?.[0];
                                                    if (f) void handleUploadLessonVideo(les.id, f, uploadSeek[les.id] ?? les.allowForwardSeek ?? false);
                                                    e.target.value = '';
                                                  }}
                                                />
                                              </label>
                                              </div>
                                            )}
                                            {les.lessonType === 'video' && les.videoUploadStatus === 'uploaded' && (
                                              <button
                                                type="button"
                                                onClick={() => void handleDeleteLessonVideo(les.id)}
                                                className="px-2 py-1 rounded-lg bg-rose-950/50 hover:bg-rose-900/60 text-[10px] font-semibold text-rose-300 cursor-pointer"
                                              >
                                                Remove Video
                                              </button>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() => openAddMaterialModal(les.id, les.title)}
                                              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-teal-300 cursor-pointer flex items-center gap-1"
                                            >
                                              <FileText className="w-3 h-3" />
                                              <span>+ Material</span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteLesson(les)}
                                              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-rose-400 cursor-pointer"
                                              title="Delete lesson"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </div>

                                    {useBackend && (
                                      <div className="pl-5 pt-1.5 border-t border-slate-800/70 space-y-1">
                                        <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                                          Learning Materials ({mats.length})
                                        </div>
                                        {mats.length === 0 ? (
                                          <div className="text-[11px] text-slate-500">
                                            No supplementary materials attached yet.
                                          </div>
                                        ) : (
                                          mats.map((mat) => (
                                            <div
                                              key={mat.id}
                                              className="flex items-center justify-between gap-2 text-[11px] text-slate-300 bg-slate-950/70 px-2.5 py-1.5 rounded-lg"
                                            >
                                              <div className="truncate">
                                                <span className="font-mono text-[10px] text-teal-400 mr-1.5">
                                                  [{mat.materialType.toUpperCase()}]
                                                </span>
                                                <span>{mat.title}</span>
                                                {mat.fileType && (
                                                  <span className="text-slate-500 ml-1.5">({mat.fileType})</span>
                                                )}
                                                {mat.materialType === 'document' && (
                                                  <span
                                                    className={`ml-2 text-[10px] font-mono ${
                                                      mat.effectiveRequiredReadingSeconds
                                                        ? 'text-indigo-300'
                                                        : 'text-amber-400'
                                                    }`}
                                                  >
                                                    {mat.effectiveRequiredReadingSeconds
                                                      ? `${Math.max(1, Math.round(mat.effectiveRequiredReadingSeconds / 60))}m (${
                                                          mat.readingDurationSource === 'document_override'
                                                            ? 'override'
                                                            : 'course default'
                                                        })`
                                                      : 'Unconfigured duration'}
                                                    {mat.contentVersion ? ` • v${mat.contentVersion}` : ''}
                                                  </span>
                                                )}
                                              </div>
                                              <div className="flex items-center gap-2 shrink-0">
                                                {mat.materialType === 'document' && (
                                                  <button
                                                    type="button"
                                                    onClick={() => openDocAssessmentModal(mat)}
                                                    className="px-2 py-0.5 rounded bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-[10px] font-semibold text-indigo-300 cursor-pointer"
                                                    title="Manage 3-Question Knowledge Assessment & Results"
                                                  >
                                                    3Q Assessment
                                                  </button>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() => openEditMaterialModal(mat, les.title)}
                                                  className="text-slate-400 hover:text-amber-300 cursor-pointer"
                                                  title="Edit Material"
                                                >
                                                  <Pencil className="w-3 h-3" />
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => handleToggleMaterialPublish(mat)}
                                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                                                    mat.isPublished
                                                      ? 'bg-emerald-500/20 text-emerald-300'
                                                      : 'bg-slate-800 text-slate-400'
                                                  }`}
                                                >
                                                  {mat.isPublished ? 'Published' : 'Draft'}
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => handleDeleteLessonMaterial(mat.id)}
                                                  className="text-slate-500 hover:text-rose-400 cursor-pointer"
                                                  title="Remove Material"
                                                >
                                                  <Trash2 className="w-3 h-3" />
                                                </button>
                                              </div>
                                            </div>
                                          ))
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="p-12 text-center text-slate-500 bg-slate-900/60 rounded-3xl border border-slate-800">
              Select a course to inspect its modules and video streams.
            </div>
          )}
        </div>
      </div>

      {/* Assign Instructor Modal */}
      {showAssignInstructor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">Assign Course Instructor</h3>
            <p className="text-xs text-slate-400 mb-4">Assign faculty to {selectedCourse?.title}</p>
            <form onSubmit={handleAssignInstructor} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Display Name *</label>
                <input
                  type="text"
                  required
                  value={instDisplayName}
                  onChange={(e) => setInstDisplayName(e.target.value)}
                  placeholder="e.g., Prof. Mary Fernandez, MSW"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Designation</label>
                <input
                  type="text"
                  value={instDesignation}
                  onChange={(e) => setInstDesignation(e.target.value)}
                  placeholder="e.g., Senior Clinical Counsellor"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Organization</label>
                <input
                  type="text"
                  value={instOrg}
                  onChange={(e) => setInstOrg(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={instPrimary}
                  onChange={(e) => setInstPrimary(e.target.checked)}
                />
                <span>Mark as primary instructor</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAssignInstructor(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs text-white font-bold cursor-pointer"
                >
                  Assign Instructor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stage 3C.3 Document Knowledge Assessment Modal */}
      {showDocAssessModal && docAssessMaterial && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[90vh] rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl flex flex-col overflow-hidden text-left">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Document Knowledge Assessment (3 Questions) • v{docAssessVersion}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {docAssessMaterial.title} · Passing threshold: 2 / 3 correct answers
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    docAssessPublished
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {docAssessPublished ? 'Published' : 'Draft'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowDocAssessModal(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="px-5 pt-3 border-b border-slate-800 flex gap-2 text-xs">
              {(['edit', 'preview', 'results'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setDocAssessTab(tab)}
                  className={`px-3 py-1.5 rounded-t-lg font-semibold cursor-pointer border-b-2 ${
                    docAssessTab === tab
                      ? 'border-teal-400 text-teal-300'
                      : 'border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  {tab === 'edit'
                    ? 'Edit Questions (3)'
                    : tab === 'preview'
                      ? 'Preview Assessment'
                      : `Learner Results (${docAssessAttempts.length})`}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {docAssessError && (
                <div className="px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-700/60 text-rose-200 text-xs">
                  {docAssessError}
                </div>
              )}
              {docAssessSuccess && (
                <div className="px-3 py-2 rounded-xl bg-emerald-950/70 border border-emerald-700/60 text-emerald-200 text-xs">
                  {docAssessSuccess}
                </div>
              )}

              {docAssessLoading ? (
                <p className="text-xs text-slate-400">Loading assessment...</p>
              ) : docAssessTab === 'edit' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Assessment Title *
                      </label>
                      <input
                        type="text"
                        value={docAssessTitle}
                        onChange={(e) => setDocAssessTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-300 mb-1">
                        Instructions / Description
                      </label>
                      <input
                        type="text"
                        value={docAssessDesc}
                        onChange={(e) => setDocAssessDesc(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">
                      Failed Assessment Review Position
                    </label>
                    <select
                      value={docAssessReviewPolicy}
                      onChange={(e) =>
                        setDocAssessReviewPolicy(e.target.value as 'beginning' | 'previous_position')
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                    >
                      <option value="beginning">Beginning of Document (restart from page/section 1)</option>
                      <option value="previous_position">Previous Reading Position (resume from last valid page/section)</option>
                    </select>
                  </div>

                  {docAssessQuestions.map((q, qIdx) => (
                    <div
                      key={qIdx}
                      className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-teal-400">
                          Question {qIdx + 1} of 3
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextId = `opt_${q.options.length + 1}`;
                            setDocAssessQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qIdx
                                  ? { ...item, options: [...item.options, { id: nextId, text: '' }] }
                                  : item
                              )
                            );
                          }}
                          className="text-[11px] text-indigo-300 hover:text-indigo-200 font-semibold cursor-pointer"
                        >
                          + Add Option
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={q.questionText}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDocAssessQuestions((prev) =>
                            prev.map((item, idx) =>
                              idx === qIdx ? { ...item, questionText: val } : item
                            )
                          );
                        }}
                        placeholder="Enter conceptual question testing understanding of the document..."
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                      />
                      <div className="space-y-1.5">
                        {q.options.map((opt, oIdx) => (
                          <div key={opt.id} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`q_${qIdx}_correct`}
                              checked={q.correctOptionId === opt.id}
                              onChange={() =>
                                setDocAssessQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx ? { ...item, correctOptionId: opt.id } : item
                                  )
                                )
                              }
                              title="Mark as correct answer"
                            />
                            <input
                              type="text"
                              value={opt.text}
                              onChange={(e) => {
                                const val = e.target.value;
                                setDocAssessQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx
                                      ? {
                                          ...item,
                                          options: item.options.map((o, oi) =>
                                            oi === oIdx ? { ...o, text: val } : o
                                          ),
                                        }
                                      : item
                                  )
                                );
                              }}
                              placeholder={`Option ${oIdx + 1}`}
                              className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white"
                            />
                          </div>
                        ))}
                      </div>
                      <input
                        type="text"
                        value={q.explanation}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDocAssessQuestions((prev) =>
                            prev.map((item, idx) =>
                              idx === qIdx ? { ...item, explanation: val } : item
                            )
                          );
                        }}
                        placeholder="Optional explanation shown after submission"
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-300"
                      />
                    </div>
                  ))}
                </div>
              ) : docAssessTab === 'preview' ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                    <h4 className="text-sm font-bold text-white">{docAssessTitle}</h4>
                    {docAssessDesc && <p className="text-xs text-slate-400 mt-1">{docAssessDesc}</p>}
                  </div>
                  {docAssessQuestions.map((q, idx) => (
                    <div key={idx} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <p className="text-xs font-bold text-white">
                        {idx + 1}. {q.questionText || '(Question text empty)'}
                      </p>
                      <ul className="space-y-1 text-xs text-slate-300">
                        {q.options.map((opt) => (
                          <li key={opt.id} className={q.correctOptionId === opt.id ? 'text-emerald-300 font-semibold' : ''}>
                            • {opt.text || '(Empty option)'}
                            {q.correctOptionId === opt.id ? ' (Correct)' : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedLearnerHistory && (
                    <div className="p-4 rounded-xl bg-slate-950 border border-teal-500/40 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                        <div>
                          <strong className="text-white">{selectedLearnerHistory.learnerName}</strong>{' '}
                          <span className="text-slate-400">({selectedLearnerHistory.learnerEmail})</span>
                          <div className="text-[11px] text-teal-300 mt-0.5">
                            Current Status: <span className="uppercase font-bold">{selectedLearnerHistory.currentStatus.replace(/_/g, ' ')}</span> · Document v{selectedLearnerHistory.currentContentVersion}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedLearnerHistory(null)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
                        >
                          Back to All Attempts
                        </button>
                      </div>
                      <div className="space-y-2.5">
                        {selectedLearnerHistory.timeline.map((item, idx) => (
                          <div key={idx} className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-1">
                            {item.itemType === 'document_completion' && item.completion && (
                              <div className="flex justify-between text-[11px]">
                                <span className="text-emerald-300 font-semibold">
                                  Original Document Completion (v{item.completion.contentVersion})
                                </span>
                                <span className="text-slate-400">
                                  Active: {item.completion.accumulatedActiveSeconds}s / {item.completion.requiredReadingSeconds}s · {new Date(item.completion.completedAt).toLocaleString()}
                                </span>
                              </div>
                            )}
                            {item.itemType === 'assessment_attempt' && item.attempt && (
                              <div className="flex flex-wrap justify-between gap-1 text-[11px]">
                                <span className={item.attempt.passed ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                                  Assessment Attempt #{item.attempt.attemptNumber} — {item.attempt.passed ? 'PASSED' : 'FAILED'} ({item.attempt.correctCount}/{item.attempt.totalQuestions}, {Math.round(item.attempt.scorePercentage)}%)
                                  {item.attempt.unlockedByCycleNumber ? ` · Unlocked by Rereading Cycle #${item.attempt.unlockedByCycleNumber}` : ''}
                                </span>
                                <span className="text-slate-400">v{item.attempt.contentVersion} · {new Date(item.attempt.submittedAt).toLocaleString()}</span>
                              </div>
                            )}
                            {item.itemType === 'rereading_cycle' && item.cycle && (
                              <div className="space-y-1 text-[11px]">
                                <div className="flex flex-wrap justify-between gap-1">
                                  <span className="text-amber-300 font-bold">
                                    Rereading Cycle #{item.cycle.cycleNumber} (after Attempt #{item.cycle.failedAttemptNumber}) · {item.cycle.status.replace(/_/g, ' ').toUpperCase()}
                                  </span>
                                  <span className="text-slate-400">
                                    Policy: {item.cycle.reviewPositionPolicy === 'beginning' ? 'Beginning' : 'Previous Position'} (Start p.{item.cycle.startingPage}, End p.{item.cycle.currentPage}/{item.cycle.totalPages}{item.cycle.reachedEnd ? ' ✓' : ''})
                                  </span>
                                </div>
                                <div className="text-slate-300">
                                  Required Active: <strong>{item.cycle.requiredReadingSeconds}s</strong> · Actual Active: <strong className="text-teal-300">{item.cycle.accumulatedActiveSeconds}s</strong> · Elapsed Wall Time: <strong>{item.cycle.elapsedWallSeconds}s</strong> · Sessions: <strong>{item.cycle.sessionsCount}</strong>
                                </div>
                                {item.cycle.sessions.length > 0 && (
                                  <div className="pl-2 border-l border-slate-700 space-y-0.5 text-[10px] text-slate-400">
                                    {item.cycle.sessions.map((s, si) => (
                                      <div key={s.id}>
                                        Session {si + 1}: {new Date(s.startedAt).toLocaleTimeString()} → {s.endedAt ? new Date(s.endedAt).toLocaleTimeString() : 'Active'} · Active: {s.eligibleSeconds}s · Wall: {s.elapsedWallSeconds}s
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {!selectedLearnerHistory && docAssessAttempts.length === 0 ? (
                    <p className="text-xs text-slate-400">No learner attempts submitted yet.</p>
                  ) : !selectedLearnerHistory ? (
                    docAssessAttempts.map((att) => (
                      <div key={att.id} className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <strong className="text-white">{att.learnerName}</strong>{' '}
                            <span className="text-slate-400">
                              ({att.learnerEmail} · {att.learnerRole})
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={historyLoading}
                              onClick={() => loadLearnerDocumentHistory(att.userId)}
                              className="px-2 py-0.5 rounded bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-500/40 text-[10px] font-semibold text-indigo-300 cursor-pointer"
                            >
                              {historyLoading ? 'Loading...' : 'Chronological History'}
                            </button>
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                att.passed
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-rose-500/20 text-rose-300'
                              }`}
                            >
                              {att.passed ? 'PASSED' : 'FAILED'} • {att.correctCount}/{att.totalQuestions} ({Math.round(att.scorePercentage)}%)
                            </span>
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          v{att.contentVersion} · Attempt #{att.attemptNumber}
                          {att.unlockedByCycleNumber ? ` (Retake via Cycle #${att.unlockedByCycleNumber})` : ''} ·{' '}
                          {new Date(att.submittedAt).toLocaleString()}
                        </div>
                        <div className="space-y-1 pt-1 border-t border-slate-800/80">
                          {att.answers.map((a, ai) => (
                            <div key={ai} className="text-[11px] text-slate-300">
                              <span className="text-slate-400">Q{ai + 1}:</span>{' '}
                              <span className={a.isCorrect ? 'text-emerald-300' : 'text-rose-300'}>
                                {a.selectedOptionText || a.selectedOptionId}
                              </span>{' '}
                              {!a.isCorrect && (
                                <span className="text-slate-400">
                                  (Correct: {a.correctOptionText})
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  ) : null}
                </div>
              )}
            </div>

            {docAssessTab !== 'results' && (
              <div className="px-5 py-3 border-t border-slate-800 flex flex-wrap justify-between gap-2">
                <button
                  type="button"
                  disabled={docAssessSaving || docAssessLoading}
                  onClick={handleToggleDocAssessmentPublish}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs text-slate-200 font-semibold cursor-pointer"
                >
                  {docAssessPublished ? 'Unpublish' : 'Publish'}
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={docAssessSaving || docAssessLoading}
                    onClick={() => handleSaveDocAssessment(false)}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs text-white font-semibold cursor-pointer"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={docAssessSaving || docAssessLoading}
                    onClick={() => handleSaveDocAssessment(true)}
                    className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-xs text-white font-bold cursor-pointer"
                  >
                    Save & Publish
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Attach / Edit Lesson Material Modal */}
      {showMaterialModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">
              {editingMaterialId ? 'Edit Lesson Material' : 'Attach Lesson Material'}
            </h3>
            <p className="text-xs text-slate-400 mb-3">Lesson: {matTargetLessonTitle}</p>

            {matModalError && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-700/60 text-rose-200 text-xs">
                {matModalError}
              </div>
            )}

            <form onSubmit={handleSaveLessonMaterial} className="space-y-3">
              {!editingMaterialId && (
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setMatUploadMode('file');
                      setMatModalError(null);
                    }}
                    className={`py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                      matUploadMode === 'file' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Direct File Upload
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMatUploadMode('url');
                      setMatModalError(null);
                    }}
                    className={`py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                      matUploadMode === 'url' ? 'bg-teal-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    External URL
                  </button>
                </div>
              )}

              {!editingMaterialId && matUploadMode === 'url' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Material Type *</label>
                  <select
                    value={matType}
                    onChange={(e) => setMatType(e.target.value as 'document' | 'video' | 'link')}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                  >
                    <option value="document">Document (PDF / Reading)</option>
                    <option value="link">External Link</option>
                    <option value="video">Supplementary Video</option>
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={matTitle}
                  onChange={(e) => setMatTitle(e.target.value)}
                  placeholder="e.g., Casework Assessment Worksheet"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                />
              </div>

              {!editingMaterialId && matUploadMode === 'file' ? (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-300">
                    Choose File * (.pdf, .doc, .docx, .ppt, .pptx)
                  </label>
                  <label className="flex flex-col items-center justify-center gap-1 px-4 py-3 rounded-xl bg-slate-950 border border-dashed border-slate-700 hover:border-teal-500/70 cursor-pointer text-center">
                    <span className="text-xs font-semibold text-teal-300">
                      {matSelectedFile ? 'Change Selected File' : 'Click to Choose File'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.ppt,.pptx"
                      className="hidden"
                      onChange={(e) => {
                        setMatSelectedFile(e.target.files?.[0] || null);
                        setMatModalError(null);
                      }}
                    />
                  </label>
                  {matSelectedFile && (
                    <div className="px-3 py-1.5 rounded-lg bg-slate-950 border border-teal-800/60 flex items-center justify-between text-[11px] text-teal-300">
                      <span className="truncate">{matSelectedFile.name}</span>
                      <span className="font-mono text-slate-400 ml-2 shrink-0">
                        {(matSelectedFile.size / 1024).toFixed(1)} KB
                      </span>
                    </div>
                  )}
                  {matUploading && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-teal-300">
                        <span>Uploading...</span>
                        <span>{matUploadProgress}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-teal-500 transition-all"
                          style={{ width: `${matUploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Resource URL</label>
                  <input
                    type="text"
                    value={matUrl}
                    onChange={(e) => setMatUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Required Reading Override (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={matRequiredReadingMinutes}
                    onChange={(e) => setMatRequiredReadingMinutes(e.target.value)}
                    placeholder="Inherit course default"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">File Type</label>
                  <input
                    type="text"
                    value={matFileType}
                    onChange={(e) => setMatFileType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
              </div>
              {editingMaterialId && (
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Replace Document File (optional — increments content version)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx"
                    onChange={(e) => setMatSelectedFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-slate-800 file:text-teal-300"
                  />
                </div>
              )}
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={matPublished}
                  onChange={(e) => setMatPublished(e.target.checked)}
                />
                <span>Published</span>
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={matDesc}
                  onChange={(e) => setMatDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={matUploading}
                  onClick={() => setShowMaterialModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={matUploading}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-xs text-white font-bold cursor-pointer"
                >
                  {matUploading
                    ? 'Uploading...'
                    : editingMaterialId
                      ? 'Save Material'
                      : matUploadMode === 'file'
                        ? 'Upload Material'
                        : 'Attach Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}



      {/* Add / Edit Module Modal */}
      {showModuleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">
              {editingModuleId ? 'Edit Course Module' : 'Add Course Module'}
            </h3>
            <p className="text-xs text-slate-400 mb-4">{selectedCourse?.title}</p>
            <form onSubmit={handleSaveModule} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Module Title *</label>
                <input
                  type="text"
                  required
                  value={moduleTitle}
                  onChange={(e) => setModuleTitle(e.target.value)}
                  placeholder="e.g., Module 1: Foundations & Assessment"
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={moduleDescription}
                  onChange={(e) => setModuleDescription(e.target.value)}
                  placeholder="Optional module overview..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Est. Minutes</label>
                  <input
                    type="number"
                    min={0}
                    value={moduleEstimatedMinutes}
                    onChange={(e) => setModuleEstimatedMinutes(e.target.value)}
                    placeholder="e.g., 60"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={modulePublished}
                    onChange={(e) => setModulePublished(e.target.checked)}
                  />
                  <span>Published</span>
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModuleModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-bold cursor-pointer"
                >
                  {editingModuleId ? 'Save Module' : 'Create Module'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}



      {/* Add Course Modal */}
      {showAddCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">Create Community Course</h3>
            <p className="text-xs text-slate-400 mb-4">Visible on Normal User Courses Portal</p>

            <form onSubmit={handleCreateCourse} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Course Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Cognitive Behavioural Therapy in Crisis"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  >
                    <option value="Clinical Psychology">Clinical Psychology</option>
                    <option value="Counselling Techniques">Counselling Techniques</option>
                    <option value="Social Work">Social Work</option>
                    <option value="Rehabilitation">Rehabilitation</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Language</label>
                  <input
                    type="text"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Estimated Hours</label>
                  <input
                    type="number"
                    value={hours}
                    onChange={(e) => setHours(parseInt(e.target.value, 10) || 10)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Default Doc Reading (min, optional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={defaultDocReadingMinutes}
                    onChange={(e) => setDefaultDocReadingMinutes(e.target.value)}
                    placeholder="e.g. 15"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Difficulty Level</label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value as Course['level'])}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Instructor Name</label>
                  <input
                    type="text"
                    value={instructorName}
                    onChange={(e) => setInstructorName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Instructor Designation</label>
                  <input
                    type="text"
                    value={instructorTitle}
                    onChange={(e) => setInstructorTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Course Fee (₹ INR)</label>
                <input
                  type="number"
                  disabled={isFree}
                  value={price}
                  onChange={(e) => setPrice(parseInt(e.target.value, 10) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500 disabled:opacity-50"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="freeCheck"
                  checked={isFree}
                  onChange={(e) => setIsFree(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-amber-500"
                />
                <label htmlFor="freeCheck" className="text-slate-300 cursor-pointer">
                  Offer as Free Community Workshop Course
                </label>
              </div>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddCourse(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold"
                >
                  Publish Course
                </button>
              </div>
            </form>
          </div>
        </div>
      )}



      {/* Add / Edit Lesson Modal */}
      {showLessonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">
              {editingLessonId ? 'Edit Lesson' : 'Add Lesson'}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Configure lesson content, sequence order, and publication status
            </p>

            <form onSubmit={handleSaveLesson} className="space-y-3 text-xs">
              {!editingLessonId && (
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Target Module *</label>
                  <select
                    value={targetModuleId}
                    onChange={(e) => setTargetModuleId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-indigo-500"
                  >
                    {modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        Module {m.order}: {m.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Lesson Type *</label>
                  <select
                    value={lessonType}
                    onChange={(e) => setLessonType(e.target.value as LessonType)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-indigo-500"
                  >
                    <option value="video">Video</option>
                    <option value="document">Document</option>
                    <option value="text">Text</option>
                    <option value="external_resource">External Resource</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Sequence Order</label>
                  <input
                    type="number"
                    min={1}
                    disabled={Boolean(editingLessonId)}
                    value={lessonSequenceOrder}
                    onChange={(e) => setLessonSequenceOrder(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-indigo-500 disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Lesson Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Clinical Demonstration: Cognitive Distortions"
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Description / Instructions</label>
                <textarea
                  rows={2}
                  placeholder="Brief overview or study instructions for learners..."
                  value={lessonDescription}
                  onChange={(e) => setLessonDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-indigo-500"
                />
              </div>

              {lessonType === 'video' && (
                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Video Provider</label>
                      <select
                        value={lessonVideoProvider}
                        onChange={(e) =>
                          setLessonVideoProvider(
                            e.target.value as 'local' | 'bunny' | 'youtube' | 'html5',
                          )
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                      >
                        <option value="local">Local Video Storage (Development)</option>
                        <option value="bunny">Bunny Stream (Requires Credentials)</option>
                        <option value="youtube">YouTube</option>
                        <option value="html5">HTML5 / Direct URL</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Duration ({useBackend ? 'Seconds' : 'Minutes'})</label>
                      <input
                        type="number"
                        min={1}
                        max={useBackend ? undefined : 300}
                        value={lessonDuration}
                        onChange={(e) => setLessonDuration(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                      />
                    </div>
                  </div>
                  {lessonVideoProvider === 'bunny' && (
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">
                        Bunny Stream Video ID *
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. bvy_cbt_1080p_984"
                        value={bunnyId}
                        onChange={(e) => setBunnyId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono"
                      />
                    </div>
                  )}
                  {lessonVideoProvider === 'local' && <SeekSetting value={allowSeek} onChange={setAllowSeek} />}
                  {lessonVideoProvider === 'local' && (
                    <div className="p-2.5 rounded-xl bg-indigo-950/30 border border-indigo-700/40 text-[11px] text-indigo-200">
                      Save the lesson first, then use <strong>Upload Video</strong> on the lesson row to attach an MP4/WebM/Ogg file to local storage.
                    </div>
                  )}
                  {(lessonVideoProvider === 'youtube' || lessonVideoProvider === 'html5') && (
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Video URL</label>
                      <input
                        type="text"
                        placeholder="https://..."
                        value={lessonResourceUrl}
                        onChange={(e) => setLessonResourceUrl(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono"
                      />
                    </div>
                  )}
                </div>
              )}

              {lessonType === 'document' && (
                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                  <label className="block font-semibold text-slate-300">
                    Document URL (Optional — you can also attach files/materials below)
                  </label>
                  <input
                    type="text"
                    placeholder="https://..."
                    value={lessonResourceUrl}
                    onChange={(e) => setLessonResourceUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono"
                  />
                </div>
              )}

              {lessonType === 'text' && (
                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                  <label className="block font-semibold text-slate-300">Lesson Content *</label>
                  <textarea
                    rows={5}
                    placeholder="Enter the full reading / text lesson content..."
                    value={lessonContentText}
                    onChange={(e) => setLessonContentText(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white outline-none focus:border-indigo-500"
                  />
                </div>
              )}

              {lessonType === 'external_resource' && (
                <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                  <label className="block font-semibold text-slate-300">External Resource URL *</label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={lessonResourceUrl}
                    onChange={(e) => setLessonResourceUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono"
                  />
                </div>
              )}

              <label className="flex items-center gap-2 text-xs text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lessonPublished}
                  onChange={(e) => setLessonPublished(e.target.checked)}
                />
                <span>Published (visible to enrolled learners when module and course are published)</span>
              </label>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowLessonModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
                >
                  {editingLessonId ? 'Save Lesson' : 'Create Lesson'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


    </div>
  );
};
