import { ActivityReports } from './ActivityReports';
import type { DashboardSummary } from '../services/adminOperations';
import { formatBookingTime } from '../../../src/types/booking';
import { adminAuthService } from '../services/adminAuthService';
import { usePendingBookings } from '../services/usePendingBookings';
import React from 'react';
import {
  Users,
  GraduationCap,
  BookOpen,
  Video,
  FileCheck2,
  CalendarClock,
  MessageSquareCheck,
  PlusCircle,
  ArrowRight,
  TrendingUp,
  Sparkles,
  ClipboardList,
} from 'lucide-react';
import { adminDataService } from '../services/adminDataService';
import type { AdminSection } from '../components/layout/AdminSidebar';

interface AdminDashboardOverviewProps {
  onNavigate: (section: AdminSection) => void;
  dashboard: { summary: DashboardSummary | null; error: string; retry: () => void };
}

export const AdminDashboardOverview: React.FC<AdminDashboardOverviewProps> = ({ onNavigate, dashboard }) => {
  const liveBookings = usePendingBookings();
  const connected = adminAuthService.isBackendConfigured();
  const demoStats = connected ? null : adminDataService.getDashboardStats();
  const stats = connected ? dashboard.summary?.stats : demoStats;
  const recentLogs = connected ? (dashboard.summary?.recentLogs || []).map(log => ({
    ...log, timestamp: new Date(log.timestamp).toLocaleString(),
  })) : adminDataService.getAuditLogs().slice(0, 5);
  const pendingSubmissions = connected ? dashboard.summary?.pendingSubmissions || [] :
    adminDataService.getSubmissions().filter(submission => submission.status === 'pending');
  const pendingBookingCount = connected ? liveBookings?.totalCount ?? null : demoStats?.pendingBookings;
  const pendingBookings = connected ? (liveBookings?.items || []).slice(0, 5).map(booking => ({
    id: booking.id, userName: booking.learnerName, topic: booking.topic, when: formatBookingTime(booking.requestedStart),
  })) : adminDataService.getBookings().filter(booking => booking.status === 'pending').map(booking => ({
    id: booking.id, userName: booking.userName, topic: booking.topic, when: booking.requestedDate + ' / ' + booking.timeSlot,
  }));
  const loading = connected && !dashboard.summary && !dashboard.error;
  const unknownCount = loading ? 'Loading...' : 'Unavailable';
  const pendingEvaluations = stats?.pendingEvaluations;

  const statCards = [
    {
      label: 'Enrolled Academic Students',
      value: (connected ? dashboard.summary?.stats.enrolledStudents : demoStats?.totalStudents) ?? unknownCount,
      sub: stats ? `${stats.activeStudents} active academic student accounts` : 'Active academic student accounts',
      icon: <GraduationCap className="w-5 h-5 text-emerald-400" />,
      color: 'border-emerald-800/40 bg-emerald-950/20 text-emerald-300',
      action: () => onNavigate('users'),
    },
    {
      label: 'Community Learners',
      value: stats?.totalUsers ?? unknownCount,
      sub: stats ? `${stats.activeUsers} active community accounts` : 'Community learner accounts',
      icon: <Users className="w-5 h-5 text-blue-400" />,
      color: 'border-blue-800/40 bg-blue-950/20 text-blue-300',
      action: () => onNavigate('users'),
    },
    {
      label: 'Academic Programs & Subjects',
      value: stats ? `${stats.totalPrograms} Programmes / ${stats.totalSubjects} Subjects` : unknownCount,
      sub: 'Programmes and subjects in the catalogue',
      icon: <BookOpen className="w-5 h-5 text-amber-400" />,
      color: 'border-amber-800/40 bg-amber-950/20 text-amber-300',
      action: () => onNavigate('academic-lms'),
    },
    {
      label: 'Courses & Video Lessons',
      value: stats ? `${stats.totalCourses} Courses / ${stats.totalVideos} Videos` : unknownCount,
      sub: 'Course catalogue and active video lessons',
      icon: <Video className="w-5 h-5 text-indigo-400" />,
      color: 'border-indigo-800/40 bg-indigo-950/20 text-indigo-300',
      action: () => onNavigate('courses-lms'),
    },
    {
      label: 'Pending Evaluations',
      value: pendingEvaluations ?? unknownCount,
      sub: 'Student & learner submissions awaiting grades',
      icon: <FileCheck2 className="w-5 h-5 text-rose-400" />,
      color: 'border-rose-800/40 bg-rose-950/20 text-rose-300',
      action: () => onNavigate('assessments'),
      alert: (pendingEvaluations ?? 0) > 0,
    },
    {
      label: 'Doubt-Clearing Requests',
      value: pendingBookingCount ?? "Unavailable",
      sub: '1-on-1 consultations awaiting trainer booking',
      icon: <CalendarClock className="w-5 h-5 text-teal-400" />,
      color: 'border-teal-800/40 bg-teal-950/20 text-teal-300',
      action: () => onNavigate('bookings'),
      alert: (pendingBookingCount ?? 0) > 0,
    },
  ];

  return (
    <div className="space-y-6 text-left animate-in fade-in duration-200">
      {/* Top Welcome & Notification Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/40 border border-slate-800 shadow-xl relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/30">
                Operational Status: Active
              </span>
              <span className="text-xs text-slate-400">Autonomous CMS/LMS Control</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
              Directorate Command Centre
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
              Manage the TREDA Educational Portal content, curricula, Bunny Stream video libraries, student submissions, and community consultations.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onNavigate('cms-login')}
              className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md"
            >
              <Sparkles className="w-4 h-4" />
              <span>Customize Public Portal CMS</span>
            </button>
          </div>
        </div>
      </div>

      {dashboard.error && <div className="rounded-xl border border-rose-800 p-3 text-sm text-rose-300">
        <p role="alert">{dashboard.error}</p>
        <button type="button" className="mt-2 underline" onClick={dashboard.retry}>Retry dashboard</button>
      </div>}
      {/* KPI Statistic Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {statCards.map((card, i) => (
          <div
            key={i}
            onClick={card.action}
            className={`p-5 rounded-2xl border transition-all duration-200 cursor-pointer hover:border-slate-600 hover:shadow-lg bg-slate-900/80 ${
              card.alert ? 'ring-1 ring-amber-500/50' : ''
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="p-2.5 rounded-xl border bg-slate-950/60 border-slate-800">
                {card.icon}
              </div>
              <span className="text-xs text-slate-500 flex items-center gap-1 hover:text-amber-400 transition-colors">
                <span>Manage</span>
                <ArrowRight className="w-3 h-3" />
              </span>
            </div>

            <div className="mt-4">
              <div className="text-2xl font-extrabold text-white tracking-tight">
                {card.value}
              </div>
              <div className="text-xs font-semibold text-slate-300 mt-0.5">
                {card.label}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                {card.sub}
              </div>
            </div>
          </div>
        ))}
      </div>

      {connected && <ActivityReports />}

      {/* Quick Action Dock */}
      <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-amber-400" />
          <span>Rapid Administration Shortcuts</span>
        </h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => onNavigate('users')}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition-colors flex items-center gap-2 cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
            <span>Add Student / User</span>
          </button>
          <button
            onClick={() => onNavigate('academic-lms')}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition-colors flex items-center gap-2 cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 text-amber-400" />
            <span>Create Academic Subject</span>
          </button>
          <button
            onClick={() => onNavigate('courses-lms')}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition-colors flex items-center gap-2 cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 text-indigo-400" />
            <span>Add Community Course</span>
          </button>
          <button
            onClick={() => onNavigate('courses-lms')}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Video className="w-3.5 h-3.5 text-teal-400" />
            <span>Link Bunny Stream Video</span>
          </button>
          <button
            onClick={() => onNavigate('assessments')}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition-colors flex items-center gap-2 cursor-pointer"
          >
            <FileCheck2 className="w-3.5 h-3.5 text-rose-400" />
            <span>Grade Submissions ({pendingEvaluations ?? unknownCount})</span>
          </button>
          <button
            onClick={() => onNavigate('bookings')}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium border border-slate-700 transition-colors flex items-center gap-2 cursor-pointer"
          >
            <CalendarClock className="w-3.5 h-3.5 text-teal-400" />
            <span>Review Doubt Bookings ({pendingBookingCount ?? "unavailable"})</span>
          </button>
        </div>
      </div>

      {/* Two-Column Operational Queue & Audit History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Pending Action Queue */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-amber-400" />
              <span>Pending Action Queue</span>
            </h2>
            <span className="text-[11px] text-slate-500">Requires Faculty / Admin Action</span>
          </div>

          <div className="space-y-2.5">
            {connected && !dashboard.summary && pendingBookings.length === 0 ? (
              <p className="text-sm text-slate-400">{dashboard.error ? 'Submission queue unavailable.' : 'Loading review queue...'}</p>
            ) : pendingSubmissions.length === 0 && pendingBookings.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                All submissions and consultation bookings are currently up to date.
              </div>
            ) : (
              <>
                {pendingSubmissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-slate-700 transition-colors flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{sub.studentName}</span>
                        <span className="px-1.5 py-0.2 rounded text-[10px] uppercase font-bold bg-rose-950/80 text-rose-400 border border-rose-800/40">
                          {sub.role} Submission
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{sub.title}</p>
                      <p className="text-[10px] text-slate-500">{sub.courseOrSubject}</p>
                    </div>

                    <button
                      onClick={() => onNavigate('assessments')}
                      className="px-3 py-1.5 rounded-lg bg-amber-600/20 hover:bg-amber-600 text-amber-300 hover:text-slate-950 text-xs font-semibold border border-amber-600/40 transition-colors cursor-pointer"
                    >
                      Grade
                    </button>
                  </div>
                ))}

                {pendingBookings.map((bk) => (
                  <div
                    key={bk.id}
                    className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 hover:border-slate-700 transition-colors flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{bk.userName}</span>
                        <span className="px-1.5 py-0.2 rounded text-[10px] uppercase font-bold bg-teal-950/80 text-teal-400 border border-teal-800/40">
                          Consultation
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{bk.topic}</p>
                      <p className="text-[10px] text-slate-500">{bk.when}</p>
                    </div>

                    <button
                      onClick={() => onNavigate('bookings')}
                      className="px-3 py-1.5 rounded-lg bg-teal-600/20 hover:bg-teal-600 text-teal-300 hover:text-slate-950 text-xs font-semibold border border-teal-600/40 transition-colors cursor-pointer"
                    >
                      Assign
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>

        {/* Right: Recent Audit Activities */}
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <MessageSquareCheck className="w-4 h-4 text-emerald-400" />
              <span>Recent Administrative Activities</span>
            </h2>
            <button
              onClick={() => onNavigate('audit')}
              className="text-xs text-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
            >
              View Full Audit Trail →
            </button>
          </div>

          <div className="space-y-2.5">
            {recentLogs.length === 0 && <p className="text-sm text-slate-400">
              {dashboard.error ? 'Recent activity unavailable.' : loading ? 'Loading recent activity...' : 'No administrative activity recorded yet.'}
            </p>}
            {recentLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-start justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-bold uppercase bg-slate-800 text-slate-300">
                      {log.category}
                    </span>
                    <span className="text-xs font-semibold text-slate-200">{log.action}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{log.details}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    By {log.performedBy} • {log.timestamp}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

