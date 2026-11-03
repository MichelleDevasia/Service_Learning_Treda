import React from 'react';
import { useNavigate } from 'react-router-dom';
import { User, LogOut, ArrowRight, AlertCircle } from 'lucide-react';
import { authService } from '../../services/authService';
import tredaLogo from '../../assets/treda-logo.jpg';

export const UserDashboardPlaceholder: React.FC = () => {
  const navigate = useNavigate();
  const user = authService.getCurrentUser();

  const handleLogout = () => {
    authService.logout();
    navigate('/login?role=user', { replace: true });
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
              <span className="block text-[10px] text-emerald-400 font-semibold tracking-wider">
                LEARNER & COMMUNITY PORTAL
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex flex-col items-end text-xs">
              <span className="font-semibold text-slate-200">{user?.name}</span>
              <span className="text-[11px] text-emerald-400 uppercase tracking-wider font-mono">
                ROLE: {user?.role}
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
            <div className="p-3 rounded-2xl bg-emerald-950/60 border border-emerald-700/40 text-emerald-400">
              <User className="w-7 h-7" />
            </div>
            <div>
              <span className="text-xs uppercase font-bold tracking-wider text-emerald-400">
                Phase 1 Delivery Milestone
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
                Learner Authentication Verified
              </h1>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800/80 space-y-2 mb-6">
            <p className="text-xs text-slate-300">
              <strong className="text-white">Authenticated Learner:</strong> {user?.name} ({user?.email})
            </p>
            <p className="text-xs text-slate-300">
              <strong className="text-white">Account Username:</strong> {user?.username}
            </p>
            <p className="text-xs text-slate-300">
              <strong className="text-white">Assigned Role:</strong> Standard User / Public Learner
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-800/40 text-emerald-200 text-xs flex items-start gap-3 mb-8">
            <AlertCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-semibold text-emerald-300">Milestone Notice:</span> General course catalogs, seminar bookings, and public psychology resource libraries will be integrated in subsequent milestones. The role-based route guard and session state have been successfully confirmed.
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
              <span>Explore TREDA Public Courses</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </main>

      <footer className="w-full py-4 text-center text-xs text-slate-500 border-t border-slate-900">
        TREDA Educational Portal • Learner Environment
      </footer>
    </div>
  );
};
