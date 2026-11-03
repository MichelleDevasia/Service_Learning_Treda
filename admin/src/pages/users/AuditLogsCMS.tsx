import React, { useState } from 'react';
import { ShieldCheck, History, Search } from 'lucide-react';
import { adminDataService } from '../../services/adminDataService';
import type { AuditLog } from '../../types/admin';

export const AuditLogsCMS: React.FC = () => {
  const [logs] = useState<AuditLog[]>(adminDataService.getAuditLogs());
  const [catFilter, setCatFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const filtered = logs.filter((log) => {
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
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
    </div>
  );
};

