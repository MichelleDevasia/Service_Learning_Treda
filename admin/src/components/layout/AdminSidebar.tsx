import React from 'react';
import {
  LayoutDashboard,
  Paintbrush,
  GraduationCap,
  BookOpen,
  ClipboardCheck,
  CalendarCheck2,
  Users,
  ShieldCheck,
  Building2,
  MessageSquare,
  HelpCircle,
  CalendarClock,
} from 'lucide-react';

export type AdminSection =
  | 'dashboard'
  | 'cms-login'
  | 'academic-lms'
  | 'courses-lms'
  | 'course-feedback'
  | 'assessments'
  | 'quiz-management'
  | 'admission-management'
  | 'bookings'
  | 'users'
  | 'audit';

interface AdminSidebarProps {
  currentSection: AdminSection;
  onSelectSection: (section: AdminSection) => void;
  pendingBadges?: {
    evaluations: number;
    bookings: number;
  };
}

interface NavItem {
  id: AdminSection;
  label: string;
  category: 'Overview' | 'CMS Engine' | 'LMS Administration' | 'Operations' | 'Governance';
  icon: React.ReactNode;
  badge?: number;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  currentSection,
  onSelectSection,
  pendingBadges = { evaluations: 0, bookings: 0 },
}) => {
  const items: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Operational Dashboard',
      category: 'Overview',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      id: 'cms-login',
      label: 'Login Page CMS',
      category: 'CMS Engine',
      icon: <Paintbrush className="w-4 h-4" />,
    },
    {
      id: 'academic-lms',
      label: 'Academic LMS (Students)',
      category: 'LMS Administration',
      icon: <GraduationCap className="w-4 h-4" />,
    },
    {
      id: 'courses-lms',
      label: 'Courses LMS (Community)',
      category: 'LMS Administration',
      icon: <BookOpen className="w-4 h-4" />,
    },
    {
      id: 'course-feedback',
      label: 'Course Feedback',
      category: 'LMS Administration',
      icon: <MessageSquare className="w-4 h-4" />,
    },
    {
      id: 'assessments',
      label: 'Grading & Quizzes',
      category: 'LMS Administration',
      icon: <ClipboardCheck className="w-4 h-4" />,
      badge: pendingBadges.evaluations,
    },
    {
      id: 'quiz-management',
      label: 'Quiz Management',
      category: 'LMS Administration',
      icon: <HelpCircle className="w-4 h-4" />,
    },
    {
      id: 'admission-management',
      label: 'Admission Management',
      category: 'LMS Administration',
      icon: <CalendarClock className="w-4 h-4" />,
    },
    {
      id: 'bookings',
      label: 'Sessions & Doubt Clearing',
      category: 'Operations',
      icon: <CalendarCheck2 className="w-4 h-4" />,
      badge: pendingBadges.bookings,
    },
    {
      id: 'users',
      label: 'User Directory',
      category: 'Governance',
      icon: <Users className="w-4 h-4" />,
    },
    {
      id: 'audit',
      label: 'Audit & System Logs',
      category: 'Governance',
      icon: <ShieldCheck className="w-4 h-4" />,
    },
  ];

  return (
    <aside className="w-64 bg-[#08101a] border-r border-slate-800 flex flex-col shrink-0 select-none min-h-[calc(100vh-4rem)]">
      {/* Institutional Top Indicator */}
      <div className="p-4 border-b border-slate-800/80 bg-slate-900/40">
        <div className="flex items-center gap-2 text-slate-300">
          <Building2 className="w-4 h-4 text-amber-400" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
            TREDA Administration
          </span>
        </div>
        <p className="text-[11px] text-slate-400 mt-1">
          OCD Fathers Society • Est. 1993
        </p>
      </div>

      {/* Navigation List */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {items.map((item) => {
          const isActive = currentSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectSection(item.id)}
              className={`
                w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold
                transition-all duration-150 cursor-pointer
                ${
                  isActive
                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }
              `}
            >
              <div className="flex items-center gap-2.5">
                <span className={isActive ? 'text-amber-400' : 'text-slate-500'}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </div>

              {item.badge !== undefined && item.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* System Build Information Footer */}
      <div className="p-3 border-t border-slate-800 text-[11px] text-slate-500 bg-slate-900/30">
        <div className="flex items-center justify-between">
          <span>{import.meta.env.DEV ? 'Port 5174 (Admin)' : 'Admin Platform'}</span>
          <span className="text-emerald-400 font-mono">v1.0-preview</span>
        </div>
        <div className="text-[10px] text-slate-600 mt-1">
          Connected to Shared Local Store
        </div>
      </div>
    </aside>
  );
};

