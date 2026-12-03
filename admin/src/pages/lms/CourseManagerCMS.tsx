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
} from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';
import { adminDataService } from '../../services/adminDataService';
import type { Course, CourseModule } from '../../types/admin';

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

interface BackendCourseDetail extends BackendCourseListItem {
  instructors: BackendInstructor[];
  modules: Array<{
    id: string;
    courseId: string;
    title: string;
    sequenceOrder: number;
    lessons: Array<{
      id: string;
      title: string;
      durationSeconds?: number | null;
      bunnyVideoId?: string | null;
      videoResolution?: string | null;
      isTranscoded: boolean;
      materials: BackendLessonMaterial[];
    }>;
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
  const [modules, setModules] = useState<CourseModule[]>(() =>
    useBackend
      ? []
      : adminDataService.getCourses()[0]
        ? adminDataService.getCourseModules(adminDataService.getCourses()[0].id)
        : []
  );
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

  // New Module Modal
  const [showAddModule, setShowAddModule] = useState(false);
  const [moduleTitle, setModuleTitle] = useState('');

  // New Lesson / Bunny Stream Video Modal
  const [showAddVideo, setShowAddVideo] = useState(false);
  const [videoTitle, setVideoTitle] = useState('');
  const [bunnyId, setBunnyId] = useState('');
  const [duration, setDuration] = useState(25);
  const [targetModuleId, setTargetModuleId] = useState('');

  // Assign Instructor Modal
  const [showAssignInstructor, setShowAssignInstructor] = useState(false);
  const [instDisplayName, setInstDisplayName] = useState('');
  const [instDesignation, setInstDesignation] = useState('');
  const [instOrg, setInstOrg] = useState('TREDA Research Association');
  const [instPrimary, setInstPrimary] = useState(false);

  // Add Lesson Material Modal
  const [showAddMaterial, setShowAddMaterial] = useState(false);
  const [matTargetLessonId, setMatTargetLessonId] = useState('');
  const [matTargetLessonTitle, setMatTargetLessonTitle] = useState('');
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
      setModules(
        detail.modules.map((m) => ({
          id: m.id,
          courseId: m.courseId,
          title: m.title,
          order: m.sequenceOrder,
          lessons: m.lessons.map((l) => ({
            id: l.id,
            title: l.title,
            durationMinutes: l.durationSeconds ? Math.max(1, Math.round(l.durationSeconds / 60)) : 0,
            bunnyVideoId: l.bunnyVideoId || 'unlinked',
            resolution: l.videoResolution || '1080p Full HD',
            isTranscoded: l.isTranscoded,
          })),
        }))
      );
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

  const handleSelectCourse = async (course: Course) => {
    setSelectedCourse(course);
    if (useBackend) {
      setApiError(null);
      await loadBackendCourseDetail(course.id);
      return;
    }
    setModules(adminDataService.getCourseModules(course.id));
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
      setModules(adminDataService.getCourseModules(updated[0].id));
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

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useBackend || !selectedCourse || !moduleTitle.trim()) return;
    setApiError(null);
    try {
      await adminAuthService.request(`/api/v1/admin/courses/${selectedCourse.id}/modules`, {
        method: 'POST',
        body: JSON.stringify({ title: moduleTitle.trim() }),
      });
      setModuleTitle('');
      setShowAddModule(false);
      await loadBackendCourseDetail(selectedCourse.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to create module.');
    }
  };

  const handleAddVideoLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetModuleId || !videoTitle || !bunnyId) return;

    if (useBackend) {
      setApiError(null);
      try {
        await adminAuthService.request(`/api/v1/admin/courses/modules/${targetModuleId}/lessons`, {
          method: 'POST',
          body: JSON.stringify({
            title: videoTitle.trim(),
            lessonType: 'video',
            durationSeconds: duration * 60,
            videoProvider: 'bunny',
            bunnyVideoId: bunnyId.trim(),
            videoResolution: '1080p Full HD',
            isTranscoded: true,
          }),
        });
        setShowAddVideo(false);
        setVideoTitle('');
        setBunnyId('');
        if (selectedCourse) {
          await loadBackendCourseDetail(selectedCourse.id);
        }
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to add video lesson.');
      }
      return;
    }

    adminDataService.addLesson(targetModuleId, {
      title: videoTitle,
      durationMinutes: duration,
      bunnyVideoId: bunnyId,
      resolution: '1080p Full HD',
      isTranscoded: true,
    });

