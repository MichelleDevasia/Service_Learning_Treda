import SeekSetting from './SeekSetting';
import { SubjectChapterManager } from '../../components/lms/SubjectChapterManager';
import { SubjectDiscussionManager } from '../../components/lms/SubjectDiscussionManager';
import { AcademicSessionManager } from '../../components/lms/AcademicSessionManager';
import React, { useCallback, useEffect, useState } from 'react';
import {
  GraduationCap,
  PlusCircle,
  FolderOpen,
  BookMarked,
  Trash2,
  BookOpen,
  Folder,
  UploadCloud,
  FileText,
  Video,
  FileCheck2,
  AlertTriangle,
  Pencil,
  Power,
  Layers,
} from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';
import { adminDataService } from '../../services/adminDataService';
import type { AcademicSubject, SubjectResource } from '../../types/admin';

interface BackendProgramme {
  id: string;
  code: string;
  name: string;
  department: string;
  degreeType: string;
  durationLabel?: string | null;
  totalSemesters: number;
  description?: string | null;
  isActive: boolean;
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

  // Modal State for Create/Edit Subject
  const [showAddSubjectModal, setShowAddSubjectModal] = useState(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newFaculty, setNewFaculty] = useState('');
  const [newCredits, setNewCredits] = useState(4);
  const [newHours, setNewHours] = useState(60);
  const [newTopics, setNewTopics] = useState('');
  const [subjectTargetSemId, setSubjectTargetSemId] = useState('');

  // Modal State for Create/Edit Semester
  const [showSemesterModal, setShowSemesterModal] = useState(false);
  const [editingSemesterId, setEditingSemesterId] = useState<string | null>(null);
  const [semNumberInput, setSemNumberInput] = useState(1);
  const [semNameInput, setSemNameInput] = useState('');
  const [semError, setSemError] = useState<string | null>(null);

  // Programme Management Modal & Panel State
  const [showProgrammeDirectory, setShowProgrammeDirectory] = useState(false);
  const [showProgrammeModal, setShowProgrammeModal] = useState(false);
  const [editingProgrammeId, setEditingProgrammeId] = useState<string | null>(null);
  const [progCode, setProgCode] = useState('');
  const [progName, setProgName] = useState('');
  const [progDepartment, setProgDepartment] = useState('Counselling & Social Work');
  const [progDegreeType, setProgDegreeType] = useState('Postgraduate');
  const [progDurationLabel, setProgDurationLabel] = useState('2 Years');
  const [progTotalSemesters, setProgTotalSemesters] = useState(4);
  const [progDescription, setProgDescription] = useState('');
  const [progIsActive, setProgIsActive] = useState(true);
  const [progSaving, setProgSaving] = useState(false);
  const [progError, setProgError] = useState<string | null>(null);
  const [progSuccess, setProgSuccess] = useState<string | null>(null);
  const [loadingProgrammeData, setLoadingProgrammeData] = useState(false);

  // Modal State for Create/Edit Resource
  const [showAddResourceModal, setShowAddResourceModal] = useState(false);
  const [editingResourceId, setEditingResourceId] = useState<string | null>(null);
  const [resTitle, setResTitle] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [allowSeek, setAllowSeek] = useState(false);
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

  const validateSelectedFile = (file: File | null): string | null => {
    if (!file) return null;
    if (activeFolder === 'videos') {
      return /\.(mp4|webm|ogg)$/i.test(file.name) ? null : 'Choose an MP4, WebM or Ogg video.';
    }
    const allowed = ['.pdf', '.doc', '.docx', '.ppt', '.pptx'];
    const lower = file.name.toLowerCase();
    if (!allowed.some((ext) => lower.endsWith(ext))) {
      return `Unsupported file format. Allowed formats: ${allowed.join(', ')}`;
    }
    const maxBytes = 25 * 1024 * 1024;
    if (file.size > maxBytes) {
      return 'File exceeds the 25 MB maximum upload limit.';
    }
    return null;
  };

