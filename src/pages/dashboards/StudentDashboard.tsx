import { useStudentText } from '../../i18n/useStudentText';
import { StudentLanguageProvider } from '../../i18n/StudentLanguage';
import {LivePanel} from '../../components/common/LiveClasses';
import {LiveContext,useClasses} from '../../services/live';
import { ProfileEditor } from '../../components/common/ProfileEditor';
import { authService } from '../../services/authService';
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
  'live-classes',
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
  const ui = useStudentText();
  const {
    profile,
    subjects,
    activeSemester,
    currentSemesterNumber,
    enrolmentSemesters,
    academicError,
    setSemester,
    activeSubject,
    activeCategory,
    selectSubject,
    calendarEvents,
    calendarEntries,
    reloadClassSessions,
  } = useStudentPortal();

  const [examQuizId, setExamQuizId] = useState<string>();
  const live = useClasses(authService);
  const [currentSection, setCurrentSection] = useState<StudentNavSection>(
    getInitialStudentSection,
  );
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const navigateSection = (sec: StudentNavSection) => {
    if (sec==='attendance' && authService.isBackendConfigured()) reloadClassSessions();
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
  const [editingProfile, setEditingProfile] = useState(false);
  const { courses: certCourses, loadCourseDetail, acceptSavedProfile } = useCourseLearning();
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
  const creditsBySemester: Record<number, number> = {};
  for (const subject of subjects) creditsBySemester[subject.semester] = (creditsBySemester[subject.semester] ?? 0) + subject.credits;

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1219] text-slate-100">
      <DashboardHeader
        role="student"
        userName={profile.name}
        userSubtitle={[profile.studentId && 'ID ' + profile.studentId, profile.programmeCode, profile.currentSemester].filter(Boolean).join(' / ')}
        avatarUrl={profile.avatarUrl}
        announcements={calendarEvents.filter(event => event.category === 'announcement')
          .sort((a, b) => b.date.localeCompare(a.date))}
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
        <LiveContext.Provider value={live.rows}>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <LivePanel rows={live.rows} error={live.error} show={currentSection==='live-classes'}/>
          {currentSection === 'personal-dashboard' && authService.isBackendConfigured() && (
            <div className="mb-4 flex justify-end">
              <button className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm text-teal-300"
                onClick={() => setEditingProfile(true)}>{ui("Edit Profile")}</button>
              {editingProfile && <ProfileEditor client={authService} onSaved={acceptSavedProfile}
                onClose={() => setEditingProfile(false)} />}
            </div>
          )}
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
                  key={activeSubject.id + ':' + activeCategory}
                  subject={activeSubject}
                  initialCategory={activeCategory}
                  highlightedQuizId={examQuizId}
                  onBack={() => selectSubject(null)}
                />
              ) : (
                /* Class Portal Home: Semester Navigation, Calendar Toggle, Subject Cards */
                <div className="space-y-6">
                  {academicError && (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 text-left">
                      {ui(academicError)}
                    </div>
                  )}
                  {/* Semester Selector across all Semesters */}
                  <SemesterSelector
                    activeSemester={activeSemester}
                    currentSemesterNumber={currentSemesterNumber}
                    semesters={enrolmentSemesters}
                    dates={calendarEntries}
                    creditsBySemester={creditsBySemester}
                    onSelectSemester={setSemester}
                  />

                  {/* Class Portal View Switcher (Subjects vs Academic Calendar) */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900 border border-slate-800">
                    <div className="text-left">
                      <h3 className="text-sm font-bold text-white">
                        {classPortalSubView === 'subjects'
                          ? `${ui('Semester')} ${activeSemester} ${ui('Subjects')} (${semesterSubjects.length} ${ui('Courses Assigned')})`
                          : ui('Master Academic Calendar & Timetable')}
                      </h3>
                      <span className="text-xs text-slate-400">
                        {classPortalSubView === 'subjects'
                          ? ui('Click any subject folder to access videos, assignments, documents, and the chapter mind map.')
                          : ui('Interactive schedule with classes, examination deadlines, and personal to-do list.')}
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
                        <span>{ui("Subject Folders")}</span>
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
                        <span>{ui("Academic Calendar")}</span>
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
          {currentSection === 'exam-portal' && <ExamPortalView openQuiz={(subjectId, quizId) => {
            setExamQuizId(quizId);
            selectSubject(subjectId, 'quizzes');
            navigateSection('class-portal');
          }} />}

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
        </LiveContext.Provider>
      </div>
    </div>
  );
};

export const StudentDashboard: React.FC = () => {
  return (
    <StudentLanguageProvider>
    <CourseLearningProvider>
      <StudentPortalProvider>
        <StudentDashboardContent />
      </StudentPortalProvider>
    </CourseLearningProvider>
    </StudentLanguageProvider>
  );
};
