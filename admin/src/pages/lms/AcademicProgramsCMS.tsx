import React, { useState } from 'react';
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
} from 'lucide-react';
import { adminDataService } from '../../services/adminDataService';
import type { AcademicSubject, SubjectResource } from '../../types/admin';

export const AcademicProgramsCMS: React.FC = () => {
  const [selectedSemester, setSelectedSemester] = useState<number>(2);
  const [subjects, setSubjects] = useState<AcademicSubject[]>(
    adminDataService.getSubjects(selectedSemester)
  );
  const [activeSubject, setActiveSubject] = useState<AcademicSubject | null>(
    subjects[0] || null
  );
  const [activeFolder, setActiveFolder] = useState<SubjectResource['folderType']>('videos');
  const [resources, setResources] = useState<SubjectResource[]>(
    activeSubject ? adminDataService.getSubjectResources(activeSubject.id) : []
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

  const handleSemesterChange = (sem: number) => {
    setSelectedSemester(sem);
    const semSubjects = adminDataService.getSubjects(sem);
    setSubjects(semSubjects);
    setActiveSubject(semSubjects[0] || null);
    if (semSubjects[0]) {
      setResources(adminDataService.getSubjectResources(semSubjects[0].id));
    } else {
      setResources([]);
    }
  };

  const handleSelectSubject = (subject: AcademicSubject) => {
    setActiveSubject(subject);
    setResources(adminDataService.getSubjectResources(subject.id));
  };

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode || !newName || !newFaculty) return;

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

  const handleDeleteSubject = (id: string) => {
    if (window.confirm('Are you sure you want to delete this academic subject?')) {
      adminDataService.deleteSubject(id);
      const updated = adminDataService.getSubjects(selectedSemester);
      setSubjects(updated);
      setActiveSubject(updated[0] || null);
      if (updated[0]) {
        setResources(adminDataService.getSubjectResources(updated[0].id));
      } else {
        setResources([]);
      }
    }
  };

  const handleAddResource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject || !resTitle) return;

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

  const handleDeleteResource = (id: string) => {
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
      <div className="flex items-center gap-2 border-b border-slate-800 pb-3 overflow-x-auto">
        <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold mr-2 shrink-0">
          Program: MSW (2025–2027)
        </span>
        {[1, 2, 3, 4].map((sem) => (
          <button
            key={sem}
            onClick={() => handleSemesterChange(sem)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all shrink-0 ${
              selectedSemester === sem
                ? 'bg-emerald-600 text-white shadow-md'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            Semester {sem}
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
                  onClick={() => setShowAddResourceModal(true)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <UploadCloud className="w-4 h-4" />
                  <span>Upload into Folder</span>
                </button>
              </div>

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

            <form onSubmit={handleAddResource} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Resource Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Unit 2 Clinical Lecture Series"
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
                <label className="block font-semibold text-slate-300 mb-1">File Type / Storage Target</label>
                <select
                  value={resType}
                  onChange={(e) => setResType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                >
                  <option value="Bunny Stream Video">Bunny Stream Video (HLS / 1080p)</option>
                  <option value="PDF Document">PDF Document (Course Notes / Study Guide)</option>
                  <option value="Official Syllabus Document">Official Syllabus Document</option>
                  <option value="Fieldwork Rubric">Fieldwork Rubric / Assignment Brief</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Video Stream URL or Object Storage Key</label>
                <input
                  type="text"
                  placeholder="e.g. https://iframe.mediadelivery.net/play/demo/msw201"
                  value={resUrl}
                  onChange={(e) => setResUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddResourceModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  Attach to Folder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

