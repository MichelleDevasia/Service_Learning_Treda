import { authService } from '../services/authService';
import type { LoginPageContent } from '../types/loginPage';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RoleSelector } from '../components/auth/RoleSelector';
import { UserLoginForm } from '../components/auth/UserLoginForm';
import { StudentLoginForm } from '../components/auth/StudentLoginForm';
import { AuthLeftPanel } from '../components/auth/AuthLeftPanel';
import { Footer } from '../components/common/Footer';
import type { UserRole } from '../types/auth';
import tredaLogo from '../assets/treda-logo.jpg';

export const LoginPage: React.FC = () => {
  const [content, setContent] = useState<LoginPageContent | null>(null);
  useEffect(() => {
    if (!authService.isBackendConfigured()) return;
    const controller = new AbortController();
    authService.request<{ content: LoginPageContent | null }>('/api/v1/public/login-page', { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setContent(result.content); })
      .catch(() => {}); // Bundled branding stays available if the CMS cannot be reached.
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!content?.siteTitle) return;
    const title = document.title;
    document.title = content.siteTitle;
    return () => { document.title = title; };
  }, [content?.siteTitle]);

  const [searchParams, setSearchParams] = useSearchParams();
  const initialRoleParam = searchParams.get('role') as UserRole;
  
  const [currentRole, setCurrentRole] = useState<UserRole>(
    ['user', 'student'].includes(initialRoleParam) ? initialRoleParam : 'user'
  );

  // Sync role changes with query param without full page reload
  const handleRoleChange = (newRole: UserRole) => {
    setCurrentRole(newRole);
    setSearchParams({ role: newRole });
  };

  useEffect(() => {
    const roleParam = searchParams.get('role') as UserRole;
    if (['user', 'student'].includes(roleParam) && roleParam !== currentRole) {
      setCurrentRole(roleParam);
    }
  }, [searchParams]);

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1219] text-slate-100 selection:bg-emerald-600 selection:text-white">
      {/* Main Split-Screen Container */}
      <main className="flex-1 flex flex-col lg:flex-row w-full max-w-[1700px] mx-auto">
        {/* Left Section: Organisational Storytelling & Visual Introduction */}
        <section
          aria-label="TREDA Educational Introduction"
          className="w-full lg:w-[54%] xl:w-[56%] flex shrink-0"
        >
          <AuthLeftPanel content={content} />
        </section>

        {/* Right Section: Authentication Card */}
        <section
          aria-label="User Authentication"
          className="w-full lg:w-[46%] xl:w-[44%] flex flex-col justify-center items-center p-4 sm:p-8 lg:p-12 xl:p-14 relative z-10"
        >
          <div className="w-full max-w-md mx-auto">
            {/* Mobile Header Branding (visible only on small screens when left panel scrolls off) */}
            <div className="lg:hidden flex items-center justify-center gap-3 mb-6 pt-2">
              <img
                src={content?.logoUrl || tredaLogo}
                alt="TREDA Logo"
                className="w-10 h-10 rounded-xl object-contain bg-white p-1 border border-slate-700 shadow"
              />
              <div className="text-left">
                <span className="block text-sm font-bold tracking-tight text-white uppercase">
                  {content?.siteTitle || "TREDA BANGALORE"}
                </span>
                <span className="block text-[11px] text-emerald-400 font-medium">
                  {content?.organizationName || "Educational & Training Portal"}
                </span>
              </div>
            </div>

            {/* Authentication Glass Card */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl relative overflow-hidden">
              {/* Subtle top ambient glow */}
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-1 bg-gradient-to-r from-transparent via-emerald-500 to-transparent opacity-80" />

              {/* Title & Welcome */}
              <div className="text-center mb-6">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                  Welcome to Portal Sign In
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  {(currentRole === "student" ? content?.studentHint : content?.userHint) ||
                    "Select your role to access training materials and resources"}
                </p>
              </div>

              {/* 2-Mode Role Switcher (Student & User only) */}
              <RoleSelector
                currentRole={currentRole}
                onRoleChange={handleRoleChange}
              />

              {/* Dynamic Authentication Form Container */}
              <div className="mt-4 transition-all duration-300">
                {currentRole === 'user' && (
                  <div
                    id="panel-user"
                    role="tabpanel"
                    aria-labelledby="tab-user"
                    className="animate-in fade-in duration-200"
                  >
                    <UserLoginForm />
                  </div>
                )}

                {currentRole === 'student' && (
                  <div
                    id="panel-student"
                    role="tabpanel"
                    aria-labelledby="tab-student"
                    className="animate-in fade-in duration-200"
                  >
                    <StudentLoginForm />
                  </div>
                )}
              </div>
            </div>

            {/* Security and compliance note under the card */}
            <div className="mt-4 text-center">
              <p className="text-[11px] text-slate-500">
                Protected by Security CAPTCHA & TLS 1.3 encryption. Authorised academic and learner use only.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Global Professional Footer */}
      <Footer loginContent={content} />
    </div>
  );
};
