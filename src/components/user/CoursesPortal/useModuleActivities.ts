import { useEffect, useState } from 'react';
import { authService } from '../../../services/authService';

export type Activity = {
  id: string; title: string; instructions?: string; maxMarks: number; isRequired: boolean;
  publicationAt?: string; deadlineAt?: string; availability: 'available' | 'upcoming' | 'closed';
};
export type Assignment = Activity & {
  description?: string; content?: string; attachment?: string; formats: string[];
  submission?: {
    fileName?: string; text?: string; status: string; submittedAt: string; marks?: number; feedback?: string;
  };
};
export type Quiz = Activity & {
  retry?: import('../../../types/assessment').RetryPolicy;
  count: number; minutes: number; passingPercentage: number; maxAttempts?: number;
  attempts: { number: number; status: string; score: number; maxScore: number; percentage: number; passed?: boolean }[];
};
export type Activities = { assignments: Assignment[]; quizzes: Quiz[] };

const message = (e: unknown) => e instanceof Error ? e.message : "Unable to load activities.";

export function useModuleActivities(courseId: string, moduleId?: string) {
  const endpoint = moduleId && '/api/v1/courses/' + courseId + '/modules/' + moduleId + '/assessments';
  const [state, setState] = useState<{ endpoint: string; data?: Activities; error?: string }>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!endpoint) return;
    let live = true;
    authService.request<Activities>(endpoint)
      .then(data => { if (live) setState({endpoint, data}); })
      .catch(e => { if (live) setState({endpoint, error: message(e)}); });
    return () => { live = false; };
  }, [endpoint, revision]);
  return {
    ...(state?.endpoint === endpoint ? state : undefined),
    reload: () => setRevision(n => n + 1),
  };
}
