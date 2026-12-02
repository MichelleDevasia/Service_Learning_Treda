import React from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Bell, Shield, GraduationCap, User, Menu } from 'lucide-react';
import { authService } from '../../services/authService';
import tredaLogo from '../../assets/treda-logo.jpg';

interface DashboardHeaderProps {
  role: 'student' | 'user' | 'admin';
  userName: string;
  userSubtitle: string;
  avatarUrl?: string;
  onToggleMobileSidebar?: () => void;
}

export const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  role,
  userName,
  userSubtitle,
  avatarUrl,
  onToggleMobileSidebar,
}) => {
  const navigate = useNavigate();

  const handleLogout = async () => {
    await authService.logout();
    navigate(`/login?role=${role}`, { replace: true });
  };

  const roleMeta = {
    student: {
      badge: 'Academic Student Portal',
      badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
      icon: <GraduationCap className="w-3.5 h-3.5 text-emerald-400" />,
    },
    user: {
      badge: 'Certification Learner Portal',
      badgeColor: 'bg-teal-500/10 text-teal-300 border-teal-500/30',
      icon: <User className="w-3.5 h-3.5 text-teal-300" />,
    },
    admin: {
      badge: 'Administration Portal',
      badgeColor: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      icon: <Shield className="w-3.5 h-3.5 text-amber-300" />,
    },
  }[role];

  return (
    <header className="sticky top-0 z-30 w-full border-b border-slate-800 bg-[#0a1219]/90 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Left: Mobile hamburger & Institutional Branding */}
        <div className="flex items-center gap-3 sm:gap-4">
          {onToggleMobileSidebar && (
            <button
              onClick={onToggleMobileSidebar}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/80 lg:hidden cursor-pointer focus:outline-none"
              aria-label="Toggle navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}

          <div className="flex items-center gap-3">
            <img
              src={tredaLogo}
              alt="TREDA Official Logo"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-contain bg-white p-1 border border-slate-700 shadow-sm shrink-0"
            />
            <div className="text-left">
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-bold tracking-tight text-white uppercase font-sans">
                  TREDA BANGALORE
                </span>
                <span className={`hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${roleMeta.badgeColor}`}>
                  {roleMeta.icon}
                  {roleMeta.badge}
                </span>
              </div>
              <span className="block text-[10px] sm:text-[11px] text-slate-400 truncate max-w-[200px] sm:max-w-none">
                Training and Research Development Association
              </span>
            </div>
          </div>
        </div>

        {/* Right: Quick actions, Profile chip, Sign Out */}
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="hidden sm:flex items-center gap-2 text-slate-400 hover:text-slate-200 p-2 rounded-xl border border-slate-800 bg-slate-900/50">
            <Bell className="w-4 h-4 text-emerald-400" />
            <span className="text-[11px] font-medium text-slate-300">Announcements</span>
          </div>

          {/* User Profile Summary */}
          <div className="flex items-center gap-2.5 pl-2 sm:pl-3 border-l border-slate-800">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={userName}
                className="w-8 h-8 rounded-full object-cover border border-emerald-500/40 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-emerald-950/80 border border-emerald-700/50 text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                {userName.charAt(0)}
              </div>
            )}

            <div className="hidden md:flex flex-col text-left">
              <span className="text-xs font-semibold text-slate-200 leading-tight">
                {userName}
              </span>
              <span className="text-[11px] text-slate-400 font-medium leading-tight">
                {userSubtitle}
              </span>
            </div>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-700 hover:border-rose-600/70 hover:bg-rose-950/20 text-slate-300 hover:text-rose-300 text-xs font-medium transition-colors cursor-pointer ml-1 sm:ml-2"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

