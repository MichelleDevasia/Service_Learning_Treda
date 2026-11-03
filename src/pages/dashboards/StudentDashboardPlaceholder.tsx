import React from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, LogOut, ArrowRight, AlertCircle } from 'lucide-react';
import { authService } from '../../services/authService';
import tredaLogo from '../../assets/treda-logo.jpg';

export const StudentDashboardPlaceholder: React.FC = () => {
  const navigate = useNavigate();
  const user = authService.getCurrentUser();

  const handleLogout = () => {
    authService.logout();
    navigate('/login?role=student', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0b1219] text-slate-100">
      <header className="w-full py-4 px-6 border-b border-slate-800 bg-slate-950/70 backdrop-blur-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={tredaLogo}
              alt="TREDA Logo"
              className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 border border-slate-700"
            />
            <div className="text-left">
              <span className="block text-xs font-bold tracking-tight text-white uppercase">
                TREDA BANGALORE
              </span>
              <span className="block text-[10px] text-teal-400 font-semibold tracking-wider">
                STUDENT & ACADEMIC PORTAL
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex flex-col items-end text-xs">
              <span className="font-semibold text-slate-200">{user?.name}</span>
              <span className="text-[11px] text-teal-400 uppercase tracking-wider font-mono">
                ID: {user?.studentId || 'TREDA-STU-2026-08'}
              </span>
            </div>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-700 hover:border-rose-600/80 hover:bg-rose-950/20 text-slate-300 hover:text-rose-200 text-xs font-medium transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto p-6 sm:p-10 flex flex-col justify-center">
        <div className="p-8 sm:p-12 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-2xl text-left relative overflow-hidden">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 rounded-2xl bg-teal-950/60 border border-teal-700/40 text-teal-400">
              <GraduationCap className="w-7 h-7" />
            </div>
            <div>
              <span className="text-xs uppercase font-bold tracking-wider text-teal-400">
                Phase 1 Delivery Milestone
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
                Student Authentication Verified
              </h1>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/80 space-y-2 mb-6">
            <p className="text-xs text-slate-300">
              <strong className="text-white">Enrolled Student:</strong> {user?.name} ({user?.email})
            </p>
            <p className="text-xs text-slate-300">
              <strong className="text-white">Assigned Student ID:</strong> {user?.studentId || 'TREDA-STU-2026-08'}
            </p>
            <p className="text-xs text-slate-300">
              <strong className="text-white">Academic Track:</strong> {user?.department || 'MSc in Counselling Psychology (Affiliated with Martin Luther Christian University)'}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-teal-950/20 border border-teal-800/40 text-teal-200 text-xs flex items-start gap-3 mb-8">
            <AlertCircle className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-semibold text-teal-300">Milestone Notice:</span> University curriculum syllabi, fieldwork logbooks, case supervision schedules, and assignment submission portals will be integrated in subsequent milestones. The role-based route guard and student credentials verification have been successfully confirmed.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-800">
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out to Role Selection</span>
            </button>
            <a
              href="https://www.tredabangalore.org/en/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl border border-slate-700 hover:border-emerald-500 text-slate-300 hover:text-white text-xs font-medium transition-colors"
            >
              <span>Visit TREDA Academic Institute</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </main>

      <footer className="w-full py-4 text-center text-xs text-slate-500 border-t border-slate-900">
        TREDA Educational Portal • Enrolled Student Node
      </footer>
    </div>
  );
};
