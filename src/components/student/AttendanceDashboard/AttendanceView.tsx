import { useStudentText } from '../../../i18n/useStudentText';
import { authService } from '../../../services/authService';
import { LiveAttendanceView } from './LiveAttendanceView';
import React from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { STUDENT_ATTENDANCE_SUMMARY } from '../../../data/studentData';

export const AttendanceView: React.FC = () =>
  authService.isBackendConfigured() ? <LiveAttendanceView /> : <DemoAttendanceView />;

const DemoAttendanceView: React.FC = () => {
  const ui = useStudentText();
  const summary = STUDENT_ATTENDANCE_SUMMARY;

  const selectedMonth = 'October 2026';

  // Realistic daily attendance log for October (24 working days)
  const OCT_DAYS = [
    { day: 1, status: 'holiday', label: 'Gandhi Jayanti / State Holiday' },
    { day: 2, status: 'present', hours: '4 Classes' },
    { day: 3, status: 'present', hours: '4 Classes' },
    { day: 4, status: 'sunday', label: 'Sunday' },
    { day: 5, status: 'present', hours: '5 Classes' },
    { day: 6, status: 'present', hours: '4 Classes' },
    { day: 7, status: 'present', hours: '5 Classes' },
    { day: 8, status: 'present', hours: '4 Classes' },
    { day: 9, status: 'present', hours: '4 Classes' },
    { day: 10, status: 'present', hours: 'Field Placement' },
    { day: 11, status: 'sunday', label: 'Sunday' },
    { day: 12, status: 'absent', label: 'Medical Leave (Submitted)' },
    { day: 13, status: 'present', hours: '5 Classes' },
    { day: 14, status: 'present', hours: '4 Classes' },
    { day: 15, status: 'present', hours: '5 Classes' },
    { day: 16, status: 'present', hours: '4 Classes' },
    { day: 17, status: 'present', hours: 'Field Placement' },
    { day: 18, status: 'sunday', label: 'Sunday' },
    { day: 19, status: 'present', hours: '4 Classes' },
    { day: 20, status: 'present', hours: '5 Classes' },
    { day: 21, status: 'present', hours: '4 Classes' },
    { day: 22, status: 'present', hours: '4 Classes' },
    { day: 23, status: 'absent', label: 'Fieldwork Transit' },
    { day: 24, status: 'present', hours: 'Field Placement' },
    { day: 25, status: 'sunday', label: 'Sunday' },
    { day: 26, status: 'present', hours: '5 Classes' },
    { day: 27, status: 'present', hours: '4 Classes' },
    { day: 28, status: 'present', hours: '5 Classes' },
    { day: 29, status: 'present', hours: '4 Classes' },
    { day: 30, status: 'present', hours: '4 Classes' },
    { day: 31, status: 'holiday', label: 'Deepavali Eve' },
  ];

  return (
    <div className="space-y-6 text-left">
      {/* Top Banner */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
              <CalendarCheck2 className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Academic & Fieldwork Attendance Tracking
              </h1>
              <p className="text-xs text-slate-400">
                Official biometric and faculty roll-call records for MSW Semester 2.
              </p>
            </div>
          </div>
        </div>

        <div className="px-3.5 py-1.5 rounded-xl bg-emerald-950/40 border border-emerald-700/60 text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>Requirement Met (Minimum 75% for Exam Eligibility)</span>
        </div>
      </div>

      {/* Top 4 KPI Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            {ui("Overall Attendance")}
          </span>
          <span className="text-2xl sm:text-3xl font-extrabold text-emerald-400 block mt-1">
            {summary.overallPercentage}%
          </span>
          <span className="text-[11px] text-emerald-300 font-medium">Eligible for University Exams</span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Total Conducted
          </span>
          <span className="text-2xl sm:text-3xl font-extrabold text-white block mt-1">
            {summary.totalConducted}
          </span>
          <span className="text-[11px] text-slate-400">Theory & Concurrent Labs</span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Classes Attended
          </span>
          <span className="text-2xl sm:text-3xl font-extrabold text-teal-300 block mt-1">
            {summary.totalAttended}
          </span>
          <span className="text-[11px] text-teal-400 font-medium">Verified Signatures</span>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
            Classes Missed
          </span>
          <span className="text-2xl sm:text-3xl font-extrabold text-rose-400 block mt-1">
            {summary.totalMissed}
          </span>
          <span className="text-[11px] text-slate-400">18 Medically Excused</span>
        </div>
      </div>

      {/* Subject-Wise Breakdown Progress Cards */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <h3 className="text-sm font-bold text-white">
          Subject-Wise Attendance Breakdown (Semester 2)
        </h3>

        <div className="space-y-4">
          {summary.subjectBreakdown.map((subj) => (
            <div key={subj.subjectCode} className="p-4 rounded-xl bg-slate-950/70 border border-slate-850 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
                <div>
                  <span className="font-mono text-emerald-400 font-bold mr-2">
                    {subj.subjectCode}
                  </span>
                  <strong className="text-white">{subj.subjectName}</strong>
                  <span className="text-slate-400 text-[11px] ml-2">({subj.faculty})</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-slate-400 text-[11px]">
                    {subj.attended} / {subj.conducted} Attended
                  </span>
                  <span className="font-mono font-bold text-emerald-400 text-sm">
                    {subj.percentage}%
                  </span>
                </div>
              </div>

              <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-400"
                  style={{ width: `${subj.percentage}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Attendance History Calendar Log */}
      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-white">
              Daily Attendance History Log (Biometric Sync)
            </h3>
            <span className="text-xs text-slate-400">{ui("Month:")} {selectedMonth}</span>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> {ui("Present")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> {ui("Absent")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-500" /> {ui("Holiday")}
            </span>
          </div>
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 pt-2">
          {OCT_DAYS.map((d) => {
            let badgeClass = 'bg-slate-950 border-slate-800 text-slate-400';
            if (d.status === 'present') {
              badgeClass = 'bg-emerald-950/40 border-emerald-800/60 text-emerald-300';
            } else if (d.status === 'absent') {
              badgeClass = 'bg-rose-950/40 border-rose-800/60 text-rose-300';
            } else if (d.status === 'holiday') {
              badgeClass = 'bg-purple-950/40 border-purple-800/60 text-purple-300';
            } else if (d.status === 'sunday') {
              badgeClass = 'bg-slate-950/80 border-slate-900 text-slate-600';
            }

            return (
              <div
                key={d.day}
                className={`p-2.5 rounded-xl border text-left text-xs ${badgeClass}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold">Oct {d.day}</span>
                  {d.status === 'present' && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                  {d.status === 'absent' && <XCircle className="w-3 h-3 text-rose-400" />}
                </div>
                <span className="text-[10px] block truncate">
                  {d.label || d.hours}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
