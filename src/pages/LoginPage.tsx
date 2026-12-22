import { authService } from '../services/authService';
import type { LoginPageContent } from '../types/loginPage';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUpRight, GraduationCap, Users } from 'lucide-react';
import './LoginPage.css';
import { UserLoginForm } from '../components/auth/UserLoginForm';
import { StudentLoginForm } from '../components/auth/StudentLoginForm';
import seminar from '../assets/treda-seminar-hero.jpg';
import { Footer } from '../components/common/Footer';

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
  const student = searchParams.get('role') === 'student';
  const hint = student ? content?.studentHint : content?.userHint;

  return (
    <main className="portal-login">
      <aside className="login-story" aria-label="TREDA Bangalore">
        <img src={content?.heroImageUrl || seminar} alt="" />
        <div>
          <p>Service Learning</p>
          <h2>{content?.heroTagline || 'Learning that empowers. Knowledge that transforms.'}</h2>
          <a href="https://www.tredabangalore.org/en/" target="_blank" rel="noreferrer">
            About TREDA <ArrowUpRight size={17} aria-hidden="true" />
          </a>
        </div>
      </aside>
      <section className="login-pane" aria-labelledby="login-title">
        <div className="login-inner">
          <header>
            <img src={content?.logoUrl || tredaLogo} alt="TREDA Bangalore" />
            <h1 id="login-title">Welcome back</h1>
          </header>
          <div className="login-roles" role="group" aria-label="Account type">
            <button aria-pressed={!student} onClick={() => setSearchParams({role:'user'})}>
              <Users size={17} />Community
            </button>
            <button aria-pressed={student} onClick={() => setSearchParams({role:'student'})}>
              <GraduationCap size={19} />Student
            </button>
          </div>
          {student ? <StudentLoginForm /> : <UserLoginForm />}
        </div>
        <Footer loginContent={content} compact hint={hint} />
      </section>
    </main>
  );
};
