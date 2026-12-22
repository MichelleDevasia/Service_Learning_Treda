import { useStudentText } from '../../i18n/useStudentText';
import { attendanceCounts } from '../../types/classSession';
import { authService } from '../../services/authService';
import React from 'react';
import {
  GraduationCap,
  LayoutDashboard,
  BookOpen,
  FileCheck2,
  Award,
  Trophy,
  Newspaper,
  CalendarCheck2,
  X,
  ExternalLink,
} from 'lucide-react';
import { useStudentPortal } from '../../context/StudentPortalContext';

export type StudentNavSection =
  | 'live-classes'
  | 'personal-dashboard'
  | 'class-portal'
  | 'exam-portal'
  | 'certification'
  | 'achievements'
  | 'publications'
  | 'attendance';

interface StudentSidebarProps {
  currentSection: StudentNavSection;
  onSelectSection: (section: StudentNavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  id: StudentNavSection;
  label: string;
  badge?: string;
  icon: React.ReactNode;
  description: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'personal-dashboard',
    label: 'Personal Dashboard',
    badge: 'Home',
    icon: <LayoutDashboard className="w-4 h-4" />,
    description: 'Timetable, Calendar, Deadlines, Holidays & To-do',
  },
  {
    id: 'live-classes', label:'Live Classes', icon:<CalendarCheck2 size={16}/>, description:'Upcoming and live sessions',
  },
  {
    id: 'class-portal',
    label: 'Class Portal',
    badge: 'Core',
    icon: <BookOpen className="w-4 h-4" />,
    description: 'Semesters 1–4, Subjects, Videos & Mind Map',
  },
  {
    id: 'exam-portal',
    label: 'Exam Portal',
    badge: 'Tests',
    icon: <FileCheck2 className="w-4 h-4" />,
    description: 'Scheduled Examinations & Results',
  },
  {
    id: 'certification',
    label: 'Additional Certification',
    badge: 'Open',
    icon: <Award className="w-4 h-4" />,
    description: 'Professional Certificates & Courses',
  },
  {
    id: 'achievements',
    label: 'Achievement Dashboard',
    icon: <Trophy className="w-4 h-4" />,
    description: 'Academic Results, Certifications & Remarks',
  },
  {
    id: 'publications',
    label: 'Journals & Newsletters',
    icon: <Newspaper className="w-4 h-4" />,
    description: 'TREDA Research & Publications',
  },
  {
    id: 'attendance',
    label: 'Attendance',
    badge: '88.5%',
    icon: <CalendarCheck2 className="w-4 h-4" />,
    description: 'Lectures Attended & Subject Records',
  },
];

export const StudentSidebar: React.FC<StudentSidebarProps> = ({
  currentSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
}) => {
  const ui = useStudentText();
  const { profile, classSessions } = useStudentPortal();
  const percentage = attendanceCounts(classSessions).percentage;

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          aria-hidden="true"
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`sp-navigation fixed inset-y-0 left-0 z-50 w-72 flex flex-col bg-[#0b141d] border-r border-slate-800 transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Mobile Header with close button */}
        <div className="flex items-center justify-between p-4 border-b border-slate-800 lg:hidden">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-emerald-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-white">
              {ui("Student Navigation")}
            </span>
          </div>
          <button
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Student Academic Identification Badge */}
        <div className="p-4 mx-3 my-3 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 border border-emerald-900/40 shadow-inner text-left">
          <div className="flex items-center gap-3 mb-2.5">
            <div className="relative">
              {profile.avatarUrl ? <img src={profile.avatarUrl} alt={profile.name}
                className="w-11 h-11 rounded-xl object-cover border border-emerald-500/40 shadow" />
                : <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-xl border border-emerald-500/40 bg-emerald-950 text-sm font-bold text-emerald-300">
                  {profile.name.charAt(0)}
                </span>}
              <span className="absolute -bottom-1 -right-1 w-3 h-3 bg-emerald-500 border-2 border-slate-900 rounded-full" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="block text-xs font-bold text-white truncate">
                {profile.name}
              </span>
              <span className="block text-[11px] font-mono text-emerald-400 font-semibold truncate">
                {profile.studentId}
              </span>
              <span className="block text-[10px] text-slate-400 truncate">
                {profile.programme}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-[10px]">
            <div>
              <span className="block text-slate-500 uppercase tracking-wider font-semibold">{ui("Active Term")}</span>
              <span className="font-semibold text-emerald-300">{profile.currentSemester}</span>
            </div>
            <div>
              <span className="block text-slate-500 uppercase tracking-wider font-semibold">{ui("Cohort")}</span>
              <span className="font-semibold text-slate-300">{profile.academicYear}</span>
            </div>
          </div>
        </div>

        {/* Section Navigation List */}
        <div className="px-3 py-1 text-left">
          <span className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">
            {ui("Primary Academic Sections")}
          </span>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = currentSection === item.id;
            return (
              <button
                key={item.id}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => {
                  onSelectSection(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-left transition-all duration-200 cursor-pointer group ${
                  isActive
                    ? 'bg-emerald-600/15 text-emerald-300 border border-emerald-500/30 font-semibold shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60 border border-transparent font-medium'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                      isActive
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-slate-800/80 text-slate-400 group-hover:text-slate-200'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <span className="block text-xs leading-tight truncate">
                      {ui(item.label)}
                    </span>
                    <span className="block text-[10px] text-slate-400 truncate font-normal">
                      {ui(item.description)}
                    </span>
                  </div>
                </div>

                {item.badge && (item.id !== 'attendance' || !authService.isBackendConfigured() || percentage !== null) && (
                  <span
                    className={`ml-2 px-1.5 py-0.5 rounded-md text-[10px] font-semibold tracking-wide shrink-0 ${
                      isActive
                        ? 'bg-emerald-500/30 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {item.id === 'attendance' && authService.isBackendConfigured() ? percentage + '%' : ui(item.badge)}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Institutional Footer Notice */}
        <div className="p-3 mx-3 mb-3 rounded-xl bg-slate-950/60 border border-slate-800/80 text-left">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-semibold text-slate-300">TREDA Bangalore</span>
            <a
              href="https://www.tredabangalore.org/en/"
              target="_blank"
              rel="noreferrer"
              className="text-emerald-400 hover:underline flex items-center gap-0.5 text-[10px]"
            >
              {ui("Official Site")} <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
          <p className="text-[10px] text-slate-400 mt-1 leading-snug">
            Affiliated with Martin Luther Christian University (MLCU).
          </p>
        </div>
      </aside>
    </>
  );
};

