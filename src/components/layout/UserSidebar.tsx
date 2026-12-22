import React, { useEffect, useState } from 'react';
import { authService } from '../../services/authService';
import { CERTIFICATES_UPDATED } from '../../services/certificateService';
import { BookOpenCheck, LayoutDashboard, User, X, ExternalLink, GraduationCap } from 'lucide-react';
import { useCourseLearning } from '../../context/CourseLearningContext';

export type UserNavSection = 'courses' | 'overall' | 'live-classes';

interface UserSidebarProps {
  currentSection: UserNavSection;
  onSelectSection: (section: UserNavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const UserSidebar: React.FC<UserSidebarProps> = ({
  currentSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
}) => {
  const { userProfile, enrolledCourseIds, certificates } = useCourseLearning();
  const connected = authService.isBackendConfigured();
  const [liveCount, setLiveCount] = useState<number | null>(null);
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    const refresh = () => {
      authService.request<Array<{ id: string }>>('/api/v1/certificates', { signal: controller.signal })
        .then(rows => { if (!controller.signal.aborted) setLiveCount(rows.length); })
        .catch(() => { if (!controller.signal.aborted) setLiveCount(null); });
    };
    refresh();
    window.addEventListener(CERTIFICATES_UPDATED, refresh);
    return () => {
      controller.abort();
      window.removeEventListener(CERTIFICATES_UPDATED, refresh);
    };
  }, [connected, userProfile.email]);

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        className={`sp-navigation fixed inset-y-0 left-0 z-50 w-72 flex flex-col bg-[#0b141d] border-r border-slate-800 transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-800 lg:hidden">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-teal-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-white">
              Learner Navigation
            </span>
          </div>
          <button
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Profile Summary Card */}
        <div className="p-4 mx-3 my-3 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950/40 border border-teal-900/40 shadow-inner text-left">
          <div className="flex items-center gap-3 mb-2.5">
            <div className="w-11 h-11 rounded-xl bg-teal-950 border border-teal-600/40 text-teal-300 flex items-center justify-center font-bold text-sm shadow">
              {userProfile.name.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <span className="block text-xs font-bold text-white truncate">
                {userProfile.name}
              </span>
              <span className="block text-[11px] text-teal-400 font-medium truncate">
                {userProfile.email}
              </span>
              <span className="block text-[10px] text-slate-400 truncate">
                Certification Track
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-[10px]">
            <div>
              <span className="block text-slate-500 uppercase tracking-wider font-semibold">Enrolled</span>
              <span className="font-semibold text-teal-300">{enrolledCourseIds.length} Courses</span>
            </div>
            <div>
              <span className="block text-slate-500 uppercase tracking-wider font-semibold">Certificates</span>
              <span className="font-semibold text-slate-300">{connected ? liveCount ?? '?' : certificates.length} Earned</span>
            </div>
          </div>
        </div>

        <div className="px-3 py-1 text-left">
          <span className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Learner Navigation
          </span>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          <button aria-pressed={currentSection==='live-classes'} className="flex w-full items-center gap-3 rounded-xl p-3 text-sm text-slate-300 aria-pressed:bg-teal-950 aria-pressed:text-teal-300"
            onClick={()=>{onSelectSection('live-classes');onCloseMobile()}}><BookOpenCheck size={16}/>Live Classes</button>
          {/* 1. Courses Portal */}
          <button aria-current={currentSection === 'courses' ? 'page' : undefined}
            onClick={() => {
              onSelectSection('courses');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-left transition-all duration-200 cursor-pointer group ${
              currentSection === 'courses'
                ? 'bg-teal-600/15 text-teal-300 border border-teal-500/30 font-semibold shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/60 border border-transparent font-medium'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                  currentSection === 'courses'
                    ? 'bg-teal-500/20 text-teal-400'
                    : 'bg-slate-800/80 text-slate-400 group-hover:text-slate-200'
                }`}
              >
                <BookOpenCheck className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <span className="block text-xs leading-tight">Courses Portal</span>
                <span className="block text-[10px] text-slate-400 font-normal truncate">
                  Discovery, Modules, Videos & Learning
                </span>
              </div>
            </div>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                currentSection === 'courses' ? 'bg-teal-500/30 text-teal-300' : 'bg-slate-800 text-slate-400'
              }`}
            >
              Catalogue
            </span>
          </button>

          {/* 2. Overall Dashboard */}
          <button aria-current={currentSection === 'overall' ? 'page' : undefined}
            onClick={() => {
              onSelectSection('overall');
              onCloseMobile();
            }}
            className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-left transition-all duration-200 cursor-pointer group ${
              currentSection === 'overall'
                ? 'bg-teal-600/15 text-teal-300 border border-teal-500/30 font-semibold shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/60 border border-transparent font-medium'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                  currentSection === 'overall'
                    ? 'bg-teal-500/20 text-teal-400'
                    : 'bg-slate-800/80 text-slate-400 group-hover:text-slate-200'
                }`}
              >
                <LayoutDashboard className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <span className="block text-xs leading-tight">Overall Dashboard</span>
                <span className="block text-[10px] text-slate-400 font-normal truncate">
                  Profile, Enrolled, Results & Certificates
                </span>
              </div>
            </div>
          </button>
        </nav>

        {/* Academic Program Notice */}
        <div className="p-3 mx-3 mb-3 rounded-xl bg-slate-950/60 border border-slate-800/80 text-left">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
            <GraduationCap className="w-3.5 h-3.5 text-emerald-400" />
            <span>Academic Programs</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1 leading-snug">
            Are you an enrolled MSW / MSc university student? Contact TREDA Academic Affairs for your institutional login.
          </p>
          <a
            href="https://www.tredabangalore.org/en/"
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-[10px] text-teal-400 hover:underline"
          >
            TREDA Website <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </aside>
    </>
  );
};

