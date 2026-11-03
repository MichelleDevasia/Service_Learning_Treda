import React, { useState } from 'react';
import {
  BookOpen,
  PlusCircle,
  Video,
  Trash2,
  Clock,
  Layers,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { adminDataService } from '../../services/adminDataService';
import type { Course, CourseModule } from '../../types/admin';

export const CourseManagerCMS: React.FC = () => {
  const [courses, setCourses] = useState<Course[]>(adminDataService.getCourses());
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(courses[0] || null);
  const [modules, setModules] = useState<CourseModule[]>(
    selectedCourse ? adminDataService.getCourseModules(selectedCourse.id) : []
  );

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

  // New Lesson / Bunny Stream Video Modal
  const [showAddVideo, setShowAddVideo] = useState(false);
  const [videoTitle, setVideoTitle] = useState('');
  const [bunnyId, setBunnyId] = useState('');
  const [duration, setDuration] = useState(25);
  const [targetModuleId, setTargetModuleId] = useState('');

  const handleSelectCourse = (course: Course) => {
    setSelectedCourse(course);
    setModules(adminDataService.getCourseModules(course.id));
  };

  const handleToggleStatus = (id: string) => {
    adminDataService.toggleCourseStatus(id);
    const updated = adminDataService.getCourses();
    setCourses(updated);
    if (selectedCourse?.id === id) {
      const match = updated.find((c) => c.id === id);
      if (match) setSelectedCourse(match);
    }
  };

  const handleDeleteCourse = (id: string) => {
    if (window.confirm('Are you sure you want to delete this course?')) {
      adminDataService.deleteCourse(id);
      const updated = adminDataService.getCourses();
      setCourses(updated);
      setSelectedCourse(updated[0] || null);
      if (updated[0]) {
        setModules(adminDataService.getCourseModules(updated[0].id));
      } else {
        setModules([]);
      }
    }
  };

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title) return;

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

  const handleAddVideoLesson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetModuleId || !videoTitle || !bunnyId) return;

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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Course Directory (5 cols) */}
        <div className="lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold px-1">
            <span>Available Courses ({courses.length})</span>
            <span className="text-[11px] text-slate-500">Live on User Portal</span>
          </div>

          <div className="space-y-2.5">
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

                <button
                  onClick={() => {
                    if (modules.length > 0) {
                      setTargetModuleId(modules[0].id);
                      setShowAddVideo(true);
                    } else {
                      alert('Please create a module first.');
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Video className="w-4 h-4" />
                  <span>Link Bunny Stream Video</span>
                </button>
              </div>

              {/* Bunny Stream Integration Notice */}
              <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-800/40 text-xs text-indigo-200/90 flex items-start gap-2.5">
                <Video className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong className="text-indigo-300">Bunny Stream Infrastructure:</strong> Video lessons utilize secure tokenized HLS streaming with automated transcoding. Videos play with low latency on the Normal User Dashboard.
                </div>
              </div>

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
                      <div className="space-y-1.5 pl-6">
                        {mod.lessons.map((les) => (
                          <div
                            key={les.id}
                            className="p-2.5 rounded-xl bg-slate-900 border border-slate-800/80 flex items-center justify-between gap-3 text-xs"
                          >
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
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-950/80 text-emerald-400 border border-emerald-800/40">
                                Transcoded
                              </span>
                            </div>
                          </div>
                        ))}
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