  const openAddResourceModal = () => {
    setEditingResourceId(null);
    setUploadError(null);
    setSelectedFile(null);
    setUploadProgress(0);
    setResTitle('');
    setResDesc('');
    setResUrl('');
    setAllowSeek(false);
    setUploadMode('file');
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

  const openEditResourceModal = (res: SubjectResource) => {
    setEditingResourceId(res.id);
    setAllowSeek(res.allowForwardSeek ?? false);
    setUploadError(null);
    setSelectedFile(null);
    setUploadProgress(0);
    setResTitle(res.title);
    setResDesc(res.description || '');
    setResUrl(res.url && res.url !== '#' ? res.url : '');
    setResType(res.fileType || 'PDF Document');
    setUploadMode(res.url && res.url !== '#' && !res.url.includes('/download') ? 'url' : 'file');
    setShowAddResourceModal(true);
  };

  const loadBackendMaterials = useCallback(async (subjectId: string) => {
    try {
      const mats = await adminAuthService.request<
        Array<{
          id: string;
          subjectId: string;
          materialType: string;
          allowForwardSeek: boolean;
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
        'pyq',
      ]);

      const toFolderType = (mt: string, folder?: string | null): SubjectResource['folderType'] => {
        if (folder && validFolders.has(folder as SubjectResource['folderType'])) {
          return folder as SubjectResource['folderType'];
        }
        if (mt === 'video') return 'videos';
        if (mt === 'syllabus' || mt === 'pyq') return mt;
        return 'resources';
      };

      setResources(
        mats.map((m) => ({
          id: m.id,
          subjectId: m.subjectId,
          allowForwardSeek: m.allowForwardSeek,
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

  const handleProgrammeChange = useCallback(
    async (programmeId: string) => {
      if (!useBackend) return;
      setApiError(null);
      setSelectedProgrammeId(programmeId);
      setSubjects([]);
      setActiveSubject(null);
      setResources([]);
      setSemesters([]);
      setSelectedSemesterId('');
      setLoadingProgrammeData(true);
      try {
        const sems = await adminAuthService.request<BackendSemester[]>(
          `/api/v1/admin/academic/programmes/${programmeId}/semesters`
        );
        setSemesters(sems);
        const firstSem = sems[0];
        if (firstSem) {
          setSelectedSemester(firstSem.semesterNumber);
          setSelectedSemesterId(firstSem.id);
          await loadBackendSemesterSubjects(firstSem.id, programmeId, firstSem.semesterNumber);
        } else {
          setSelectedSemester(1);
        }
      } catch (err) {
        setApiError(err instanceof Error ? err.message : 'Failed to load programme semesters.');
      } finally {
        setLoadingProgrammeData(false);
      }
    },
    [useBackend, loadBackendSemesterSubjects]
  );

  const refreshProgrammes = useCallback(
    async (preferredProgrammeId?: string) => {
      if (!useBackend) return;
      const progs = await adminAuthService.request<BackendProgramme[]>(
        '/api/v1/admin/academic/programmes'
      );
      setProgrammes(progs);
      const target =
        (preferredProgrammeId && progs.find((p) => p.id === preferredProgrammeId)) ||
        progs.find((p) => p.id === selectedProgrammeId) ||
        progs[0];
      if (!target) {
        setSelectedProgrammeId('');
        setSemesters([]);
        setSubjects([]);
        setActiveSubject(null);
        setResources([]);
        return;
      }
      await handleProgrammeChange(target.id);
    },
    [useBackend, selectedProgrammeId, handleProgrammeChange]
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

  const openAddProgrammeModal = () => {
    setEditingProgrammeId(null);
    setProgCode('');
    setProgName('');
    setProgDepartment('Counselling & Social Work');
    setProgDegreeType('Postgraduate');
    setProgDurationLabel('2 Years');
    setProgTotalSemesters(4);
    setProgDescription('');
    setProgIsActive(true);
    setProgError(null);
    setShowProgrammeModal(true);
  };

  const openEditProgrammeModal = (prog: BackendProgramme) => {
    setEditingProgrammeId(prog.id);
    setProgCode(prog.code);
    setProgName(prog.name);
    setProgDepartment(prog.department || 'Academic Directorate');
    setProgDegreeType(prog.degreeType || 'Postgraduate');
    setProgDurationLabel(prog.durationLabel || '');
    setProgTotalSemesters(prog.totalSemesters);
    setProgDescription(prog.description || '');
    setProgIsActive(prog.isActive);
    setProgError(null);
    setShowProgrammeModal(true);
  };

  const handleSaveProgramme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useBackend) return;
    setProgError(null);
    setProgSuccess(null);

    if (!editingProgrammeId && progCode.trim().length < 2) {
      setProgError('Programme code must be at least 2 characters.');
      return;
    }
    if (progName.trim().length < 2) {
      setProgError('Programme name must be at least 2 characters.');
      return;
    }
    if (progTotalSemesters < 1 || progTotalSemesters > 20) {
      setProgError('Total semesters must be between 1 and 20.');
      return;
    }

    setProgSaving(true);
    try {
      if (editingProgrammeId) {
        const updated = await adminAuthService.request<BackendProgramme>(
          `/api/v1/admin/academic/programmes/${editingProgrammeId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              name: progName.trim(),
              department: progDepartment.trim() || 'Academic Directorate',
              degreeType: progDegreeType,
              durationLabel: progDurationLabel.trim() || undefined,
              totalSemesters: progTotalSemesters,
              description: progDescription.trim() || undefined,
              isActive: progIsActive,
              autoCreateSemesters: true,
            }),
          }
        );
        setShowProgrammeModal(false);
        setProgSuccess(`Programme ${updated.code} (${updated.name}) updated.`);
        await refreshProgrammes(updated.id);
      } else {
        const created = await adminAuthService.request<BackendProgramme>(
          '/api/v1/admin/academic/programmes',
          {
            method: 'POST',
            body: JSON.stringify({
              code: progCode.trim(),
              name: progName.trim(),
              department: progDepartment.trim() || 'Academic Directorate',
              degreeType: progDegreeType,
              durationLabel: progDurationLabel.trim() || undefined,
              totalSemesters: progTotalSemesters,
              description: progDescription.trim() || undefined,
              isActive: progIsActive,
              autoCreateSemesters: true,
            }),
          }
        );
        setShowProgrammeModal(false);
        setProgSuccess(
          `Created programme ${created.code} (${created.name}) with ${created.totalSemesters} semesters.`
        );
        await refreshProgrammes(created.id);
      }
    } catch (err) {
      setProgError(err instanceof Error ? err.message : 'Failed to save academic programme.');
    } finally {
      setProgSaving(false);
    }
  };

  const handleToggleProgrammeActive = async (prog: BackendProgramme) => {
    if (!useBackend) return;
    setApiError(null);
    setProgSuccess(null);
    try {
      const updated = await adminAuthService.request<BackendProgramme>(
        `/api/v1/admin/academic/programmes/${prog.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isActive: !prog.isActive }),
        }
      );
      setProgSuccess(
        `Programme ${updated.code} ${updated.isActive ? 'activated' : 'deactivated'}.`
      );
      await refreshProgrammes(selectedProgrammeId || updated.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to update programme status.');
    }
  };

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

  const openAddSemesterModal = () => {
    setEditingSemesterId(null);
    const nextNum = semesters.length > 0 ? Math.max(...semesters.map((s) => s.semesterNumber)) + 1 : 1;
    setSemNumberInput(nextNum);
    setSemNameInput(`Semester ${nextNum}`);
    setSemError(null);
    setShowSemesterModal(true);
  };

  const openEditSemesterModal = (sem: BackendSemester) => {
    setEditingSemesterId(sem.id);
    setSemNumberInput(sem.semesterNumber);
    setSemNameInput(sem.name);
    setSemError(null);
    setShowSemesterModal(true);
  };

  const handleSaveSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!useBackend || !selectedProgrammeId || !semNameInput.trim()) return;
    setSemError(null);
    try {
      let targetSem: BackendSemester;
      if (editingSemesterId) {
        targetSem = await adminAuthService.request<BackendSemester>(
          `/api/v1/admin/academic/semesters/${editingSemesterId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ name: semNameInput.trim() }),
          }
        );
      } else {
        targetSem = await adminAuthService.request<BackendSemester>(
          `/api/v1/admin/academic/programmes/${selectedProgrammeId}/semesters`,
          {
            method: 'POST',
            body: JSON.stringify({
              semesterNumber: Number(semNumberInput),
              name: semNameInput.trim(),
            }),
          }
        );
      }
      const sems = await adminAuthService.request<BackendSemester[]>(
        `/api/v1/admin/academic/programmes/${selectedProgrammeId}/semesters`
      );
      setSemesters(sems);
      setSelectedSemester(targetSem.semesterNumber);
      setSelectedSemesterId(targetSem.id);
      await loadBackendSemesterSubjects(targetSem.id, selectedProgrammeId, targetSem.semesterNumber);
      setShowSemesterModal(false);
    } catch (err) {
      setSemError(err instanceof Error ? err.message : 'Failed to save semester.');
    }
  };

  const openAddSubjectModal = () => {
    setEditingSubjectId(null);
    setNewCode('');
    setNewName('');
    setNewFaculty('');
    setNewCredits(4);
    setNewHours(60);
    setNewTopics('');
    setSubjectTargetSemId(selectedSemesterId);
    setShowAddSubjectModal(true);
  };

  const openEditSubjectModal = (sub: AcademicSubject) => {
    setEditingSubjectId(sub.id);
    setNewCode(sub.code);
    setNewName(sub.name);
    setNewFaculty(sub.faculty);
    setNewCredits(sub.credits);
    setNewHours(sub.hours);
    setNewTopics(sub.mindMapTopics.join('\n'));
    setSubjectTargetSemId(selectedSemesterId);
    setShowAddSubjectModal(true);
  };

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode || !newName || !newFaculty) return;
    setApiError(null);

    if (useBackend) {
      const mindMapTopics = newTopics.split('\n').map((topic) => topic.trim()).filter(Boolean);
      if (editingSubjectId) {
        try {
          await adminAuthService.request(`/api/v1/admin/academic/subjects/${editingSubjectId}`, {
            method: 'PATCH',
            body: JSON.stringify({
              code: newCode,
              name: newName,
              facultyName: newFaculty,
              credits: newCredits,
              hours: newHours,
              mindMapTopics,
            }),
          });
          if (selectedSemesterId && selectedProgrammeId) {
            await loadBackendSemesterSubjects(selectedSemesterId, selectedProgrammeId, selectedSemester);
          }
          setShowAddSubjectModal(false);
          setEditingSubjectId(null);
          setNewCode('');
          setNewName('');
          setNewFaculty('');
        } catch (err) {
          setApiError(err instanceof Error ? err.message : 'Failed to update academic subject.');
        }
        return;
      }

      const targetSemId = subjectTargetSemId || selectedSemesterId;
      const targetSemObj = semesters.find((s) => s.id === targetSemId);
      if (!targetSemId || !targetSemObj) {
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
            mindMapTopics,
          }),
        });
        await adminAuthService.request(`/api/v1/admin/academic/semesters/${targetSemId}/subjects`, {
          method: 'POST',
          body: JSON.stringify({ subjectId: created.id }),
        });
        setSelectedSemesterId(targetSemId);
        setSelectedSemester(targetSemObj.semesterNumber);
        await loadBackendSemesterSubjects(targetSemId, selectedProgrammeId, targetSemObj.semesterNumber);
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
      if (editingResourceId && uploadMode === 'url') {
        setIsUploading(true);
        try {
          await adminAuthService.request(`/api/v1/admin/academic/materials/${editingResourceId}`, {
            method: 'PATCH',
            body: JSON.stringify({
              title: resTitle.trim(),
              description: resDesc.trim() || undefined,
              folder: activeFolder,
              fileType: resType,
              fileUrl: resUrl.trim() || undefined,
            }),
          });
          await loadBackendMaterials(activeSubject.id);
          setShowAddResourceModal(false);
          setEditingResourceId(null);
          setResTitle('');
          setResDesc('');
          setResUrl('');
          setUploadSuccess(`Updated "${resTitle.trim()}" in ${activeFolder.toUpperCase()} folder.`);
        } catch (err) {
          setUploadError(err instanceof Error ? err.message : 'Failed to update learning material.');
        } finally {
          setIsUploading(false);
        }
        return;
      }

      if (uploadMode === 'file') {
        if (!selectedFile && editingResourceId) {
          // Metadata-only update for an existing uploaded file
          setIsUploading(true);
          try {
            await adminAuthService.request(`/api/v1/admin/academic/materials/${editingResourceId}`, {
              method: 'PATCH',
              body: JSON.stringify({
                title: resTitle.trim(),
                description: resDesc.trim() || undefined,
                folder: activeFolder,
                allowForwardSeek: activeFolder === 'videos' ? allowSeek : undefined,
                fileType: resType,
              }),
            });
            await loadBackendMaterials(activeSubject.id);
            setShowAddResourceModal(false);
            setEditingResourceId(null);
            setResTitle('');
            setResDesc('');
            setUploadSuccess(`Updated "${resTitle.trim()}" in ${activeFolder.toUpperCase()} folder.`);
          } catch (err) {
            setUploadError(err instanceof Error ? err.message : 'Failed to update learning material.');
          } finally {
            setIsUploading(false);
          }
          return;
        }
        if (!selectedFile) {
          setUploadError(activeFolder === 'videos' ? 'Choose a video file.' : 'Please choose a PDF, Word, or PowerPoint file to upload.');
          return;
        }
        const fileValidationError = validateSelectedFile(selectedFile);
        if (fileValidationError) {
          setUploadError(fileValidationError);
          return;
        }
        setIsUploading(true);
        setUploadProgress(0);
        try {
          const formData = new FormData();
          formData.append('file', selectedFile);
          formData.append('title', resTitle.trim());
          formData.append('folder', activeFolder);
          if (activeFolder === 'videos') {
            formData.append('allowForwardSeek', String(allowSeek));
            if (editingResourceId) formData.append('replaceVideoId', editingResourceId);
          }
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
          if (editingResourceId && activeFolder !== 'videos') {
            await adminAuthService.request(`/api/v1/admin/academic/materials/${editingResourceId}`, {
              method: 'DELETE',
            });
          }
          await loadBackendMaterials(activeSubject.id);
          setShowAddResourceModal(false);
          setEditingResourceId(null);
          setResTitle('');
          setResDesc('');
          setResUrl('');
          setSelectedFile(null);
          setUploadProgress(0);
          setUploadSuccess(
            `${editingResourceId ? 'Replaced file with' : 'Uploaded'} "${selectedFile.name}" in ${activeFolder.toUpperCase()} folder.`
          );
        } catch (err) {
          setUploadError(err instanceof Error ? err.message : 'Failed to upload file.');
        } finally {
          setIsUploading(false);
        }
        return;
      }

      const materialType =
        activeFolder === 'videos' ? 'video' : activeFolder === 'syllabus' || activeFolder === 'pyq' ? activeFolder : 'document';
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

  const handleDeleteResource = async (id: string, title?: string) => {
    if (!window.confirm(`Remove "${title || 'this learning material'}" from ${activeFolder.toUpperCase()} folder?`)) {
      return;
    }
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
  const selectedProgramme = programmes.find((p) => p.id === selectedProgrammeId) || null;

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
              Dynamic Multi-Programme Curriculum & Folder Management
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-emerald-400" />
            <span>Academic Programs & Subject Curricula</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Create and manage academic programmes, configure semester curricula, and populate the 5 subject folders for enrolled students.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {useBackend && (
            <>
              <button
                type="button"
                onClick={() => setShowProgrammeDirectory((prev) => !prev)}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center gap-1.5 transition-all cursor-pointer border border-slate-700"
              >
                <Layers className="w-4 h-4 text-emerald-400" />
                <span>{showProgrammeDirectory ? 'Hide Programmes' : `Manage Programmes (${programmes.length})`}</span>
              </button>
              <button
                type="button"
                onClick={openAddProgrammeModal}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Add Programme</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={openAddSubjectModal}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Add New Subject</span>
          </button>
        </div>
      </div>

      {progSuccess && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-700/60 text-emerald-200 text-xs flex items-center justify-between gap-2">
          <span>{progSuccess}</span>
          <button
            type="button"
            onClick={() => setProgSuccess(null)}
            className="text-emerald-300 hover:text-white font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Collapsible Programme Management Directory */}
      {useBackend && showProgrammeDirectory && (
        <div className="p-5 rounded-3xl bg-slate-900/80 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white">Academic Programmes Directory</h2>
              <p className="text-xs text-slate-400">
                All programmes stored in PostgreSQL. Create, edit, or activate/deactivate programmes without code changes.
              </p>
            </div>
            <button
              type="button"
              onClick={openAddProgrammeModal}
              className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>New Programme</span>
            </button>
          </div>

          {programmes.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 bg-slate-950 rounded-2xl border border-slate-800">
              No academic programmes configured yet. Click &ldquo;Add Programme&rdquo; to create your first programme.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {programmes.map((prog) => {
                const isSelected = prog.id === selectedProgrammeId;
                return (
                  <div
                    key={prog.id}
                    onClick={() => handleProgrammeChange(prog.id)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                      isSelected
                        ? 'bg-slate-800/90 border-emerald-500/70 shadow-lg'
                        : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          {prog.code}
                        </span>
                        <span className="text-[10px] text-slate-400">{prog.degreeType}</span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                          prog.isActive
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {prog.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <div className="text-xs font-bold text-white">{prog.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {prog.department} • {prog.totalSemesters} {prog.totalSemesters === 1 ? 'Semester' : 'Semesters'}
                    </div>

                    <div
                      className="pt-2 border-t border-slate-800/80 flex items-center justify-end gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => openEditProgrammeModal(prog)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleProgrammeActive(prog)}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Power className="w-3 h-3" />
                        <span>{prog.isActive ? 'Deactivate' : 'Activate'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Semester Switcher Tabs */}
      {apiError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{apiError}</span>
        </div>
      )}

      {/* Dynamic Programme Selector Bar */}
      {useBackend && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold mr-1">
              Programme:
            </span>
            {programmes.map((prog) => {
              const isSelected = prog.id === selectedProgrammeId;
              return (
                <button
                  key={prog.id}
                  type="button"
                  onClick={() => handleProgrammeChange(prog.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-md'
                      : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                  }`}
                >
                  <span>{prog.code}</span>
                  {!prog.isActive && (
                    <span className="text-[9px] px-1 rounded bg-slate-800 text-slate-400">Inactive</span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={openAddProgrammeModal}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-950 hover:bg-slate-800 text-emerald-400 border border-dashed border-emerald-500/40 cursor-pointer flex items-center gap-1"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Add Programme</span>
            </button>
          </div>

          {selectedProgramme && (
            <div className="text-xs text-slate-300 flex items-center gap-2">
              <span className="font-semibold text-white">{selectedProgramme.name}</span>
              <span className="text-slate-500">•</span>
              <span className="text-slate-400">{selectedProgramme.degreeType}</span>
              <span className="text-slate-500">•</span>
              <span className="text-emerald-400">{selectedProgramme.totalSemesters} Semesters</span>
              {loadingProgrammeData && <span className="text-amber-300 ml-1">Loading...</span>}
            </div>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 border-b border-slate-800 pb-3 overflow-x-auto">
        <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold mr-2 shrink-0">
          {useBackend
            ? `Program: ${selectedProgramme?.code || 'Not Configured'}`
            : 'Program: MSW (2025–2027)'}
        </span>
        {(useBackend
          ? semesters.map((s) => ({ num: s.semesterNumber, id: s.id, label: s.name, raw: s }))
          : [1, 2, 3, 4].map((num) => ({ num, id: '', label: `Semester ${num}`, raw: null }))
        ).map((sem) => (
          <div key={sem.id || sem.num} className="inline-flex items-center gap-1 shrink-0">
            <button
              onClick={() => handleSemesterChange(sem.num, sem.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all shrink-0 ${
                selectedSemester === sem.num
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {sem.label}
            </button>
            {useBackend && sem.raw && selectedSemester === sem.num && (
              <button
                type="button"
                onClick={() => openEditSemesterModal(sem.raw!)}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-emerald-300 cursor-pointer"
                title="Rename / Edit Semester"
              >
                <Pencil className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
        {useBackend && selectedProgrammeId && (
          <button
            type="button"
            onClick={openAddSemesterModal}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-950 hover:bg-slate-800 text-emerald-400 border border-dashed border-emerald-500/40 cursor-pointer flex items-center gap-1 shrink-0"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Add Semester</span>
          </button>
        )}
      </div>

      {useBackend && selectedSemesterId && (
        <details className="min-w-0 rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <summary className="cursor-pointer font-semibold text-white">Class timetable and attendance</summary>
          <div className="mt-4"><AcademicSessionManager key={selectedSemesterId} semesterId={selectedSemesterId} /></div>
        </details>
      )}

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
                      <div className="flex items-center gap-1">
                        {useBackend && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditSubjectModal(sub);
                            }}
                            className="p-1 rounded text-slate-500 hover:text-amber-400 transition-colors"
                            title="Edit subject"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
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
                      <span className="text-amber-400">{useBackend ? 6 : 5} Folders</span>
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
                  ...(useBackend ? [{ id: 'pyq', label: '6. Past Papers', icon: <BookMarked className="w-3.5 h-3.5" /> }] : []),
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

                        <div className="flex items-center gap-1">
                          {useBackend && (
                            <button
                              type="button"
                              onClick={() => openEditResourceModal(res)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-400 transition-colors"
                              title="Edit / Replace resource"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteResource(res.id, res.title)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 transition-colors"
                            title="Remove resource"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {useBackend && selectedSemesterId && (
                <SubjectDiscussionManager key={selectedSemesterId + ':' + activeSubject.id}
                  semesterId={selectedSemesterId} subjectId={activeSubject.id} />
              )}

              {useBackend && <SubjectChapterManager key={activeSubject.id} subjectId={activeSubject.id} />}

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
            <h3 className="text-base font-bold text-white mb-1">
              {editingSubjectId ? 'Edit Academic Subject' : 'Create Academic Subject'}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Adding to{' '}
              <strong className="text-emerald-400">
                {selectedProgramme ? `${selectedProgramme.code} — ${selectedProgramme.name}` : 'Master of Social Work'}
              </strong>{' '}
              • Semester {semesters.find((s) => s.id === (subjectTargetSemId || selectedSemesterId))?.semesterNumber || selectedSemester}
            </p>

            <form onSubmit={handleCreateSubject} className="space-y-3 text-xs">
              {useBackend && semesters.length > 0 && (
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Target Semester *</label>
                  <select
                    value={subjectTargetSemId || selectedSemesterId}
                    onChange={(e) => setSubjectTargetSemId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  >
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {selectedProgramme?.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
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

              {useBackend && <label className="block">
                <span className="block font-semibold text-slate-300 mb-1">Mind map topics (one per line)</span>
                <textarea rows={3} value={newTopics} onChange={(e) => setNewTopics(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white" />
              </label>}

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
            <h3 className="text-base font-bold text-white mb-1">
              {editingResourceId
                ? `Edit / Replace in ${activeFolder.toUpperCase()} Folder`
                : `Upload to ${activeFolder.toUpperCase()} Folder`}
            </h3>
            <p className="text-xs text-slate-400 mb-4">{activeSubject.code}: {activeSubject.name}</p>

            {uploadError && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-700/60 text-rose-200 text-xs">
                {uploadError}
              </div>
            )}

            <form onSubmit={handleAddResource} className="space-y-3 text-xs">
              {!(activeFolder === 'videos' && editingResourceId) && <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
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
              </div>}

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

              {activeFolder === 'videos' && uploadMode === 'file' ? (
                <SeekSetting value={allowSeek} onChange={setAllowSeek} />
              ) : <div>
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
              </div>}

              {uploadMode === 'file' ? (
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    {activeFolder === 'videos' ? (editingResourceId ? 'Replace video (optional)' : 'Choose video *') : 'Choose File * (PDF, Word, PowerPoint)'}
                  </label>
                  <label className="flex flex-col items-center justify-center gap-1.5 px-4 py-4 rounded-xl bg-slate-950 border border-dashed border-slate-700 hover:border-emerald-500/70 cursor-pointer transition-colors text-center">
                    <UploadCloud className="w-5 h-5 text-emerald-400" />
                    <span className="text-xs font-semibold text-slate-200">
                      {selectedFile ? 'Change Selected File' : 'Click to Choose File / Browse'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Supported: {activeFolder === 'videos' ? '.mp4, .webm, .ogg' : '.pdf, .doc, .docx, .ppt, .pptx'}
                    </span>
                    <input
                      type="file"
                      accept={activeFolder === 'videos' ? '.mp4,.webm,.ogg' : '.pdf,.doc,.docx,.ppt,.pptx'}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        const err = validateSelectedFile(file);
                        setUploadError(err);
                        setSelectedFile(err ? null : file);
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
                    : editingResourceId ? 'Save changes' : uploadMode === 'file'
                      ? 'Upload to Folder'
                      : 'Attach to Folder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Academic Programme Modal */}
      {showProgrammeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-white mb-1">
              {editingProgrammeId ? 'Edit Academic Programme' : 'Create Academic Programme'}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              {editingProgrammeId
                ? 'Update programme metadata, semester count, or active status.'
                : 'New programmes automatically generate their configured semesters in PostgreSQL.'}
            </p>

            {progError && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-700/60 text-rose-200 text-xs">
                {progError}
              </div>
            )}

            <form onSubmit={handleSaveProgramme} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Programme Code *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingProgrammeId)}
                    placeholder="e.g. MSc, BSW, MA-PSY"
                    value={progCode}
                    onChange={(e) => setProgCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-emerald-500 font-mono disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Degree Type *</label>
                  <select
                    value={progDegreeType}
                    onChange={(e) => setProgDegreeType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-emerald-500"
                  >
                    <option value="Postgraduate">Postgraduate</option>
                    <option value="Undergraduate">Undergraduate</option>
                    <option value="Diploma">Diploma</option>
                    <option value="Certificate">Certificate</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Programme Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Master of Science"
                  value={progName}
                  onChange={(e) => setProgName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Department *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Counselling & Psychology"
                  value={progDepartment}
                  onChange={(e) => setProgDepartment(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Total Semesters *</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    required
                    value={progTotalSemesters}
                    onChange={(e) => setProgTotalSemesters(parseInt(e.target.value, 10) || 1)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Duration Label</label>
                  <input
                    type="text"
                    placeholder="e.g. 2 Years"
                    value={progDurationLabel}
                    onChange={(e) => setProgDurationLabel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  placeholder="Programme overview..."
                  value={progDescription}
                  onChange={(e) => setProgDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-emerald-500"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={progIsActive}
                  onChange={(e) => setProgIsActive(e.target.checked)}
                />
                <span>Active Programme</span>
              </label>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  disabled={progSaving}
                  onClick={() => setShowProgrammeModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={progSaving}
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold cursor-pointer"
                >
                  {progSaving
                    ? 'Saving...'
                    : editingProgrammeId
                      ? 'Save Programme'
                      : 'Create Programme'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Semester Modal */}
      {showSemesterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">
              {editingSemesterId ? 'Edit Semester' : 'Add Programme Semester'}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Programme: <strong className="text-emerald-400">{selectedProgramme?.code}</strong>
            </p>
            {semError && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-rose-950/70 border border-rose-700/60 text-rose-200 text-xs">
                {semError}
              </div>
            )}
            <form onSubmit={handleSaveSemester} className="space-y-3 text-xs">
              {!editingSemesterId && (
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Semester Number *</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={semNumberInput}
                    onChange={(e) => setSemNumberInput(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Semester Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Semester 5"
                  value={semNameInput}
                  onChange={(e) => setSemNameInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>
              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowSemesterModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  {editingSemesterId ? 'Save Semester' : 'Create Semester'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

