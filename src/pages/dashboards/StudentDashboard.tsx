import React, { useState } from 'react';
import {
  StudentPortalProvider,
  useStudentPortal,
} from '../../context/StudentPortalContext';
import {
  CourseLearningProvider,
} from '../../context/CourseLearningContext';
import { DashboardHeader } from '../../components/layout/DashboardHeader';
import { StudentSidebar } from '../../components/layout/StudentSidebar';
import type { StudentNavSection } from '../../components/layout/StudentSidebar';
import { SemesterSelector } from '../../components/student/ClassPortal/SemesterSelector';
import { SubjectCard } from '../../components/student/ClassPortal/SubjectCard';
import { SubjectDetailView } from '../../components/student/ClassPortal/SubjectDetailView';
import { AcademicCalendarView } from '../../components/student/ClassPortal/AcademicCalendarView';
import { ExamPortalView } from '../../components/student/ExamPortal/ExamPortalView';
import { AchievementView } from '../../components/student/AchievementDashboard/AchievementView';
import { JournalsView } from '../../components/student/JournalsNewsletters/JournalsView';
import { AttendanceView } from '../../components/student/AttendanceDashboard/AttendanceView';
import { CourseDiscoveryView } from '../../components/user/CoursesPortal/CourseDiscoveryView';
import { CourseOverviewPage } from '../../components/user/CoursesPortal/CourseOverviewPage';
import { CourseLearningEnvironment } from '../../components/user/CoursesPortal/CourseLearningEnvironment';
import { Calendar, Layers } from 'lucide-react';
import type { Course } from '../../types/course';

const StudentDashboardContent: React.FC = () => {
  const { profile, subjects, activeSemester, setSemester, activeSubject, selectSubject } =
    useStudentPortal();

  const [currentSection, setCurrentSection] = useState<StudentNavSection>('class-portal');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Class Portal sub-view: whether to show Timetable/Calendar instead of subjects grid
  const [classPortalSubView, setClassPortalSubView] = useState<'subjects' | 'calendar'>('subjects');

  // Additional Certification sub-views
  const [selectedCertCourse, setSelectedCertCourse] = useState<Course | null>(null);
  const [learningCertCourse, setLearningCertCourse] = useState<Course | null>(null);

  // Filter subjects for current active semester (1, 2, 3, or 4)
  const semesterSubjects = subjects.filter((s) => s.semester === activeSemester);

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1219] text-slate-100">
      <DashboardHeader
        role="student"
        userName={profile.name}
        userSubtitle={`ID: ${profile.studentId} • MSW Semester ${activeSemester}`}
        avatarUrl={profile.avatarUrl}
        onToggleMobileSidebar={() => setMobileSidebarOpen(!mobileSidebarOpen)}
      />

      <div className="flex-1 flex w-full max-w-[1700px] mx-auto overflow-hidden">
        {/* Sidebar */}
        <StudentSidebar
          currentSection={currentSection}
          onSelectSection={(sec) => {
            setCurrentSection(sec);
            // Reset course views when changing main section
            setSelectedCertCourse(null);
            setLearningCertCourse(null);
          }}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {/* SECTION 1: CLASS PORTAL */}
          {currentSection === 'class-portal' && (
            <div className="space-y-6">
              {activeSubject ? (
                /* Dedicated Subject View */
                <SubjectDetailView
                  subject={activeSubject}
                  onBack={() => selectSubject(null)}
                />
              ) : (
                /* Class Portal Home: Semester Navigation, Calendar Toggle, Subject Cards */
                <div className="space-y-6">
                  {/* Semester Selector across all 4 Semesters */}
                  <SemesterSelector
                    activeSemester={activeSemester}
                    onSelectSemester={setSemester}
                  />

                  {/* Class Portal View Switcher (Subjects vs Academic Calendar) */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <div className="text-left">
                      <h3 className="text-sm font-bold text-white">
                        {classPortalSubView === 'subjects'
                          ? `Semester ${activeSemester} Subjects (${semesterSubjects.length} Courses Assigned)`
                          : 'Master Academic Calendar & Timetable'}
                      </h3>
                      <span className="text-xs text-slate-400">
                        {classPortalSubView === 'subjects'
                          ? 'Click any subject folder to access videos, assignments, documents, and the chapter mind map.'
                          : 'Interactive schedule with classes, examination deadlines, and personal to-do list.'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 self-start sm:self-auto">
                      <button
                        onClick={() => setClassPortalSubView('subjects')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                          classPortalSubView === 'subjects'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Subject Folders</span>
                      </button>

                      <button
                        onClick={() => setClassPortalSubView('calendar')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                          classPortalSubView === 'calendar'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Academic Calendar</span>
                      </button>
                    </div>
                  </div>

                  {classPortalSubView === 'subjects' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {semesterSubjects.map((subject) => (
                        <SubjectCard
                          key={subject.id}
                          subject={subject}
                          onOpenSubject={(s) => selectSubject(s.id)}
                        />
                      ))}
                    </div>
                  ) : (
                    <AcademicCalendarView />
                  )}
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: EXAM PORTAL */}
          {currentSection === 'exam-portal' && <ExamPortalView />}

          {/* SECTION 3: ADDITIONAL CERTIFICATION PORTAL (Reuses exact Course System) */}
          {currentSection === 'certification' && (
            <div>
              {learningCertCourse ? (
                <CourseLearningEnvironment
                  course={learningCertCourse}
                  onExit={() => setLearningCertCourse(null)}
                />
              ) : selectedCertCourse ? (
                <CourseOverviewPage
                  course={selectedCertCourse}
                  onBack={() => setSelectedCertCourse(null)}
                  onStartLearning={(c) => {
                    setSelectedCertCourse(null);
                    setLearningCertCourse(c);
                  }}
                />
              ) : (
                <CourseDiscoveryView
                  onOpenCourse={(c) => setSelectedCertCourse(c)}
                />
              )}
            </div>
          )}

          {/* SECTION 4: ACHIEVEMENT DASHBOARD */}
          {currentSection === 'achievements' && <AchievementView />}

          {/* SECTION 5: JOURNALS & NEWSLETTERS */}
          {currentSection === 'publications' && <JournalsView />}

          {/* SECTION 6: ATTENDANCE */}
          {currentSection === 'attendance' && <AttendanceView />}
        </main>
      </div>
    </div>
  );
};

export const StudentDashboard: React.FC = () => {
  return (
    <CourseLearningProvider>
      <StudentPortalProvider>
        <StudentDashboardContent />
      </StudentPortalProvider>
    </CourseLearningProvider>
  );
};
