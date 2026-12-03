import React, { useCallback, useEffect, useState } from 'react';
import {
  GraduationCap,
  PlusCircle,
  FolderOpen,
  Trash2,
  BookOpen,
  Folder,
  UploadCloud,
  FileText,
  Video,
  FileCheck2,
  AlertTriangle,
} from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';
import { adminDataService } from '../../services/adminDataService';
import type { AcademicSubject, SubjectResource } from '../../types/admin';

interface BackendProgramme {
  id: string;
  code: string;
  name: string;
  totalSemesters: number;
}

interface BackendSemester {
  id: string;
  programmeId: string;
  semesterNumber: number;
  name: string;
}

export const AcademicProgramsCMS: React.FC = () => {
  const useBackend = adminAuthService.isBackendConfigured();

  const [programmes, setProgrammes] = useState<BackendProgramme[]>([]);
  const [selectedProgrammeId, setSelectedProgrammeId] = useState<string>('');
  const [semesters, setSemesters] = useState<BackendSemester[]>([]);
  const [selectedSemester, setSelectedSemester] = useState<number>(1);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');
  const [apiError, setApiError] = useState<string | null>(null);

  const [subjects, setSubjects] = useState<AcademicSubject[]>(() =>
    useBackend ? [] : adminDataService.getSubjects(2)
  );
  const [activeSubject, setActiveSubject] = useState<AcademicSubject | null>(() =>
    useBackend ? null : adminDataService.getSubjects(2)[0] || null
  );
  const [activeFolder, setActiveFolder] = useState<SubjectResource['folderType']>('videos');
  const [resources, setResources] = useState<SubjectResource[]>(() =>
    useBackend
      ? []
      : adminDataService.getSubjects(2)[0]
        ? adminDataService.getSubjectResources(adminDataService.getSubjects(2)[0].id)
        : []
  );

  // Modal State for New Subject
  const [showAddSubjectModal, setShowAddSubjectModal] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newFaculty, setNewFaculty] = useState('');
  const [newCredits, setNewCredits] = useState(4);
  const [newHours, setNewHours] = useState(60);

  // Modal State for New Resource
  const [showAddResourceModal, setShowAddResourceModal] = useState(false);
  const [resTitle, setResTitle] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resType, setResType] = useState('PDF Document');
  const [uploadMode, setUploadMode] = useState<'file' | 'url'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const openAddResourceModal = () => {
    setUploadError(null);
    setSelectedFile(null);
    setUploadProgress(0);
    setUploadMode(activeFolder === 'videos' ? 'url' : 'file');
    setResType(
      activeFolder === 'videos'
        ? 'Bunny Stream Video'
        : activeFolder === 'syllabus'
          ? 'Official Syllabus Document'
          : activeFolder === 'assignments'
            ? 'Fieldwork Rubric'
            : 'PDF Document'
    );
    setShowAddResourceModal(true);
  };

  const loadBackendMaterials = useCallback(async (subjectId: string) => {
    try {
      const mats = await adminAuthService.request<
        Array<{
          id: string;
          subjectId: string;
          materialType: string;
          folder?: string | null;
          title: string;
          description?: string | null;
          fileUrl?: string | null;
          fileType?: string | null;
          fileSize?: string | null;
          originalFilename?: string | null;
          createdAt: string;
        }>
      >(`/api/v1/admin/academic/subjects/${subjectId}/materials`);

      const validFolders = new Set<SubjectResource['folderType']>([
        'videos',
        'assignments',
        'resources',
        'syllabus',
        'submissions',
      ]);

      const toFolderType = (mt: string, folder?: string | null): SubjectResource['folderType'] => {
        if (folder && validFolders.has(folder as SubjectResource['folderType'])) {
          return folder as SubjectResource['folderType'];
        }
        if (mt === 'video') return 'videos';
        if (mt === 'syllabus') return 'syllabus';
        return 'resources';
      };

      setResources(
        mats.map((m) => ({
          id: m.id,
          subjectId: m.subjectId,
          folderType: toFolderType(m.materialType, m.folder),
          title: m.title,
          description: m.description || '',
          url: m.fileUrl || '#',
          fileType: m.fileType || m.materialType.toUpperCase(),
          dateAdded: m.createdAt.slice(0, 10),
          meta: [m.originalFilename, m.fileSize].filter(Boolean).join(' • ') || undefined,
        }))
      );
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to load learning materials.');
      setResources([]);
    }
  }, []);

  const loadBackendSemesterSubjects = useCallback(
    async (semId: string, progId: string, semNum: number) => {
      try {
        setApiError(null);
        const [mappings, allSubjects] = await Promise.all([
          adminAuthService.request<Array<{ subjectId: string }>>(
            `/api/v1/admin/academic/semesters/${semId}/subjects`
          ),
          adminAuthService.request<
            Array<{
              id: string;
              code: string;
              name: string;
              credits: number;
              hours: number;
              facultyName?: string | null;
              mindMapTopics: string[];
            }>
          >('/api/v1/admin/academic/subjects'),
        ]);

        const mappedIds = new Set(mappings.map((m) => m.subjectId));
        const semSubjects: AcademicSubject[] = allSubjects
          .filter((s) => mappedIds.has(s.id))
          .map((s) => ({
            id: s.id,
            programId: progId,
            semester: semNum,
            code: s.code,
            name: s.name,
            credits: s.credits,
            faculty: s.facultyName || 'TREDA Faculty',
            hours: s.hours,
            mindMapTopics: s.mindMapTopics || [],
          }));

        setSubjects(semSubjects);
        const first = semSubjects[0] || null;
        setActiveSubject(first);
        if (first) {
          await loadBackendMaterials(first.id);
        } else {
          setResources([]);
        }
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to load semester subjects.');
        setSubjects([]);
        setActiveSubject(null);
        setResources([]);
      }
    },
    [loadBackendMaterials]
  );

  useEffect(() => {
    if (!useBackend) return;
    let mounted = true;
    adminAuthService
      .request<BackendProgramme[]>('/api/v1/admin/academic/programmes')
      .then(async (progs) => {
        if (!mounted) return;
        setProgrammes(progs);
        const firstProg = progs[0];
        if (!firstProg) {
          setSemesters([]);
          setSubjects([]);
          setActiveSubject(null);
          return;
        }
        setSelectedProgrammeId(firstProg.id);
        const sems = await adminAuthService.request<BackendSemester[]>(
          `/api/v1/admin/academic/programmes/${firstProg.id}/semesters`
        );
        if (!mounted) return;
        setSemesters(sems);
        const firstSem = sems[0];
        if (firstSem) {
          setSelectedSemester(firstSem.semesterNumber);
          setSelectedSemesterId(firstSem.id);
          await loadBackendSemesterSubjects(firstSem.id, firstProg.id, firstSem.semesterNumber);
        }
      })
      .catch((err) => {
        if (!mounted) return;
        setApiError(err instanceof Error ? err.message : 'Failed to load academic programmes.');
      });
    return () => {
      mounted = false;
    };
  }, [useBackend, loadBackendSemesterSubjects]);

  const handleSemesterChange = async (sem: number, semId?: string) => {
    setSelectedSemester(sem);
    if (useBackend) {
      const targetId = semId || semesters.find((s) => s.semesterNumber === sem)?.id || '';
      setSelectedSemesterId(targetId);
      if (targetId && selectedProgrammeId) {
        await loadBackendSemesterSubjects(targetId, selectedProgrammeId, sem);
      } else {
        setSubjects([]);
        setActiveSubject(null);
        setResources([]);
      }
      return;
    }
    const semSubjects = adminDataService.getSubjects(sem);
    setSubjects(semSubjects);
    setActiveSubject(semSubjects[0] || null);
    if (semSubjects[0]) {
      setResources(adminDataService.getSubjectResources(semSubjects[0].id));
    } else {
      setResources([]);
    }
  };

  const handleSelectSubject = async (subject: AcademicSubject) => {
    setActiveSubject(subject);
    if (useBackend) {
      await loadBackendMaterials(subject.id);
      return;
    }
    setResources(adminDataService.getSubjectResources(subject.id));
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode || !newName || !newFaculty) return;
    setApiError(null);

    if (useBackend) {
      if (!selectedSemesterId) {
        setApiError('Select or configure an active programme semester before adding a subject.');
        return;
      }
      try {
        const created = await adminAuthService.request<{ id: string }>('/api/v1/admin/academic/subjects', {
          method: 'POST',
          body: JSON.stringify({
            code: newCode,
            name: newName,
            facultyName: newFaculty,
            credits: newCredits,
            hours: newHours,
            mindMapTopics: ['Unit 1 Overview', 'Unit 2 Core Foundations', 'Practical Fieldwork Application'],
          }),
        });
        await adminAuthService.request(`/api/v1/admin/academic/semesters/${selectedSemesterId}/subjects`, {
          method: 'POST',
          body: JSON.stringify({ subjectId: created.id }),
        });
        await loadBackendSemesterSubjects(selectedSemesterId, selectedProgrammeId, selectedSemester);
        setShowAddSubjectModal(false);
        setNewCode('');
        setNewName('');
        setNewFaculty('');
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to create academic subject.');
      }
      return;
    }

    const created = adminDataService.addSubject({
      programId: 'prog_msw',
      semester: selectedSemester,
      code: newCode,
      name: newName,
      faculty: newFaculty,
      credits: newCredits,
      hours: newHours,
      mindMapTopics: ['Unit 1 Overview', 'Unit 2 Core Foundations', 'Practical Fieldwork Application'],
    });

    const updated = adminDataService.getSubjects(selectedSemester);
    setSubjects(updated);
    setActiveSubject(created);
    setResources([]);
    setShowAddSubjectModal(false);
    setNewCode('');
    setNewName('');
    setNewFaculty('');
  };

  const handleDeleteSubject = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this academic subject?')) return;
    setApiError(null);

    if (useBackend) {
      try {
        await adminAuthService.request(`/api/v1/admin/academic/subjects/${id}`, { method: 'DELETE' });
        if (selectedSemesterId && selectedProgrammeId) {
          await loadBackendSemesterSubjects(selectedSemesterId, selectedProgrammeId, selectedSemester);
        }
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to delete subject.');
      }
      return;
    }

    adminDataService.deleteSubject(id);
    const updated = adminDataService.getSubjects(selectedSemester);
    setSubjects(updated);
    setActiveSubject(updated[0] || null);
    if (updated[0]) {
      setResources(adminDataService.getSubjectResources(updated[0].id));
    } else {
      setResources([]);
    }
  };

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject || !resTitle.trim()) return;
    setApiError(null);
    setUploadError(null);
    setUploadSuccess(null);

    if (useBackend) {
      if (uploadMode === 'file') {
        if (!selectedFile) {
          setUploadError('Please choose a PDF, Word, or PowerPoint file to upload.');
          return;
        }
        setIsUploading(true);
        setUploadProgress(0);
        try {
          const formData = new FormData();
          formData.append('file', selectedFile);
          formData.append('title', resTitle.trim());
          formData.append('folder', activeFolder);
          if (resDesc.trim()) {
            formData.append('description', resDesc.trim());
          }
          if (resType) {
            formData.append('fileType', resType);
          }

          await adminAuthService.uploadFormData(
            `/api/v1/admin/academic/subjects/${activeSubject.id}/materials/upload`,
            formData,
            (pct) => setUploadProgress(pct)
          );
          await loadBackendMaterials(activeSubject.id);
          setShowAddResourceModal(false);
          setResTitle('');
          setResDesc('');
          setResUrl('');
          setSelectedFile(null);
          setUploadProgress(0);
          setUploadSuccess(`Uploaded "${selectedFile.name}" to ${activeFolder.toUpperCase()} folder.`);
        } catch (err) {
          setUploadError(err instanceof Error ? err.message : 'Failed to upload file.');
        } finally {
          setIsUploading(false);
        }
        return;
      }

      const materialType =
        activeFolder === 'videos' ? 'video' : activeFolder === 'syllabus' ? 'syllabus' : 'document';
      setIsUploading(true);
      try {
        await adminAuthService.request(`/api/v1/admin/academic/subjects/${activeSubject.id}/materials`, {
          method: 'POST',
          body: JSON.stringify({
            materialType,
            folder: activeFolder,
            title: resTitle.trim(),
            description: resDesc.trim() || undefined,
            fileUrl: resUrl.trim() || undefined,
            fileType: resType,
            videoProvider: materialType === 'video' ? 'youtube' : undefined,
          }),
        });
        await loadBackendMaterials(activeSubject.id);
        setShowAddResourceModal(false);
        setResTitle('');
        setResDesc('');
        setResUrl('');
        setUploadSuccess(`Attached "${resTitle.trim()}" to ${activeFolder.toUpperCase()} folder.`);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Failed to add learning material.');
      } finally {
        setIsUploading(false);
      }
      return;
    }

    adminDataService.addSubjectResource({
      subjectId: activeSubject.id,
      folderType: activeFolder,
      title: resTitle,
      description: resDesc,
      url: resUrl || '#',
      fileType: resType,
      meta: activeFolder === 'videos' ? 'Bunny Stream HLS' : 'Curricular Attachment',
    });

    setResources(adminDataService.getSubjectResources(activeSubject.id));
    setShowAddResourceModal(false);
    setResTitle('');
    setResDesc('');
    setResUrl('');
  };

  const handleDeleteResource = async (id: string) => {
    setApiError(null);
    if (useBackend) {
      try {
        await adminAuthService.request(`/api/v1/admin/academic/materials/${id}`, { method: 'DELETE' });
        if (activeSubject) {
          await loadBackendMaterials(activeSubject.id);
        }
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to delete learning material.');
      }
      return;
    }

    adminDataService.deleteSubjectResource(id);
    if (activeSubject) {
      setResources(adminDataService.getSubjectResources(activeSubject.id));
    }
  };

  const filteredResources = resources.filter((r) => r.folderType === activeFolder);

  return (
    <div className="space-y-6 text-left animate-in fade-in duration-200">
      {/* Module Header */}
      <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              Student LMS Engine
            </span>
            <span className="text-xs text-slate-400">
              Curriculum & Folder Management (Google Classroom Structure)
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-emerald-400" />
            <span>Academic Programs & Subject Curricula</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Configure Master of Social Work (MSW) and MSc programs, organize semester subjects, and populate the 5 folders for enrolled students.
          </p>
        </div>

        <button
          onClick={() => setShowAddSubjectModal(true)}
          className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Add New Subject</span>
        </button>
      </div>

      {/* Semester Switcher Tabs */}
      {apiError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{apiError}</span>
        </div>
      )}

      <div className="flex items-center gap-2 border-b border-slate-800 pb-3 overflow-x-auto">
        <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold mr-2 shrink-0">
          {useBackend
            ? `Program: ${programmes.find((p) => p.id === selectedProgrammeId)?.code || 'Not Configured'}`
            : 'Program: MSW (2025–2027)'}
        </span>
        {(useBackend
          ? semesters.map((s) => ({ num: s.semesterNumber, id: s.id, label: s.name }))
          : [1, 2, 3, 4].map((num) => ({ num, id: '', label: `Semester ${num}` }))
        ).map((sem) => (
          <button
            key={sem.id || sem.num}
            onClick={() => handleSemesterChange(sem.num, sem.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all shrink-0 ${
              selectedSemester === sem.num
                ? 'bg-emerald-600 text-white shadow-md'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            {sem.label}
          </button>
        ))}
      </div>

      {/* Two-Column Subject List & Folder Content Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Subjects List (4 cols) */}
        <div className="lg:col-span-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold px-1">
            <span>Subjects in Semester {selectedSemester} ({subjects.length})</span>
          </div>

          <div className="space-y-2">
            {subjects.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 bg-slate-900/60 rounded-2xl border border-slate-800">
                No subjects configured for Semester {selectedSemester} yet. Click "Add New Subject" above.
              </div>
            ) : (
              subjects.map((sub) => {
                const isSelected = activeSubject?.id === sub.id;
                return (
                  <div
                    key={sub.id}
                    onClick={() => handleSelectSubject(sub)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-800 border-amber-500/60 shadow-lg'
                        : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-950 text-emerald-400 border border-slate-800">
                        {sub.code}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSubject(sub.id);
                        }}
                        className="p-1 rounded text-slate-500 hover:text-rose-400 transition-colors"
                        title="Delete subject"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <h3 className="text-xs font-bold text-white mt-2 leading-snug">
                      {sub.name}
                    </h3>

                    <div className="text-[11px] text-slate-400 mt-1">
                      Faculty: {sub.faculty}
                    </div>

                    <div className="flex items-center gap-3 text-[10px] text-slate-500 mt-2 pt-2 border-t border-slate-800/80">
                      <span>{sub.credits} Credits</span>
                      <span>•</span>
                      <span>{sub.hours} Teaching Hours</span>
                      <span>•</span>
                      <span className="text-amber-400">5 Folders</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Active Subject 5-Folder Management (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {activeSubject ? (
            <div className="p-6 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-5">
              {/* Subject Detail Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-800 gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold font-mono text-emerald-400">{activeSubject.code}</span>
                    <span className="text-xs text-slate-500">• Semester {activeSubject.semester}</span>
                  </div>
                  <h2 className="text-lg font-bold text-white mt-0.5">{activeSubject.name}</h2>
                  <p className="text-xs text-slate-400">Instructor: {activeSubject.faculty}</p>
                </div>

                <button
                  onClick={openAddResourceModal}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>Upload into Folder</span>
                </button>
              </div>

              {uploadSuccess && (
                <div className="px-4 py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-700/60 text-emerald-200 text-xs flex items-center justify-between gap-2">
                  <span>{uploadSuccess}</span>
                  <button
                    type="button"
                    onClick={() => setUploadSuccess(null)}
                    className="text-emerald-300 hover:text-white font-semibold"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* 5 Folder Category Selector */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  { id: 'videos', label: '1. Videos', icon: <Video className="w-3.5 h-3.5" /> },
                  { id: 'assignments', label: '2. Assignments', icon: <FileCheck2 className="w-3.5 h-3.5" /> },
                  { id: 'resources', label: '3. Resources', icon: <FileText className="w-3.5 h-3.5" /> },
                  { id: 'syllabus', label: '4. Syllabus', icon: <BookOpen className="w-3.5 h-3.5" /> },
                  { id: 'submissions', label: '5. Submissions', icon: <FolderOpen className="w-3.5 h-3.5" /> },
                ].map((folder) => {
                  const isCur = activeFolder === folder.id;
                  const count = resources.filter((r) => r.folderType === folder.id).length;
                  return (
                    <button
                      key={folder.id}
                      onClick={() => setActiveFolder(folder.id as SubjectResource['folderType'])}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        isCur
                          ? 'bg-amber-500/10 border-amber-500/50 text-amber-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        {folder.icon}
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-800 text-slate-300">
                          {count}
                        </span>
                      </div>
                      <div className="text-xs font-semibold">{folder.label}</div>
                    </button>
                  );
                })}
              </div>

              {/* Folder Items Content Table */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="font-semibold uppercase tracking-wider text-[11px] text-slate-300">
                    Files in {activeFolder.toUpperCase()} ({filteredResources.length})
                  </span>
                  <span className="text-[11px] text-slate-500">Visible to Enrolled Students</span>
                </div>

                {filteredResources.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 bg-slate-950 rounded-2xl border border-slate-800/80">
                    <Folder className="w-8 h-8 text-slate-600 mx-auto mb-2 opacity-50" />
                    <div>No resources in this folder yet. Click "Upload into Folder" to attach learning material.</div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredResources.map((res) => (
                      <div
                        key={res.id}
                        className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 hover:border-slate-700 transition-colors flex items-start justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300">
                              {res.fileType}
                            </span>
                            <span className="text-xs font-bold text-white">{res.title}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1">{res.description}</p>
                          <div className="flex items-center gap-3 text-[10px] text-slate-500 mt-1">
                            <span>Added: {res.dateAdded}</span>
                            {res.meta && <span>• {res.meta}</span>}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteResource(res.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 transition-colors"
                          title="Remove resource"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Mind Map Topic Overview */}
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider block mb-2">
                  Chapter Mind Map Nodes (Interactive Tree for Student Dashboard)
                </span>
                <div className="flex flex-wrap gap-2">
                  {activeSubject.mindMapTopics.map((topic, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg text-xs bg-slate-900 border border-slate-700 text-slate-200"
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-12 text-center text-slate-500 bg-slate-900/60 rounded-3xl border border-slate-800">
              Select or create a subject to view its folder structure.
            </div>
          )}
        </div>
      </div>

      {/* Add Subject Modal */}
      {showAddSubjectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">Create Academic Subject</h3>
            <p className="text-xs text-slate-400 mb-4">
              Adding to Master of Social Work • Semester {selectedSemester}
            </p>

            <form onSubmit={handleCreateSubject} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Subject Code *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. MSW-203"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500 uppercase font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Subject Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Counseling & Therapeutic Interventions"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Faculty In-Charge *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. Joseph Kurian, Ph.D."
                  value={newFaculty}
                  onChange={(e) => setNewFaculty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Credits</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={newCredits}
                    onChange={(e) => setNewCredits(parseInt(e.target.value, 10) || 4)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Hours</label>
                  <input
                    type="number"
                    min={10}
                    max={120}
                    value={newHours}
                    onChange={(e) => setNewHours(parseInt(e.target.value, 10) || 60)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddSubjectModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold"
                >
                  Create Subject
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Resource Modal */}
      {showAddResourceModal && activeSubject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">Upload to {activeFolder.toUpperCase()} Folder</h3>
            <p className="text-xs text-slate-400 mb-4">{activeSubject.code}: {activeSubject.name}</p>

            {uploadError && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-700/60 text-rose-200 text-xs">
                {uploadError}
              </div>
            )}

            <form onSubmit={handleAddResource} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setUploadMode('file');
                    setUploadError(null);
                  }}
                  className={`py-1.5 rounded-lg font-semibold transition-colors ${
                    uploadMode === 'file'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Direct File Upload
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUploadMode('url');
                    setUploadError(null);
                  }}
                  className={`py-1.5 rounded-lg font-semibold transition-colors ${
                    uploadMode === 'url'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  External URL
                </button>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Resource Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Unit 2 Clinical Lecture Notes"
                  value={resTitle}
                  onChange={(e) => setResTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Description / Instructions</label>
                <textarea
                  rows={2}
                  placeholder="Notes for student study..."
                  value={resDesc}
                  onChange={(e) => setResDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Resource Type</label>
                <select
                  value={resType}
                  onChange={(e) => setResType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                >
                  <option value="PDF Document">PDF Document (Course Notes / Study Guide)</option>
                  <option value="Word Document">Word Document (.doc / .docx)</option>
                  <option value="PowerPoint Presentation">PowerPoint Presentation (.ppt / .pptx)</option>
                  <option value="Official Syllabus Document">Official Syllabus Document</option>
                  <option value="Fieldwork Rubric">Fieldwork Rubric / Assignment Brief</option>
                  <option value="Bunny Stream Video">Bunny Stream / Video URL</option>
                </select>
              </div>

              {uploadMode === 'file' ? (
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    Choose File * (PDF, Word, PowerPoint)
                  </label>
                  <label className="flex flex-col items-center justify-center gap-1.5 px-4 py-4 rounded-xl bg-slate-950 border border-dashed border-slate-700 hover:border-emerald-500/70 cursor-pointer transition-colors text-center">
                    <UploadCloud className="w-5 h-5 text-emerald-400" />
                    <span className="text-xs font-semibold text-slate-200">
                      {selectedFile ? 'Change Selected File' : 'Click to Choose File / Browse'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Supported: .pdf, .doc, .docx, .ppt, .pptx
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.ppt,.pptx"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setSelectedFile(file);
                        setUploadError(null);
                      }}
                    />
                  </label>

                  {selectedFile && (
                    <div className="mt-2 px-3 py-2 rounded-xl bg-slate-950 border border-emerald-800/60 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-emerald-300 truncate">
                        {selectedFile.name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {formatBytes(selectedFile.size)}
                      </span>
                    </div>
                  )}

                  {isUploading && (
                    <div className="mt-2 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-emerald-300">
                        <span>Uploading to {activeFolder.toUpperCase()}...</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-150"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Video Stream or External Resource URL</label>
                  <input
                    type="text"
                    placeholder="e.g. https://iframe.mediadelivery.net/play/demo/msw201"
                    value={resUrl}
                    onChange={(e) => setResUrl(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500 font-mono"
                  />
                </div>
              )}

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => setShowAddResourceModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold"
                >
                  {isUploading
                    ? 'Uploading...'
                    : uploadMode === 'file'
                      ? 'Upload to Folder'
                      : 'Attach to Folder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

