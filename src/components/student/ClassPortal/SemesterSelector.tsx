import { useStudentText } from '../../../i18n/useStudentText';
import { authService } from '../../../services/authService';
import type { CalendarEntry } from '../../../types/academicCalendar';
import React from 'react';
import { Clock, History, Sparkles } from 'lucide-react';
import type { SemesterId } from '../../../types/student';
import { SEMESTER_LIST } from '../../../data/studentData';

interface SemesterOption {
  id: string;
  semesterNumber: number;
  name: string;
}

interface SemesterSelectorProps {
  activeSemester: SemesterId;
  currentSemesterNumber: number;
  semesters?: SemesterOption[];
  dates?: CalendarEntry[];
  creditsBySemester?: Record<number, number>;
  onSelectSemester: (sem: SemesterId) => void;
}

export const SemesterSelector: React.FC<SemesterSelectorProps> = ({
  activeSemester,
  currentSemesterNumber,
  semesters,
  dates = [],
  creditsBySemester = {},
  onSelectSemester,
}) => {
  const ui = useStudentText();
  const connected = authService.isBackendConfigured();
  const items = connected ? (semesters || []).map(semester => {
    const start = dates.find(entry => entry.semesterId === semester.id && entry.kind === 'semester_start')?.eventDate;
    const end = dates.find(entry => entry.semesterId === semester.id && entry.kind === 'semester_end')?.eventDate;
    const period = [start && 'Starts ' + start, end && 'Ends ' + end].filter(Boolean).join(' / ');
    return {
      id: semester.semesterNumber, title: semester.name, period: period || 'Dates not published',
      credits: creditsBySemester[semester.semesterNumber],
    };
  }) : SEMESTER_LIST;

  return (
    <div className="w-full mb-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
            {ui("Academic Semesters (Curricular Navigation)")}
          </h2>
          <p className="text-xs text-slate-400">
            {ui("Full academic access enabled across all semesters. You can freely review past, current, and upcoming semester learning materials.")}
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-xs text-emerald-400 font-medium self-start sm:self-auto">
          <Sparkles className="w-3.5 h-3.5" />
          <span>{ui("Universal Semester Access")}</span>
        </div>
      </div>

      {items.length === 0 && <p className="text-sm text-slate-400">{ui("No semesters available for this enrolment.")}</p>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {[
          { label: 'First Year', sems: items.filter((s) => s.id <= 2) },
          { label: 'Second Year', sems: items.filter((s) => s.id >= 3) },
        ]
          .filter((group) => group.sems.length > 0)
          .map((group) => (
            <div
              key={group.label}
              className="p-3.5 rounded-2xl bg-slate-900/40 border border-slate-800/80 space-y-2.5"
            >
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                  {group.label}
                </span>
                <span className="text-[10px] text-slate-400">
                  {group.sems.map((s) => `Sem ${s.id}`).join(' • ')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                {group.sems.map((sem) => {
                  const isSelected = activeSemester === sem.id;
                  const hasAuthoritativeSem = currentSemesterNumber > 0;
                  const isCurrent = hasAuthoritativeSem && sem.id === currentSemesterNumber;
                  const isPrevious = hasAuthoritativeSem && sem.id < currentSemesterNumber;
                  const isUpcoming = hasAuthoritativeSem && sem.id > currentSemesterNumber;

                  return (
                    <button
                      key={sem.id}
                      onClick={() => onSelectSemester(sem.id as SemesterId)}
                      className={`p-3.5 rounded-2xl text-left border transition-all duration-200 cursor-pointer relative overflow-hidden group ${
                        isSelected
                          ? 'bg-gradient-to-br from-emerald-950/60 to-slate-900 border-emerald-500 shadow-md ring-1 ring-emerald-500/50'
                          : 'bg-slate-900/80 hover:bg-slate-850 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {isCurrent && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          {ui("Current")}
                        </span>
                      )}

                      {isPrevious && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-slate-800 text-slate-400">
                          {ui("Previous")}
                        </span>
                      )}

                      {isUpcoming && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-slate-800/80 text-blue-300">
                          {ui("Upcoming")}
                        </span>
                      )}

                      <div className="flex items-center gap-1.5 mb-1">
                        {isPrevious ? (
                          <History className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <Clock className={`w-3.5 h-3.5 ${isCurrent ? 'text-emerald-400' : 'text-slate-500'}`} />
                        )}
                        <span className={`text-xs sm:text-sm font-bold ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                          {sem.title}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 truncate">
                        {sem.period}
                      </div>

                      {typeof sem.credits === "number" && <div className="mt-2 pt-2 border-t border-slate-800/60 flex items-center justify-between text-[10px]">
                        <span className="text-slate-500 font-medium">{ui("Credits")}</span>
                        <span className="font-semibold text-emerald-400">{sem.credits}{connected ? "" : " ECTS"}</span>
                      </div>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
      </div>
    </div>
  );
};
