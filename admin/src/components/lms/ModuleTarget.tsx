import { useEffect, useState } from 'react';
import { adminAuthService } from '../../services/adminAuthService';

type Item = { id: string; title: string };
type Selection = { courseId?: string; moduleId?: string; isRequired?: boolean };
type Props = {
  value: Selection;
  change: (patch: Selection) => void;
};

export function ModuleTarget({ value, change }: Props) {
  const [courses, setCourses] = useState<Item[]>([]);
  const [modules, setModules] = useState<Item[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let live = true;
    async function list() {
      const items: Item[] = [];
      for (let page = 1; live; page++) {
        const result = await adminAuthService.request<{items: Item[]; total: number}>(
          '/api/v1/admin/courses?page_size=100&page=' + page,
        );
        items.push(...result.items);
        if (items.length >= result.total || !result.items.length) break;
      }
      if (live) setCourses(items);
    }
    list().catch(() => { if (live) setError('Unable to load courses. Reopen the form to retry.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (!value.courseId) return;
    let live = true;
    adminAuthService.request<{modules: Item[]}>('/api/v1/admin/courses/' + value.courseId)
      .then(result => { if (live) setModules(result.modules); })
      .catch(() => { if (live) setError('Unable to load modules. Select the course again.'); });
    return () => { live = false; };
  }, [value.courseId]);
  const style = 'mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal';
  return (
    <div className="md:col-span-2 grid gap-3 sm:grid-cols-2 text-xs font-semibold text-slate-700">
      <label>Course
        <select required className={style} value={value.courseId || ''} onChange={e => {
          setModules([]);
          setError('');
          change({ courseId: e.target.value, moduleId: '' });
        }}>
          <option value="">{loading ? 'Loading courses...' : 'Choose course'}</option>
          {courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
      </label>
      <label>Module
        <select required className={style} value={value.moduleId || ''}
          onChange={e => change({ moduleId: e.target.value })}>
          <option value="">Choose module</option>
          {modules.map(m => <option key={m.id} value={m.id}>{m.title}</option>)}
        </select>
      </label>
      <label className="sm:col-span-2 flex items-center gap-2">
        <input type="checkbox" checked={!!value.isRequired} onChange={e => change({isRequired: e.target.checked})}/>
        Required for course completion
      </label>
      {error && <p role="alert" className="text-rose-700">{error}</p>}
    </div>
  );
}
