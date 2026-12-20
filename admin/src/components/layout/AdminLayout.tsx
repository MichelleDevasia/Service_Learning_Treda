import { usePendingBookings } from '../../services/usePendingBookings';
import { adminAuthService } from '../../services/adminAuthService';
import React from 'react';
import { AdminHeader } from './AdminHeader';
import { AdminSidebar, type AdminSection } from './AdminSidebar';
import { adminDataService } from '../../services/adminDataService';

interface AdminLayoutProps {
  currentSection: AdminSection;
  onSelectSection: (section: AdminSection) => void;
  onLogout: () => void;
  children: React.ReactNode;
  pendingEvaluations?: number;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  currentSection,
  onSelectSection,
  onLogout,
  children,
  pendingEvaluations,
}) => {
  const stats = adminDataService.getDashboardStats();
  const pendingBookings = usePendingBookings();

  const sectionTitles: Record<AdminSection, string> = {
    'live-all':'All Classes', 'live-overview':'Live Classes', 'live-schedule':'Schedule Class', 'live-now':'Live Now',
    dashboard: 'Operational Dashboard',
    'cms-login': 'Login Page Content Management System',
    'academic-lms': 'Academic Programs & Curricula (Student LMS)',
    'courses-lms': 'Course Catalogue & Bunny Stream Videos (Community LMS)',
    publications: 'Journals & Newsletters',
    'certificate-templates': 'Certificate Template Library',
    'course-feedback': 'Course Feedback Management',
    assessments: 'Assessments, Grading & Quizzes',
    'quiz-management': 'Quiz Management & Question Bank',
    'admission-management': 'Student Admission & Expiry Management',
    bookings: '1-on-1 Sessions & Consultation Scheduling',
    'enrolled-students': 'Enrolled Students',
    users: 'Identity Governance & User Directory',
    audit: 'Administrative Audit Trails & Logs',
  };

  return (
    <div className="min-h-screen bg-[#070d14] text-slate-100 flex flex-col font-sans">
      {/* Sticky Top Header */}
      <AdminHeader onLogout={onLogout} activeSectionTitle={sectionTitles[currentSection]} />

      {/* Main Split Body: Sidebar + Main Content */}
      <div className="flex-1 flex overflow-hidden">
        <AdminSidebar
          currentSection={currentSection}
          onSelectSection={onSelectSection}
          pendingBadges={{
            evaluations: adminAuthService.isBackendConfigured() ? pendingEvaluations ?? 0 : stats.pendingEvaluations,
            bookings: adminAuthService.isBackendConfigured() ? pendingBookings?.totalCount ?? 0 : stats.pendingBookings,
          }}
        />

        {/* Scrollable Center Canvas */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          {children}
        </main>
      </div>
    </div>
  );
};

