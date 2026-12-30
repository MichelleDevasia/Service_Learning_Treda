import { useStudentText } from '../../../i18n/useStudentText';
import {Join} from '../../common/LiveClasses';
import {LiveContext,ist,timeRange} from '../../../services/live';
import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { AcademicEvent } from '../../../types/student';
import { useStudentPortal } from '../../../context/StudentPortalContext';
import { PersonalTodoPanel } from '../PersonalDashboard/PersonalTodoPanel';

interface AcademicCalendarViewProps {
  hideTodoSidebar?: boolean;
  extraEvents?: AcademicEvent[];
  title?: string;
}

export const AcademicCalendarView: React.FC<AcademicCalendarViewProps> = ({
  hideTodoSidebar = false,
  extraEvents = [],
  title = 'Academic Calendar',
}) => {
  const ui = useStudentText();
  const { calendarEvents, calendarError, classSessionsError, classSessionsLoading, reloadClassSessions } = useStudentPortal();

  const [currentView, setCurrentView] = useState<'month' | 'week' | 'day'>('month');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selection, setSelectedEvent] = useState<AcademicEvent | null>(null);
  const [activeMonthDate, setActiveMonthDate] = useState<Date>(() => new Date());

  const live = React.useContext(LiveContext);
  const combinedEvents = useMemo(() => {
    const map = new Map<string, AcademicEvent>();
    [...calendarEvents, ...extraEvents].forEach((e) => map.set(e.id, e));
    for (const row of live) {
      const id=row.sessionId || row.id;
      map.set(id,{id,title:row.title+' - '+row.state,category:'class',date:ist(row.startsAt).slice(0,10),
        time:timeRange(row),subjectCode:row.subject,description:[row.teacher,row.course,row.description].join(' | ')});
    }
    return Array.from(map.values());
  }, [calendarEvents, extraEvents, live]);

  const selectedEvent = combinedEvents.find(e=>e.id===selection?.id);
  const selectedLive=live.find(r=>(r.sessionId||r.id)===selectedEvent?.id);
  const filteredEvents = combinedEvents.filter((evt) => {
    if (selectedCategory === 'all') return true;
    return evt.category === selectedCategory;
  });

  const monthLabel = activeMonthDate.toLocaleString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const shiftMonth = (delta: number) => {
    setActiveMonthDate(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1),
    );
  };

  const monthGridDays = useMemo(() => {
    const year = activeMonthDate.getFullYear();
    const month = activeMonthDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ day: null, iso: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, iso: `${year}-${mm}-${dd}` });
    }
    return cells;
  }, [activeMonthDate]);

  const categoryMeta: Record<
    string,
    { label: string; bg: string; text: string; border: string; dot: string }
  > = {
    class: { label: 'Class Timetable', bg: 'bg-emerald-950/40', text: 'text-emerald-300', border: 'border-emerald-800/60', dot: 'bg-emerald-400' },
    assignment: { label: 'Assignment Due', bg: 'bg-amber-950/40', text: 'text-amber-300', border: 'border-amber-800/60', dot: 'bg-amber-400' },
    exam: { label: 'Examination', bg: 'bg-rose-950/40', text: 'text-rose-300', border: 'border-rose-800/60', dot: 'bg-rose-400' },
    holiday: { label: 'Holiday', bg: 'bg-purple-950/40', text: 'text-purple-300', border: 'border-purple-800/60', dot: 'bg-purple-400' },
    term: { label: 'Semester Dates', bg: 'bg-cyan-950/40', text: 'text-cyan-300', border: 'border-cyan-800/60', dot: 'bg-cyan-400' },
    announcement: { label: 'Announcement', bg: 'bg-blue-950/40', text: 'text-blue-300', border: 'border-blue-800/60', dot: 'bg-blue-400' },
  };

  return (
    <div className="space-y-6 text-left">
      {classSessionsLoading && <p role="status" className="mb-2 text-sm text-slate-400">{ui("Loading academic sessions...")}</p>}
      {(classSessionsError || calendarError) && <div className="mb-2 text-sm text-rose-300">
        <p role="alert">{classSessionsError || calendarError}</p>
        <button type="button" className="underline" onClick={reloadClassSessions}>{ui("Retry loading academic sessions")}</button>
      </div>}
      {/* Header with View Controls & Category Chips */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900 border border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-emerald-400" />
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
              {ui(title || 'Academic Calendar')}
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            {ui("Interactive schedule for classes, academic events, assignment deadlines, exams, and holidays.")}
          </p>
        </div>

        {/* View Switcher (Month / Week / Day) */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800 self-start md:self-auto">
          {(['month', 'week', 'day'] as const).map((view) => (
            <button
              key={view}
              onClick={() => setCurrentView(view)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                currentView === view
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {ui(view)}
            </button>
          ))}
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-1 rounded-xl border transition-colors cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-slate-800 border-slate-600 text-white font-semibold'
              : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
          }`}
        >
          {ui("All Events (")}{combinedEvents.length})
        </button>
        {Object.entries(categoryMeta).map(([catKey, meta]) => (
          <button
            key={catKey}
            onClick={() => setSelectedCategory(catKey)}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border transition-colors cursor-pointer ${
              selectedCategory === catKey
                ? `${meta.bg} ${meta.border} ${meta.text} font-semibold`
                : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
            <span>{ui(meta.label)}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Main Calendar Events List / Grid */}
        <div className={`${hideTodoSidebar ? 'lg:col-span-12' : 'lg:col-span-8'} space-y-3`}>
          <div className="flex items-center justify-between pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {monthLabel} {ui("Academic Events")}
            </span>
            <div className="flex items-center gap-1 text-slate-400 text-xs">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="p-1 rounded hover:bg-slate-800 cursor-pointer"
                title={ui("Previous Month")}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-semibold text-slate-200 min-w-[115px] text-center">
                {monthLabel}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="p-1 rounded hover:bg-slate-800 cursor-pointer"
                title={ui("Next Month")}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {currentView === 'month' && (
            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-slate-500 pb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d}>{ui(d)}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthGridDays.map((cell, idx) => {
                  const dayEvents = cell.iso
                    ? filteredEvents.filter((e) => e.date === cell.iso)
                    : [];
                  const isToday =
                    cell.iso === new Date().toISOString().slice(0, 10);
                  return (
                    <div
                      key={idx}
                      className={`min-h-[64px] p-1.5 rounded-xl border text-left ${
                        cell.day
                          ? isToday
                            ? 'bg-emerald-950/30 border-emerald-500/50'
                            : 'bg-slate-900/70 border-slate-800/80'
                          : 'bg-transparent border-transparent'
                      }`}
                    >
                      {cell.day && (
                        <>
                          <div
                            className={`text-[11px] font-bold ${
                              isToday ? 'text-emerald-300' : 'text-slate-300'
                            }`}
                          >
                            {cell.day}
                          </div>
                          <div className="space-y-0.5 mt-1">
                            {dayEvents.slice(0, 2).map((ev) => {
                              const meta = categoryMeta[ev.category] || categoryMeta.class;
                              return (
                                <button
                                  key={ev.id}
                                  type="button"
                                  onClick={() => setSelectedEvent(ev)}
                                  className={`w-full text-left px-1 py-0.5 rounded text-[9px] truncate ${meta.bg} ${meta.text} border ${meta.border} cursor-pointer`}
                                  title={ev.title}
                                >
                                  {ev.title}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-3">
            {filteredEvents.map((event) => {
              const meta = categoryMeta[event.category] || categoryMeta.class;
              return (
                <div
                  key={event.id}
                  onClick={() => setSelectedEvent(event)}
                  className={`p-4 rounded-xl border ${meta.border} ${meta.bg} hover:border-slate-600 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${meta.dot}`} />
                      <span className={`text-[10px] font-bold uppercase tracking-wider ${meta.text}`}>
                        {ui(meta.label)}
                      </span>
                      {event.subjectCode && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold bg-slate-900 text-slate-300">
                          {event.subjectCode}
                        </span>
                      )}
                    </div>
                    <h3 className="text-xs sm:text-sm font-bold text-white">
                      {event.title}
                    </h3>
                    <p className="text-xs text-slate-300 line-clamp-1">
                      {event.description}
                    </p>
                  </div>

                  <div className="flex flex-col sm:items-end text-xs text-slate-400 shrink-0">
                    <div className="flex items-center gap-1 font-semibold text-slate-200">
                      <Clock className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{event.time}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 mt-0.5">{event.date}</span>
                    {event.location && (
                      <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" /> {event.location}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sidebar: Shared Personal Academic To-Do List */}
        {!hideTodoSidebar && (
          <div className="lg:col-span-4">
            <PersonalTodoPanel />
          </div>
        )}
      </div>

      {/* Event Details Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md max-h-[90vh] overflow-auto break-words rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6 text-left relative">
            <button
              onClick={() => setSelectedEvent(null)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 inline-block mb-2">
              {selectedEvent.category.toUpperCase()} • {selectedEvent.subjectCode || 'ACADEMIC'}
            </span>

            <h3 className="text-base font-bold text-white mb-2">
              {selectedEvent.title}
            </h3>

            <div className="space-y-2 py-3 border-y border-slate-800 text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-400" />
                <span>{selectedEvent.date} ({selectedEvent.time})</span>
              </div>
              {selectedLive && <Join row={selectedLive}/>}
              {selectedEvent.location && (
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-amber-400" />
                  <span>{selectedEvent.location}</span>
                </div>
              )}
            </div>

            <p className="text-xs text-slate-300 mt-3 leading-relaxed">
              {selectedEvent.description}
            </p>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setSelectedEvent(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
              >
                {ui("Close Details")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
