import {LivePanel} from '../../components/common/LiveClasses';
import {LiveContext,useClasses} from '../../services/live';
import { authService } from '../../services/authService';
import React, { useState } from 'react';
import {
  CourseLearningProvider,
  useCourseLearning,
} from '../../context/CourseLearningContext';
import { DashboardHeader } from '../../components/layout/DashboardHeader';
import { UserSidebar } from '../../components/layout/UserSidebar';
import type { UserNavSection } from '../../components/layout/UserSidebar';
import { CourseDiscoveryView } from '../../components/user/CoursesPortal/CourseDiscoveryView';
import { CourseOverviewPage } from '../../components/user/CoursesPortal/CourseOverviewPage';
import { CourseLearningEnvironment } from '../../components/user/CoursesPortal/CourseLearningEnvironment';
import { OverallDashboardView } from '../../components/user/OverallDashboard/OverallDashboardView';
import type { Course } from '../../types/course';

const UserDashboardContent: React.FC = () => {
  const { userProfile, courses, loadCourseDetail } = useCourseLearning();

  const live = useClasses(authService);
  const [currentSection, setCurrentSection] = useState<UserNavSection>(window.location.hash==='#live-classes'?'live-classes':'courses');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Sub-navigation within Courses Portal
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [learningCourse, setLearningCourse] = useState<Course | null>(null);

  const activeSelectedCourse = selectedCourse
    ? courses.find((c) => c.id === selectedCourse.id) || selectedCourse
    : null;
  const activeLearningCourse = learningCourse
    ? courses.find((c) => c.id === learningCourse.id) || learningCourse
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--sp-bg)] text-[var(--sp-ink)]">
      <DashboardHeader
        role="user"
        userName={userProfile.name}
        userSubtitle="Professional Certification Track"
        onToggleMobileSidebar={() => setMobileSidebarOpen(!mobileSidebarOpen)}
      />

      <div className="flex-1 flex w-full max-w-[1700px] mx-auto overflow-hidden">
        {/* Learner Sidebar (2 Sections: Courses Portal & Overall Dashboard) */}
        <UserSidebar
          currentSection={currentSection}
          onSelectSection={(sec) => {
            setCurrentSection(sec);
            if (sec==='live-classes' || window.location.hash==='#live-classes') {
              window.history.replaceState(null,'', '#'+sec);
            }
            // Reset course learning subviews if changing section
            setSelectedCourse(null);
            setLearningCourse(null);
          }}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        {/* Main Content Area */}
        <LiveContext.Provider value={live.rows}>
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <LivePanel rows={live.rows} error={live.error} show={currentSection==='live-classes'}/>
          {/* SECTION 1: COURSES PORTAL */}
          {currentSection === 'courses' && (
            <div>
              {activeLearningCourse ? (
                <CourseLearningEnvironment
                  course={activeLearningCourse}
                  onExit={() => setLearningCourse(null)}
                />
              ) : activeSelectedCourse ? (
                <CourseOverviewPage
                  course={activeSelectedCourse}
                  onBack={() => setSelectedCourse(null)}
                  onStartLearning={async (c) => {
                    const detailed = (await loadCourseDetail(c.id)) || c;
                    setSelectedCourse(null);
                    setLearningCourse(detailed);
                  }}
                />
              ) : (
                <CourseDiscoveryView
                  onOpenCourse={async (c) => {
                    const detailed = (await loadCourseDetail(c.id)) || c;
                    setSelectedCourse(detailed);
                  }}
                />
              )}
            </div>
          )}

          {/* SECTION 2: OVERALL DASHBOARD */}
          {currentSection === 'overall' && (
            <div>
              {learningCourse ? (
                <CourseLearningEnvironment
                  course={learningCourse}
                  onExit={() => setLearningCourse(null)}
                />
              ) : (
                <OverallDashboardView
                  onOpenLearning={(c) => setLearningCourse(c)}
                />
              )}
            </div>
          )}
        </main>
        </LiveContext.Provider>
      </div>
    </div>
  );
};

export const UserDashboard: React.FC = () => {
  return (
    <CourseLearningProvider>
      <UserDashboardContent />
    </CourseLearningProvider>
  );
};
