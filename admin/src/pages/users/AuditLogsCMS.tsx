import React, { useEffect, useState } from 'react';
import { adminAuthService } from '../../services/adminAuthService';
import type { LiveAuditLog } from '../../services/adminOperations';
import { ShieldCheck, History, Search } from 'lucide-react';
import { adminDataService } from '../../services/adminDataService';
import type { AuditLog } from '../../types/admin';

interface AuditPage { items: LiveAuditLog[]; nextOffset: number | null }

const initialFilters = { source: '', actor: '', action: '', search: '', start: '', end: '' };
const field = 'mt-1 block w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white';

function localDay(date: string, next = false) {
  const value = new Date(date + 'T00:00:00');
  if (next) value.setDate(value.getDate() + 1);
  return value.toISOString();
}

export const AuditLogsCMS: React.FC = () => {
  const connected = adminAuthService.isBackendConfigured();
  const [logs] = useState<AuditLog[]>(() => connected ? [] : adminDataService.getAuditLogs());
  const [draft, setDraft] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState<AuditPage | null>(null);
  const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [catFilter, setCatFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ offset: String(offset) });
    for (const [key, value] of Object.entries(filters)) {
      if (!value.trim()) continue;
      params.set(key, key === 'start' ? localDay(value) : key === 'end' ? localDay(value, true) : value.trim());
    }
    adminAuthService.request<AuditPage>('/api/v1/admin/audit-logs?' + params, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setPage(data); })
      .catch(err => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Unable to load audit records.');
      });
    return () => controller.abort();
  }, [connected, filters, offset, revision]);

  function apply(next: typeof initialFilters) {
    setError('');
    setPage(null);
    setOffset(0);
    setFilters(next);
    setRevision(value => value + 1);
  }

  const filtered = connected ? (page?.items || []).map(log => ({
    ...log, timestamp: new Date(log.timestamp).toLocaleString(),
  })) : logs.filter((log) => {
    const matchesCat = catFilter === 'all' || log.category === catFilter;
    const matchesSearch =
      log.action.toLowerCase().includes(search.toLowerCase()) ||
      log.details.toLowerCase().includes(search.toLowerCase()) ||
      log.performedBy.toLowerCase().includes(search.toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="space-y-6 text-left animate-in fade-in duration-200">
      {/* Header */}
      <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-400 border border-amber-500/30">
              Security Governance
            </span>
            <span className="text-xs text-slate-400">
              Audit Trails & Operational Logs
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <span>Administrative Audit & System Logs</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Historical trace of administrative actions, CMS publications, grade approvals, and security events.
          </p>
        </div>
      </div>

      {/* Filter Row */}
      {connected ? (
        <form className="grid gap-3 rounded-2xl border border-slate-800 p-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={event => {
          event.preventDefault();
          if (draft.start && draft.end && draft.start > draft.end) {
            setError('Choose an end date on or after the start date.');
            return;
          }
          apply(draft);
        }}>
          <label className="text-xs">Source<select className={field} value={draft.source}
            onChange={event => setDraft({ ...draft, source: event.target.value })}>
            <option value="">All records</option><option value="lms">LMS activity</option><option value="auth">Authentication and account activity</option>
          </select></label>
          <label className="text-xs">Performed by<input className={field} maxLength={160} value={draft.actor}
            onChange={event => setDraft({ ...draft, actor: event.target.value })} /></label>
          <label className="text-xs">Action<input className={field} maxLength={160} value={draft.action}
            onChange={event => setDraft({ ...draft, action: event.target.value })} /></label>
          <label className="text-xs">Details contain<input className={field} maxLength={160} value={draft.search}
            onChange={event => setDraft({ ...draft, search: event.target.value })} /></label>
          <label className="text-xs">From date<input type="date" className={field} value={draft.start}
            onChange={event => setDraft({ ...draft, start: event.target.value })} /></label>
          <label className="text-xs">Through date<input type="date" className={field} value={draft.end}
            onChange={event => setDraft({ ...draft, end: event.target.value })} /></label>
          <div className="flex gap-3 sm:col-span-2">
            <button type="submit" className="rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-slate-950">Apply filters</button>
            <button type="button" className="rounded-lg border border-slate-700 px-3 py-2 text-sm" onClick={() => {
              setDraft(initialFilters); apply(initialFilters);
            }}>Clear filters</button>
          </div>
        </form>
      ) : <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2 flex-wrap">
          {['all', 'CMS', 'Academic LMS', 'Course LMS', 'Grading', 'Security', 'Bookings'].map((cat) => (
            <button
              key={cat}
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
                catFilter === cat
                  ? 'bg-amber-600 text-slate-950 font-bold'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {cat.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search action, details, admin..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs bg-slate-900 border border-slate-800 text-white outline-none focus:border-amber-500"
          />
        </div>
      </div>

      }
      {error && <div className="rounded-xl border border-rose-800 p-3 text-sm text-rose-300">
        <p role="alert">{error}</p>
        <button type="button" className="mt-2 underline" onClick={() => apply(filters)}>Reload audit records</button>
      </div>}
      {connected && !page && !error && <p role="status" className="text-sm text-slate-400">Loading audit records...</p>}
      {(!connected || page) && filtered.length === 0 && <p className="text-sm text-slate-400">No audit records match these filters.</p>}

      {/* Logs Table */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="py-3.5 px-4">Event Category</th>
                <th className="py-3.5 px-4">Action</th>
                <th className="py-3.5 px-4">Operation Details</th>
                <th className="py-3.5 px-4">Performed By</th>
                <th className="py-3.5 px-4 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3.5 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-800 text-amber-300 border border-slate-700">
                      {log.category}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-bold text-white">
                    {log.action}
                  </td>
                  <td className="py-3.5 px-4 text-slate-300">
                    {log.details}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-slate-400">
                    {log.performedBy}
                  </td>
                  <td className="py-3.5 px-4 text-right text-slate-500 font-mono text-[11px]">
                    <div className="flex items-center justify-end gap-1">
                      <History className="w-3 h-3 text-slate-600" />
                      <span>{log.timestamp}</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {connected && (offset > 0 || page?.nextOffset != null) && (
        <nav aria-label="Audit pages" className="flex flex-wrap gap-3">
          <button type="button" disabled={offset === 0 || !page} className="rounded-lg border border-slate-700 px-3 py-2 text-sm disabled:opacity-50"
            onClick={() => { setPage(null); setError(''); setOffset(offset - 25); }}>Previous page</button>
          <button type="button" disabled={page?.nextOffset == null} className="rounded-lg border border-slate-700 px-3 py-2 text-sm disabled:opacity-50"
            onClick={() => { if (page?.nextOffset != null) { setPage(null); setError(''); setOffset(page.nextOffset); } }}>Next page</button>
        </nav>
      )}
    </div>
  );
};

