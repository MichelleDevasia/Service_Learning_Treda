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
} from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';
import { adminDataService } from '../../services/adminDataService';
import type { Course } from '../../types/admin';

interface BackendCategory {
  id: string;
  name: string;
  slug: string;
}

interface BackendCourseListItem {
  id: string;
  categoryId: string;
  categoryName: string;
  title: string;
  slug: string;
  language: string;
  estimatedHours: number;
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
  contentText?: string | null;
  resourceUrl?: string | null;
  videoProvider?: 'bunny' | 'youtube' | 'html5' | null;
  bunnyVideoId?: string | null;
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
  contentText: string;
  resourceUrl: string;
  videoProvider: 'bunny' | 'youtube' | 'html5';
  bunnyVideoId: string;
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
  const [lessonVideoProvider, setLessonVideoProvider] = useState<'bunny' | 'youtube' | 'html5'>('bunny');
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
      const detail = await adminAuthService.request<BackendCourseDetail>(
        `/api/v1/admin/courses/${courseId}`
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
          durationMinutes: l.durationSeconds ? Math.max(1, Math.round(l.durationSeconds / 60)) : 0,
          contentText: l.contentText || '',
          resourceUrl: l.resourceUrl || '',
          videoProvider: l.videoProvider || 'bunny',
          bunnyVideoId: l.bunnyVideoId || '',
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
    setLessonDuration(25);
    setLessonContentText('');
    setLessonResourceUrl('');
    setLessonVideoProvider('bunny');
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
    setLessonDuration(les.durationMinutes || 15);
    setLessonContentText(les.contentText || '');
    setLessonResourceUrl(les.resourceUrl || '');
    setLessonVideoProvider(les.videoProvider || 'bunny');
    setBunnyId(les.bunnyVideoId || '');
    setLessonVideoResolution(les.resolution || '1080p Full HD');
    setLessonIsTranscoded(les.isTranscoded);
    setShowLessonModal(true);
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetModuleId || lessonTitle.trim().length < 2) return;

    if (useBackend) {
      setApiError(null);
      setApiSuccess(null);

      if (lessonType === 'video' && lessonVideoProvider === 'bunny' && !bunnyId.trim() && !lessonResourceUrl.trim()) {
        setApiError('Enter a Bunny Stream Video ID or Video URL for a video lesson.');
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
        durationSeconds: lessonDuration > 0 ? lessonDuration * 60 : undefined,
        isPublished: lessonPublished,
      };
      if (!editingLessonId && seq && Number.isFinite(seq) && seq >= 1) {
        payload.sequenceOrder = seq;
      }
      if (lessonType === 'video') {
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
    setShowMaterialModal(true);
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
                    <span>Link Bunny Stream Video</span>
                  </button>
                </div>
              </div>

              {/* Bunny Stream Integration Notice */}
              <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-800/40 text-xs text-indigo-200/90 flex items-start gap-2.5">
                <Video className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong className="text-indigo-300">Bunny Stream Infrastructure:</strong> Video lessons utilize secure tokenized HLS streaming with automated transcoding. Videos play with low latency on the Normal User Dashboard.
                </div>
              </div>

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
                                                  {les.bunnyVideoId ? `Bunny: ${les.bunnyVideoId}` : les.videoProvider}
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
                                              </div>
                                              <div className="flex items-center gap-2 shrink-0">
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
                  <label className="block text-xs font-semibold text-slate-300 mb-1">File Type</label>
                  <input
                    type="text"
                    value={matFileType}
                    onChange={(e) => setMatFileType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={matPublished}
                    onChange={(e) => setMatPublished(e.target.checked)}
                  />
                  <span>Published</span>
                </label>
              </div>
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
                          setLessonVideoProvider(e.target.value as 'bunny' | 'youtube' | 'html5')
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                      >
                        <option value="bunny">Bunny Stream</option>
                        <option value="youtube">YouTube</option>
                        <option value="html5">HTML5 / Direct URL</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">Duration (Minutes)</label>
                      <input
                        type="number"
                        min={1}
                        max={300}
                        value={lessonDuration}
                        onChange={(e) => setLessonDuration(parseInt(e.target.value, 10) || 15)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-300 mb-1">
                      Bunny Stream Video ID {lessonVideoProvider === 'bunny' ? '*' : '(Optional)'}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. bvy_cbt_1080p_984"
                      value={bunnyId}
                      onChange={(e) => setBunnyId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white font-mono"
                    />
                  </div>
                  {lessonVideoProvider !== 'bunny' && (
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