    if (selectedCourse) {
      setModules(adminDataService.getCourseModules(selectedCourse.id));
    }
    setShowAddVideo(false);
    setVideoTitle('');
    setBunnyId('');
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

  const handleCreateLessonMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useBackend || !matTargetLessonId) return;
    if (matTitle.trim().length < 2) {
      setApiError('Material title must be at least 2 characters.');
      return;
    }
    setApiError(null);
    setApiSuccess(null);
    try {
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
      setShowAddMaterial(false);
      setMatTitle('');
      setMatDesc('');
      setMatUrl('');
      setApiSuccess('Learning material attached to lesson.');
      if (selectedCourse) {
        await loadBackendCourseDetail(selectedCourse.id);
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to attach lesson material.');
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
                        onClick={() => setShowAddModule(true)}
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
                        setTargetModuleId(modules[0].id);
                        setShowAddVideo(true);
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
                  modules.map((mod) => (
                    <div
                      key={mod.id}
                      className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-indigo-600/20 text-indigo-400 text-[10px] font-bold flex items-center justify-center">
                            {mod.order}
                          </span>
                          <span className="text-xs font-bold text-white">{mod.title}</span>
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {mod.lessons.length} Video Lessons
                        </span>
                      </div>

                      {/* Video Lessons Table in this Module */}
                      <div className="space-y-2 pl-6">
                        {mod.lessons.map((les) => {
                          const mats = lessonMaterials[les.id] || [];
                          return (
                            <div
                              key={les.id}
                              className="p-2.5 rounded-xl bg-slate-900 border border-slate-800/80 space-y-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5">
                                  <Video className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                                  <div>
                                    <div className="text-slate-200 font-medium">{les.title}</div>
                                    <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                                      <span className="font-mono text-indigo-300">ID: {les.bunnyVideoId}</span>
                                      <span>•</span>
                                      <span>{les.resolution}</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    <span>{les.durationMinutes}m</span>
                                  </span>
                                  {useBackend && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setMatTargetLessonId(les.id);
                                        setMatTargetLessonTitle(les.title);
                                        setShowAddMaterial(true);
                                      }}
                                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-teal-300 cursor-pointer flex items-center gap-1"
                                    >
                                      <FileText className="w-3 h-3" />
                                      <span>+ Material</span>
                                    </button>
                                  )}
                                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-800/40">
                                    Transcoded
                                  </span>
                                </div>
                              </div>

                              {useBackend && mats.length > 0 && (
                                <div className="pl-5 pt-1.5 border-t border-slate-800/70 space-y-1">
                                  {mats.map((mat) => (
                                    <div
                                      key={mat.id}
                                      className="flex items-center justify-between gap-2 text-[11px] text-slate-300 bg-slate-950/70 px-2.5 py-1.5 rounded-lg"
                                    >
                                      <div className="truncate">
                                        <span className="font-mono text-[10px] text-teal-400 mr-1.5">
                                          [{mat.materialType.toUpperCase()}]
                                        </span>
                                        <span>{mat.title}</span>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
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
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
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

      {/* Attach Lesson Material Modal */}
      {showAddMaterial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">Attach Lesson Material</h3>
            <p className="text-xs text-slate-400 mb-4">Lesson: {matTargetLessonTitle}</p>
            <form onSubmit={handleCreateLessonMaterial} className="space-y-3">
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
                  onClick={() => setShowAddMaterial(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-xs text-white font-bold cursor-pointer"
                >
                  Attach Material
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Module Modal */}
      {showAddModule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">Add Course Module</h3>
            <p className="text-xs text-slate-400 mb-4">Add an ordered module to {selectedCourse?.title}</p>
            <form onSubmit={handleCreateModule} className="space-y-4">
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
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModule(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-bold cursor-pointer"
                >
                  Create Module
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

      {/* Add Video Lesson Modal */}
      {showAddVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">Link Bunny Stream Video</h3>
            <p className="text-xs text-slate-400 mb-4">Attach video lesson to module</p>

            <form onSubmit={handleAddVideoLesson} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Select Target Module *</label>
                <select
                  value={targetModuleId}
                  onChange={(e) => setTargetModuleId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                >
                  {modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      Module {m.order}: {m.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Video Lesson Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Clinical Demonstration: Cognitive Distortions"
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Bunny Stream Video ID *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. bvy_cbt_1080p_984"
                  value={bunnyId}
                  onChange={(e) => setBunnyId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Duration (Minutes)</label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={duration}
                  onChange={(e) => setDuration(parseInt(e.target.value, 10) || 15)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddVideo(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold"
                >
                  Link Video
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
