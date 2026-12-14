import { useEffect, useState } from 'react';
import { adminAuthService } from './adminAuthService';

export interface LiveAuditLog {
  id: string;
  source: 'lms' | 'auth';
  category: string;
  action: string;
  details: string;
  performedBy: string;
  timestamp: string;
}

interface DashboardStatistics {
  totalStudents: number;
  activeStudents: number;
  enrolledStudents: number;
  totalUsers: number;
  activeUsers: number;
  totalPrograms: number;
  totalSubjects: number;
  totalCourses: number;
  totalVideos: number;
  pendingEvaluations: number;
}

export interface DashboardSummary {
  stats: DashboardStatistics;
  pendingSubmissions: Array<{ id: string; studentName: string; role: string; title: string; courseOrSubject: string }>;
  recentLogs: LiveAuditLog[];
}

export function useDashboardSummary(enabled: boolean, section: string) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let sequence = 0;
    const load = () => {
      const request = ++sequence;
      adminAuthService.request<DashboardSummary>('/api/v1/admin/dashboard', { signal: controller.signal })
        .then(data => {
          if (!controller.signal.aborted && request === sequence) { setSummary(data); setError(''); }
        })
        .catch(err => {
          if (!controller.signal.aborted && request === sequence) {
            setSummary(null);
            setError(err instanceof Error ? err.message : 'Could not load dashboard statistics.');
          }
        });
    };
    load();
    window.addEventListener('focus', load);
    return () => {
      controller.abort();
      window.removeEventListener('focus', load);
    };
  }, [enabled, revision, section]);

  return {
    summary: enabled ? summary : null, error: enabled ? error : '',
    retry: () => { setError(''); setRevision(n => n + 1); },
    clear: () => { setSummary(null); setError(''); },
  };
}
