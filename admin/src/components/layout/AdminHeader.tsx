import React from 'react';
import { ExternalLink, LogOut, Bell, Shield, UserCheck } from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';
import tredaLogo from '../../assets/treda-logo.jpg';

interface AdminHeaderProps {
  onLogout: () => void;
  activeSectionTitle?: string;
}

export const AdminHeader: React.FC<AdminHeaderProps> = ({ onLogout, activeSectionTitle = 'Console' }) => {
  const currentAdmin = adminAuthService.getCurrentAdmin();
  const portalUrl = import.meta.env.VITE_PORTAL_URL || 'http://localhost:5173';

  return (
    <header className="h-16 bg-slate-900/90 border-b border-slate-800 sticky top-0 z-30 px-4 sm:px-6 flex items-center justify-between backdrop-blur-md">
      {/* Left: Branding & Section Title */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2.5">
          <img
            src={tredaLogo}
            alt="TREDA Logo"
            className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 border border-slate-700 shadow"
          />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                TREDA Admin Platform
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-950/80 text-emerald-400 border border-emerald-800/40">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live CMS
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              Central Content Management & Academic LMS Directorate
            </p>
          </div>
        </div>

        <div className="hidden md:block h-5 w-[1px] bg-slate-800 mx-2" />

        <div className="hidden md:block">
          <span className="text-sm font-semibold text-white tracking-wide">
            {activeSectionTitle}
          </span>
        </div>
      </div>

      {/* Right: Actions & Admin Profile */}
      <div className="flex items-center gap-3">
        {/* Quick link to Educational Portal */}
        <a
          href={portalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors"
          title="Open Public Educational Portal (Student & User)"
        >
          <span>Open Public Portal</span>
          <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
        </a>

        {/* Notifications Icon */}
        <button
          type="button"
          className="relative p-2 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
          title="Administrative System Alerts"
        >
          <Bell className="w-4 h-4" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500" />
        </button>

        {/* Admin User Badge */}
        <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-600 to-amber-400 flex items-center justify-center text-slate-950 font-bold text-xs shadow">
            <Shield className="w-4 h-4 text-slate-950" />
          </div>
          <div className="hidden lg:block text-left">
            <div className="text-xs font-bold text-white flex items-center gap-1">
              <span>{currentAdmin?.name || 'Administrator'}</span>
              <UserCheck className="w-3 h-3 text-emerald-400" />
            </div>
            <div className="text-[10px] text-amber-400/90 font-medium">
              Super Admin • Directorate
            </div>
          </div>
        </div>

        {/* Sign Out Button */}
        <button
          type="button"
          onClick={onLogout}
          className="p-2 sm:px-3 sm:py-1.5 rounded-xl bg-slate-800 hover:bg-rose-950/40 text-slate-400 hover:text-rose-400 border border-slate-700 hover:border-rose-900 transition-colors flex items-center gap-1.5 text-xs font-medium cursor-pointer"
          title="Sign out of Administrator Console"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
};

