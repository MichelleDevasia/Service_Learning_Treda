import React, { useState } from 'react';
import {
  StudentPortalProvider,
  useStudentPortal,
} from '../../context/StudentPortalContext';
import {
  CourseLearningProvider,
  useCourseLearning,
} from '../../context/CourseLearningContext';
import { DashboardHeader } from '../../components/layout/DashboardHeader';
import { StudentSidebar } from '../../components/layout/StudentSidebar';
import type { StudentNavSection } from '../../components/layout/StudentSidebar';
import { SemesterSelector } from '../../components/student/ClassPortal/SemesterSelector';
import { SubjectCard } from '../../components/student/ClassPortal/SubjectCard';
import { SubjectDetailView } from '../../components/student/ClassPortal/SubjectDetailView';
import { AcademicCalendarView } from '../../components/student/ClassPortal/AcademicCalendarView';
import { PersonalDashboardView } from '../../components/student/PersonalDashboard/PersonalDashboardView';
import { ExamPortalView } from '../../components/student/ExamPortal/ExamPortalView';
import { AchievementView } from '../../components/student/AchievementDashboard/AchievementView';
import { JournalsView } from '../../components/student/JournalsNewsletters/JournalsView';
import { AttendanceView } from '../../components/student/AttendanceDashboard/AttendanceView';
import { CourseDiscoveryView } from '../../components/user/CoursesPortal/CourseDiscoveryView';
import { CourseOverviewPage } from '../../components/user/CoursesPortal/CourseOverviewPage';
import { CourseLearningEnvironment } from '../../components/user/CoursesPortal/CourseLearningEnvironment';
import { Calendar, Layers, ShieldAlert } from 'lucide-react';
import type { Course } from '../../types/course';
import { isStudentAdmissionExpired } from '../../services/admissionStore';

const VALID_SECTIONS: StudentNavSection[] = [
  'personal-dashboard',
  'class-portal',
  'exam-portal',
  'certification',
  'achievements',
  'publications',
  'attendance',
];

function getInitialStudentSection(): StudentNavSection {
  const hash = window.location.hash.replace(/^#/, '') as StudentNavSection;
  return VALID_SECTIONS.includes(hash) ? hash : 'personal-dashboard';
}

const StudentDashboardContent: React.FC = () => {
  const {
    profile,
    subjects,
    activeSemester,
    currentSemesterNumber,
    enrolmentSemesters,
    academicError,
    setSemester,
    activeSubject,
    selectSubject,
  } = useStudentPortal();

  const [currentSection, setCurrentSection] = useState<StudentNavSection>(
    getInitialStudentSection,
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const navigateSection = (sec: StudentNavSection) => {
    setCurrentSection(sec);
    if (window.location.hash !== `#${sec}`) {
      window.history.replaceState(null, '', `#${sec}`);
    }
    setSelectedCertCourse(null);
    setLearningCertCourse(null);
  };

  // Class Portal sub-view: whether to show Timetable/Calendar instead of subjects grid
  const [classPortalSubView, setClassPortalSubView] = useState<'subjects' | 'calendar'>('subjects');

  // Additional Certification sub-views
  const { courses: certCourses, loadCourseDetail } = useCourseLearning();
  const [selectedCertCourse, setSelectedCertCourse] = useState<Course | null>(null);
  const [learningCertCourse, setLearningCertCourse] = useState<Course | null>(null);
  const activeCertSelected = selectedCertCourse
    ? certCourses.find((c) => c.id === selectedCertCourse.id) || selectedCertCourse
    : null;
  const activeCertLearning = learningCertCourse
    ? certCourses.find((c) => c.id === learningCertCourse.id) || learningCertCourse
    : null;

  // Filter subjects for current active semester (1, 2, 3, or 4)
  const semesterSubjects = subjects.filter((s) => s.semester === activeSemester);

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1219] text-slate-100">
      <DashboardHeader
        role="student"
        userName={profile.name}
        userSubtitle={`ID: ${profile.studentId} • ${profile.programmeCode || 'MSW'} ${profile.currentSemester}`}
        avatarUrl={profile.avatarUrl}
        onToggleMobileSidebar={() => setMobileSidebarOpen(!mobileSidebarOpen)}
      />

      <div className="flex-1 flex w-full max-w-[1700px] mx-auto overflow-hidden">
        {/* Sidebar */}
        <StudentSidebar
          currentSection={currentSection}
          onSelectSection={navigateSection}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {/* SECTION 0: PERSONAL DASHBOARD (DEFAULT POST-LOGIN LANDING PAGE) */}
          {currentSection === 'personal-dashboard' && (
            <PersonalDashboardView
              onOpenClassPortal={() => navigateSection('class-portal')}
              onOpenSubject={(subjectId, category) => {
                selectSubject(subjectId, category);
                navigateSection('class-portal');
              }}
            />
          )}

          {/* SECTION 1: CLASS PORTAL */}
          {currentSection === 'class-portal' && (() => {
            const admissionCheck = isStudentAdmissionExpired(profile?.email);
            if (admissionCheck.expired) {
              return (
                <div className="p-8 rounded-2xl bg-slate-900 border border-rose-800/60 text-center space-y-3">
                  <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
                  <h3 className="text-lg font-bold text-white">Admission Validity Expired</h3>
                  <p className="text-xs text-slate-300 max-w-md mx-auto">
                    Your academic admission expired on{' '}
                    <span className="font-mono font-semibold text-rose-300">
                      {admissionCheck.record?.expiryDate}
                    </span>
                    . Access to protected class portal subjects is currently restricted. Please
                    contact the TREDA Administrator to extend your admission validity.
                  </p>
                </div>
              );
            }
            return (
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
                  {academicError && (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 text-left">
                      {academicError}
                    </div>
                  )}
                  {/* Semester Selector across all Semesters */}
                  <SemesterSelector
                    activeSemester={activeSemester}
                    currentSemesterNumber={currentSemesterNumber}
                    semesters={enrolmentSemesters}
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
            );
          })()}

          {/* SECTION 2: EXAM PORTAL */}
          {currentSection === 'exam-portal' && <ExamPortalView />}

          {/* SECTION 3: ADDITIONAL CERTIFICATION PORTAL (Reuses exact Course System) */}
          {currentSection === 'certification' && (
            <div>
              {activeCertLearning ? (
                <CourseLearningEnvironment
                  course={activeCertLearning}
                  onExit={() => setLearningCertCourse(null)}
                />
              ) : activeCertSelected ? (
                <CourseOverviewPage
                  course={activeCertSelected}
                  onBack={() => setSelectedCertCourse(null)}
                  onStartLearning={async (c) => {
                    const detailed = (await loadCourseDetail(c.id)) || c;
                    setSelectedCertCourse(null);
                    setLearningCertCourse(detailed);
                  }}
                />
              ) : (
                <CourseDiscoveryView
                  onOpenCourse={async (c) => {
                    const detailed = (await loadCourseDetail(c.id)) || c;
                    setSelectedCertCourse(detailed);
                  }}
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
