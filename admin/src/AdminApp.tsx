import {LiveClasses} from './pages/LiveClasses';
import { FacultyWorkspace } from './pages/FacultyWorkspace';
import { useDashboardSummary } from './services/adminOperations';
import React, { useState, useEffect } from 'react';
import { adminAuthService } from './services/adminAuthService';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminActivateAccountPage } from './pages/AdminActivateAccountPage';
import { AdminResetPasswordPage } from './pages/AdminResetPasswordPage';
import { AdminLayout } from './components/layout/AdminLayout';
import type { AdminSection } from './components/layout/AdminSidebar';
import { AdminDashboardOverview } from './pages/AdminDashboardOverview';
import { LoginPageCMS } from './pages/cms/LoginPageCMS';
import { PublicationsCMS } from './pages/cms/PublicationsCMS';
import { AcademicProgramsCMS } from './pages/lms/AcademicProgramsCMS';
import { CertificateLibrary } from './pages/lms/CertificateLibrary';
import { CourseManagerCMS } from './pages/lms/CourseManagerCMS';
import { CourseFeedbackCMS } from './pages/lms/CourseFeedbackCMS';
import { AssessmentManagerCMS } from './pages/lms/AssessmentManagerCMS';
import { QuizManagementCMS } from './pages/lms/QuizManagementCMS';
import { AdmissionManagementCMS } from './pages/lms/AdmissionManagementCMS';
import { SessionBookingsCMS } from './pages/operations/SessionBookingsCMS';
import { EnrolledStudents } from './pages/EnrolledStudents';
import { UserManagerCMS } from './pages/users/UserManagerCMS';
import { AuditLogsCMS } from './pages/users/AuditLogsCMS';

export const AdminApp: React.FC = () => {
  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname);
  const [isCheckingSession, setIsCheckingSession] = useState<boolean>(() =>
    adminAuthService.isBackendConfigured() &&
    !['/activate-account', '/reset-password'].includes(window.location.pathname)
  );
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() =>
    adminAuthService.isAuthenticated()
  );
  const [currentSection, setCurrentSection] = useState<AdminSection>('dashboard');
  const faculty = adminAuthService.getCurrentAdmin()?.isFaculty;
  const dashboard = useDashboardSummary(
    isAuthenticated && !faculty && !isCheckingSession && currentPath === '/' && adminAuthService.isBackendConfigured(),
    currentSection,
  );

  const navigateToLogin = () => {
    window.history.replaceState({}, '', '/');
    setCurrentPath('/');
  };

  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  useEffect(() => {
    if (['/activate-account', '/reset-password'].includes(currentPath)) {
      return;
    }
    if (!adminAuthService.isBackendConfigured()) {
      setIsAuthenticated(adminAuthService.isAuthenticated());
      return;
    }
    let mounted = true;
    adminAuthService.refreshSession().then((adminUser) => {
      if (!mounted) return;
      setIsAuthenticated(!!adminUser);
      setIsCheckingSession(false);
    }).catch(() => {
      if (mounted) setSessionUnavailable(true);
    });
    return () => {
      mounted = false;
    };
  }, [currentPath]);

  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
    setCurrentSection('dashboard');
  };

  const handleLogout = async () => {
    dashboard.clear();
    await adminAuthService.logout();
    setIsAuthenticated(false);
  };

  if (currentPath === '/activate-account') {
    return <AdminActivateAccountPage onReturnToLogin={navigateToLogin} />;
  }

  if (currentPath === '/reset-password') {
    return <AdminResetPasswordPage onReturnToLogin={navigateToLogin} />;
  }

  if (sessionUnavailable) {
    return <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 p-6 text-center text-slate-200">
      <p role="alert">Unable to reach the TREDA server to verify your session.</p>
      <button className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-slate-950"
        onClick={() => window.location.reload()}>Retry connection</button>
    </main>;
  }

  if (isCheckingSession) {
    return (
      <div className="min-h-screen bg-[#070d14] text-slate-300 flex items-center justify-center text-sm">
        Verifying administrator session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AdminLoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  if (faculty) return <FacultyWorkspace logout={handleLogout} />;

  return (
    <AdminLayout
      currentSection={currentSection}
      onSelectSection={setCurrentSection}
      onLogout={handleLogout}
      pendingEvaluations={dashboard.summary?.stats.pendingEvaluations}
    >
      {currentSection === 'dashboard' && (
        <AdminDashboardOverview onNavigate={setCurrentSection} dashboard={dashboard} />
      )}
      {currentSection.startsWith('live-') && <LiveClasses key={currentSection} page={currentSection}/>}
      {currentSection === 'cms-login' && <LoginPageCMS />}
      {currentSection === 'publications' && <PublicationsCMS />}
      {currentSection === 'academic-lms' && <AcademicProgramsCMS />}
      {currentSection === 'certificate-templates' && <CertificateLibrary />}
      {currentSection === 'courses-lms' && <CourseManagerCMS />}
      {currentSection === 'course-feedback' && <CourseFeedbackCMS />}
      {currentSection === 'assessments' && <AssessmentManagerCMS />}
      {currentSection === 'quiz-management' && <QuizManagementCMS />}
      {currentSection === 'admission-management' && <AdmissionManagementCMS />}
      {currentSection === 'bookings' && <SessionBookingsCMS />}
      {currentSection === 'enrolled-students' && <EnrolledStudents />}
      {currentSection === 'users' && <UserManagerCMS />}
      {currentSection === 'audit' && <AuditLogsCMS />}
    </AdminLayout>
  );
};
