import { useEffect, useState } from 'react';
import { CourseDiscussionForum } from '../../../../src/components/common/CourseDiscussionForum';
import { adminAuthService } from '../../services/adminAuthService';

interface Year { id: string; label: string; isCurrent: boolean }
const request = adminAuthService.request.bind(adminAuthService);

export function SubjectDiscussionManager({ semesterId, subjectId }: { semesterId: string; subjectId: string }) {
  const [open, setOpen] = useState(false);
  const [years, setYears] = useState<Year[] | null>(null);
  const [yearId, setYearId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    request<Year[]>('/api/v1/admin/academic/years', { signal: controller.signal }).then((items) => {
      if (controller.signal.aborted) return;
      setYears(items);
      setYearId((selected) => selected || items.find((year) => year.isCurrent)?.id || items[0]?.id || '');
    }).catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [open]);

  const path = '/api/v1/admin/academic/semesters/' + semesterId + '/years/' + yearId + '/subjects/' + subjectId + '/discussions';

  return <details className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950 p-4"
    onToggle={(event) => { setOpen(event.currentTarget.open); setError(''); }}>
    <summary className="cursor-pointer font-semibold text-white">Moderate subject discussions</summary>
    {open && (
      <div className="space-y-4">
        {error && <p role="alert" className="text-rose-300">{error}</p>}
        {!years && !error && <p role="status">Loading academic cohorts...</p>}
        {years?.length === 0 && <p>No academic cohorts are configured.</p>}
        {Boolean(years?.length) && (
          <label className="block text-sm text-slate-300">Discussion cohort
            <select className="mt-1 block rounded-lg border border-slate-700 bg-slate-950 p-2 text-white"
              value={yearId} onChange={(event) => setYearId(event.target.value)}>
              {years?.map((year) => <option key={year.id} value={year.id}>{year.label}</option>)}
            </select>
          </label>
        )}
        {yearId && <CourseDiscussionForum key={path} endpoint={path} heading="Subject discussion moderation" request={request} moderator />}
      </div>
    )}
  </details>;
}
