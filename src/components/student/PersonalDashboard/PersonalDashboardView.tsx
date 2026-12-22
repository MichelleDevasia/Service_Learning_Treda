import { useStudentText } from '../../../i18n/useStudentText';
import { attendanceCounts, localDateField } from '../../../types/classSession';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar as CalendarIcon,
  Clock,
  FileText,
  MapPin,
  Palmtree,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useStudentPortal } from '../../../context/StudentPortalContext';
import { authService } from '../../../services/authService';
import { loadAssessmentDemoState } from '../../../services/assessmentDemoStore';
import type { AcademicEvent, SubjectResourceCategory } from '../../../types/student';
import type {
  AssessmentAssignment,
  DemoAssignmentSubmission,
} from '../../../types/assessment';
import { AcademicCalendarView } from '../ClassPortal/AcademicCalendarView';
import { PersonalTodoPanel } from './PersonalTodoPanel';

interface PersonalDashboardViewProps {
  onOpenClassPortal: () => void;
  onOpenSubject: (subjectId: string, category?: SubjectResourceCategory) => void;
}

interface DeadlineItem {
  id: string;
  title: string;
  subjectId?: string;
  subjectLabel: string;
  deadlineAt: string;
  statusLabel: string;
  isOverdue: boolean;
  isSubmitted: boolean;
  isDemo: boolean;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatRemaining(deadlineIso: string): { text: string; isOverdue: boolean } {
  const diff = new Date(deadlineIso).getTime() - Date.now();
  if (Number.isNaN(diff)) return { text: '', isOverdue: false };
  if (diff < 0) {
    const absHours = Math.floor(Math.abs(diff) / (1000 * 60 * 60));
    const days = Math.floor(absHours / 24);
    return {
      text: days > 0 ? `Overdue by ${days}d` : `Overdue by ${Math.max(1, absHours)}h`,
      isOverdue: true,
    };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  return {
    text: days > 0 ? `${days}d ${hours}h remaining` : `${Math.max(1, hours)}h remaining`,
    isOverdue: false,
  };
}

export const PersonalDashboardView: React.FC<PersonalDashboardViewProps> = ({
  onOpenClassPortal,
  onOpenSubject,
}) => {
  const ui = useStudentText();
  const { profile, subjects, activeSemester, currentSemesterNumber, calendarEvents, calendarEntries, calendarError, classSessions,
    classSessionsLoading, classSessionsError } = useStudentPortal();
  const attendance = attendanceCounts(classSessions);
  const useBackend = authService.isBackendConfigured();

  const [timetableView, setTimetableView] = useState<'today' | 'weekly'>('today');
  const [selectedHoliday, setSelectedHoliday] = useState<AcademicEvent | null>(null);
  const [deadlines, setDeadlines] = useState<DeadlineItem[]>([]);
  const [deadlinesError, setDeadlinesError] = useState<string | null>(null);
  const [loadingDeadlines, setLoadingDeadlines] = useState(false);

  const today = useMemo(() => new Date(), []);
  const todayDayName = WEEKDAYS[today.getDay()];
  const todayIso = localDateField(today).slice(0, 10);
  const weekEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7);
  const weekEndIso = localDateField(weekEnd).slice(0, 10);
  const formattedToday = today.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // Load real assignment deadlines from PostgreSQL when configured; otherwise from isolated demo store
  useEffect(() => {
    let cancelled = false;
    const loadDeadlines = async () => {
      if (!useBackend) {
        const demo = loadAssessmentDemoState();
        const items: DeadlineItem[] = demo.assignments
          .filter((a) => a.status !== 'draft' && a.status !== 'archived')
          .map((a) => {
            const sub = demo.submissions.find((s) => s.assignmentId === a.id);
            const rem = formatRemaining(a.deadlineAt);
            return {
              id: a.id,
              title: a.title,
              subjectLabel: a.subjectName || a.subjectCode || a.courseTitle || 'Course',
              deadlineAt: a.deadlineAt,
              statusLabel: sub ? (sub.isLate ? 'Submitted (Late)' : 'Submitted') : a.status,
              isOverdue: !sub && rem.isOverdue,
              isSubmitted: Boolean(sub),
              isDemo: true,
            };
          })
          .sort(
            (a, b) =>
              new Date(a.deadlineAt).getTime() - new Date(b.deadlineAt).getTime(),
          );
        if (!cancelled) setDeadlines(items);
        return;
      }

      if (subjects.length === 0) {
        if (!cancelled) setDeadlines([]);
        return;
      }

      setLoadingDeadlines(true);
      setDeadlinesError(null);
      try {
        const perSubject = await Promise.all(
          subjects.map((sub) =>
            authService
              .request<
                Array<{
                  assignment: AssessmentAssignment;
                  availability: string;
                  mySubmission: DemoAssignmentSubmission | null;
                }>
              >(`/api/v1/student/assessments/subjects/${sub.id}/assignments`)
              .then((rows) => ({ sub, rows })),
          ),
        );

        const collected: DeadlineItem[] = [];
        for (const { sub, rows } of perSubject) {
          for (const row of rows) {
            const a = row.assignment;
            if (!a.deadlineAt) continue;
            const rem = formatRemaining(a.deadlineAt);
            collected.push({
              id: a.id,
              title: a.title,
              subjectId: sub.id,
              subjectLabel: `${sub.code} — ${sub.name}`,
              deadlineAt: a.deadlineAt,
              statusLabel: row.mySubmission
                ? row.mySubmission.status === 'evaluated'
                  ? 'Evaluated'
                  : row.mySubmission.isLate
                    ? 'Submitted (Late)'
                    : 'Submitted'
                : row.availability === 'closed'
                  ? 'Closed'
                  : 'Pending',
              isOverdue: !row.mySubmission && rem.isOverdue,
              isSubmitted: Boolean(row.mySubmission),
              isDemo: false,
            });
          }
        }
        collected.sort(
          (a, b) =>
            new Date(a.deadlineAt).getTime() - new Date(b.deadlineAt).getTime(),
        );
        if (!cancelled) setDeadlines(collected);
      } catch (err) {
        if (!cancelled) {
          setDeadlinesError(
            err instanceof Error
              ? err.message
              : 'Failed to load assignment deadlines from backend.',
          );
        }
      } finally {
        if (!cancelled) setLoadingDeadlines(false);
      }
    };
    void loadDeadlines();
    return () => {
      cancelled = true;
    };
  }, [useBackend, subjects]);

  // The connected calendar contains scheduled classes for the active cohort.
  const timetableEntries = useMemo(() => {
    return calendarEvents
      .filter((e) => e.category === 'class')
      .map((e) => {
        const d = new Date(e.date + "T00:00:00");
        const dayName = Number.isNaN(d.getTime()) ? todayDayName : WEEKDAYS[d.getDay()];
        const matchedSubject = subjects.find(
          (s) =>
            e.subjectCode &&
            s.code.replace(/\s+/g, '').toLowerCase() ===
              e.subjectCode.replace(/\s+/g, '').toLowerCase(),
        );
        return {
          id: e.id,
          dayName,
          date: e.date,
          time: e.time,
          subjectCode: e.subjectCode || '',
          subjectName: e.title,
          faculty: matchedSubject?.facultyName,
          location: e.location,
          subjectId: matchedSubject?.id,
        };
      });
  }, [calendarEvents, subjects, todayDayName]);

  const visibleTimetable =
    timetableView === 'today'
      ? timetableEntries.filter((t) => t.date === todayIso || (!useBackend && t.dayName === todayDayName))
      : useBackend ? timetableEntries.filter(t => t.date >= todayIso && t.date < weekEndIso) : timetableEntries;

  // Holidays from calendarEvents
  const holidays = useMemo(
    () => calendarEvents.filter((e) => e.category === 'holiday'),
    [calendarEvents],
  );

  // Convert real assignment deadlines into AcademicCalendarView events
  const assignmentCalendarEvents: AcademicEvent[] = useMemo(
    () =>
      (useBackend ? [] : deadlines).map((d) => ({
        id: `asg-cal-${d.id}`,
        title: d.title,
        date: d.deadlineAt.slice(0, 10),
        time: new Date(d.deadlineAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        category: 'assignment',
        subjectCode: d.subjectLabel,
        description: `Assignment deadline (${d.statusLabel})`,
      })),
    [deadlines, useBackend],
  );

  const semesterStart = calendarEntries.find(entry => entry.kind === 'semester_start' && entry.semesterNumber === currentSemesterNumber)?.eventDate;
  const semesterEnd = calendarEntries.find(entry => entry.kind === 'semester_end' && entry.semesterNumber === currentSemesterNumber)?.eventDate;
  const announcements = calendarEvents.filter(event => event.category === 'announcement')
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const upcomingExams = calendarEvents.filter(event => event.category === 'exam' && event.date >= todayIso)
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const academicHighlights = [...announcements, ...upcomingExams];

  return (
    <div className="space-y-6 text-left">
      {/* Top Welcome Banner */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/40 border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              {ui("Personal Academic Home")}
            </span>
            <span className="text-xs text-slate-400">{formattedToday}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            {ui("Welcome back,")} {profile.name}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1">
            {[profile.programmeCode || profile.programme, profile.currentSemester, profile.academicYear].filter(Boolean).join(' / ')}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenClassPortal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors cursor-pointer self-start md:self-auto"
        >
          <span>{ui("Go to Class Portal")}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {useBackend && <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <h2 className="font-bold text-white">{ui("Semester dates and notices")}</h2>
        <p className="text-sm text-slate-400">
          {semesterStart && ('Starts ' + semesterStart + ' ')}{semesterEnd && ('Ends ' + semesterEnd)}
          {!semesterStart && !semesterEnd && !calendarError && ui('Semester dates have not been published yet.')}
        </p>
        {calendarError && <p role="alert" className="text-sm text-rose-300">{ui(calendarError)}</p>}
        {!calendarError && academicHighlights.length === 0 && <p className="text-sm text-slate-400">{ui("No announcements or upcoming examinations.")}</p>}
        {academicHighlights.map(event => <article key={event.id} className="rounded-lg bg-slate-950 p-3">
          <h3 className="font-semibold text-white">{event.title}</h3>
          <p className="text-xs text-slate-400">{event.category === 'exam' ? ui('Examination') : ui('Announcement')} / {event.date} / {event.time}</p>
          {event.description && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-300">{event.description}</p>}
        </article>)}
      </section>}

      {/* SECTION 1 — CLASS TIMETABLE (First & Most Prominent) */}
      <section className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-emerald-400" />
              <span>{ui("Class Timetable")}</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {ui("Today is")} <strong className="text-emerald-300">{ui(todayDayName)}</strong> ·
              {ui('Semester')} {useBackend ? currentSemesterNumber || "" : activeSemester} {ui("schedule")}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 self-start sm:self-auto">
            {(['today', 'weekly'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTimetableView(mode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  timetableView === mode
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {mode === 'today' ? ui('Today') : useBackend ? ui('Next 7 days') : ui('Weekly View')}
              </button>
            ))}
          </div>
        </div>

        {useBackend && <p className="text-sm text-slate-300">
          {ui("Attendance this semester")} {classSessionsLoading ? ui('loading...') : classSessionsError ? ui('unavailable') :
            attendance.percentage === null ? ui('has no counted marks yet') : attendance.percentage + '%'}
        </p>}
        {classSessionsError ? <p role="alert" className="text-sm text-rose-300">{ui(classSessionsError)}</p> :
          classSessionsLoading ? <p role="status" className="text-sm text-slate-400">{ui("Loading your timetable...")}</p> :
          visibleTimetable.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-950 border border-slate-800/80 text-center space-y-2">
            <CalendarIcon className="w-7 h-7 text-slate-600 mx-auto" />
            <div className="text-xs font-semibold text-slate-300">
              {useBackend ? ui("No classes are scheduled for this period.") : "No class timetable has been configured yet for Semester " + activeSemester + "."}
            </div>
            <p className="text-[11px] text-slate-500 max-w-md mx-auto">
              {ui("Once your department publishes the weekly class timetable, your session timings, faculty, and classrooms will appear here automatically.")}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleTimetable.map((item) => {
              const isToday = item.dayName === todayDayName;
              return (
                <div
                  key={item.id}
                  onClick={() =>
                    item.subjectId
                      ? onOpenSubject(item.subjectId, 'videos')
                      : onOpenClassPortal()
                  }
                  className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                    isToday
                      ? 'bg-emerald-950/30 border-emerald-500/40 hover:border-emerald-400'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                      {item.dayName}
                    </span>
                    {item.subjectCode && (
                      <span className="px-2 py-0.5 rounded bg-slate-900 text-[10px] font-mono text-slate-300 border border-slate-800">
                        {item.subjectCode}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-white">{item.subjectName}</div>
                  <div className="text-xs text-slate-400 mt-1.5 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{item.time}</span>
                  </div>
                  {(item.faculty || item.location) && (
                    <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap items-center gap-3">
                      {item.faculty && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3" /> {item.faculty}
                        </span>
                      )}
                      {item.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> {item.location}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECOND ROW: SECTION 2 (Academic Calendar) + SECTION 4 (Holidays) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8">
          <AcademicCalendarView
            hideTodoSidebar
            extraEvents={assignmentCalendarEvents}
            title={ui("Academic Calendar")}
          />
        </div>

        {/* SECTION 4 — HOLIDAYS */}
        <div className="xl:col-span-4 p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Palmtree className="w-4 h-4 text-purple-400" />
                <span>{ui("Holidays")}</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {ui("Official academic & institutional holidays")}
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">
              {holidays.length}
            </span>
          </div>

          {holidays.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-950 border border-slate-800/80 text-center text-xs text-slate-500">
              {ui("No upcoming institutional holidays recorded.")}
            </div>
          ) : (
            <div className="space-y-2.5">
              {holidays.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setSelectedHoliday(h)}
                  className="w-full text-left p-3.5 rounded-xl bg-purple-950/30 border border-purple-800/50 hover:border-purple-500/60 transition-all cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-purple-200">{h.title}</span>
                    <span className="text-[10px] font-mono text-purple-300 shrink-0">
                      {h.date}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1 line-clamp-2">
                    {h.description}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* THIRD ROW: SECTION 3 (Assignment Deadlines) + SECTION 5 (Personal To-do List) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* SECTION 3 — ASSIGNMENT DEADLINES */}
        <div className="xl:col-span-7 p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-amber-400" />
                <span>{ui("Upcoming Assignment Deadlines")}</span>
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {useBackend
                  ? ui('Live deadlines from your enrolled subjects (nearest first)')
                  : 'Demo assignment deadlines (nearest first)'}
              </p>
            </div>
            {!useBackend && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                <Sparkles className="w-3 h-3" /> DEMO
              </span>
            )}
          </div>

          {deadlinesError && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{deadlinesError}</span>
            </div>
          )}

          {loadingDeadlines ? (
            <div className="p-6 text-center text-xs text-slate-400">
              {ui("Loading assignment deadlines...")}
            </div>
          ) : deadlines.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-950 border border-slate-800/80 text-center text-xs text-slate-500">
              {ui("No upcoming assignment deadlines for your enrolled subjects.")}
            </div>
          ) : (
            <div className="space-y-2.5">
              {deadlines.map((item) => {
                const rem = formatRemaining(item.deadlineAt);
                return (
                  <div
                    key={item.id}
                    onClick={() =>
                      item.subjectId
                        ? onOpenSubject(item.subjectId, 'assignments')
                        : onOpenClassPortal()
                    }
                    className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-amber-500/50 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-white">{item.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                            item.isSubmitted
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : item.isOverdue
                                ? 'bg-rose-500/15 text-rose-300'
                                : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {ui(item.statusLabel)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">{item.subjectLabel}</div>
                    </div>

                    <div className="sm:text-right text-[11px] shrink-0">
                      <div className="font-semibold text-slate-200">
                        {new Date(item.deadlineAt).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </div>
                      <div
                        className={
                          item.isSubmitted
                            ? 'text-emerald-400'
                            : rem.isOverdue
                              ? 'text-rose-400 font-semibold'
                              : 'text-amber-300'
                        }
                      >
                        {item.isSubmitted ? ui('Completed') : rem.text}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SECTION 5 — PERSONAL TO-DO LIST */}
        <div className="xl:col-span-5">
          <PersonalTodoPanel />
        </div>
      </div>

      {/* Holiday Detail Modal */}
      {selectedHoliday && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-slate-900 border border-purple-500/40 rounded-2xl p-6 space-y-3 text-left">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                  {ui("Institutional Holiday")}
                </span>
                <h4 className="text-base font-bold text-white mt-0.5">
                  {selectedHoliday.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHoliday(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs text-purple-200 font-mono">{selectedHoliday.date}</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {selectedHoliday.description}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
