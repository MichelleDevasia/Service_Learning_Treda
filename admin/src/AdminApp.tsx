import React, { useState, useEffect } from 'react';
import { adminAuthService } from './services/adminAuthService';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminLayout } from './components/layout/AdminLayout';
import type { AdminSection } from './components/layout/AdminSidebar';
import { AdminDashboardOverview } from './pages/AdminDashboardOverview';
import { LoginPageCMS } from './pages/cms/LoginPageCMS';
import { AcademicProgramsCMS } from './pages/lms/AcademicProgramsCMS';
import { CourseManagerCMS } from './pages/lms/CourseManagerCMS';
import { AssessmentManagerCMS } from './pages/lms/AssessmentManagerCMS';
import { SessionBookingsCMS } from './pages/operations/SessionBookingsCMS';
import { UserManagerCMS } from './pages/users/UserManagerCMS';
import { AuditLogsCMS } from './pages/users/AuditLogsCMS';

export const AdminApp: React.FC = () => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() =>
    adminAuthService.isAuthenticated()
  );
  const [currentSection, setCurrentSection] = useState<AdminSection>('dashboard');

  useEffect(() => {
    // Check initial auth state
    setIsAuthenticated(adminAuthService.isAuthenticated());
  }, []);

  const handleLoginSuccess = () => {
    setIsAuthenticated(true);
    setCurrentSection('dashboard');
  };

  const handleLogout = () => {
    adminAuthService.logout();
    setIsAuthenticated(false);
  };

  if (!isAuthenticated) {
    return <AdminLoginPage onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <AdminLayout
      currentSection={currentSection}
      onSelectSection={setCurrentSection}
      onLogout={handleLogout}
    >
      {currentSection === 'dashboard' && (
        <AdminDashboardOverview onNavigate={setCurrentSection} />
      )}
      {currentSection === 'cms-login' && <LoginPageCMS />}
      {currentSection === 'academic-lms' && <AcademicProgramsCMS />}
      {currentSection === 'courses-lms' && <CourseManagerCMS />}
      {currentSection === 'assessments' && <AssessmentManagerCMS />}
      {currentSection === 'bookings' && <SessionBookingsCMS />}
      {currentSection === 'users' && <UserManagerCMS />}
      {currentSection === 'audit' && <AuditLogsCMS />}
    </AdminLayout>
  );
};

