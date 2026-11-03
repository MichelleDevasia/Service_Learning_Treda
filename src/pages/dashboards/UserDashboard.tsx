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
  const { userProfile } = useCourseLearning();

  const [currentSection, setCurrentSection] = useState<UserNavSection>('courses');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Sub-navigation within Courses Portal
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [learningCourse, setLearningCourse] = useState<Course | null>(null);

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1219] text-slate-100">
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
            // Reset course learning subviews if changing section
            setSelectedCourse(null);
            setLearningCourse(null);
          }}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          {/* SECTION 1: COURSES PORTAL */}
          {currentSection === 'courses' && (
            <div>
              {learningCourse ? (
                <CourseLearningEnvironment
                  course={learningCourse}
                  onExit={() => setLearningCourse(null)}
                />
              ) : selectedCourse ? (
                <CourseOverviewPage
                  course={selectedCourse}
                  onBack={() => setSelectedCourse(null)}
                  onStartLearning={(c) => {
                    setSelectedCourse(null);
                    setLearningCourse(c);
                  }}
                />
              ) : (
                <CourseDiscoveryView
                  onOpenCourse={(c) => setSelectedCourse(c)}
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
