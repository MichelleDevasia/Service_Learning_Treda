import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  Search,
  Settings2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';
import {
  type AdmissionConfig,
  type AdmissionStatus,
  type DurationUnit,
  type StudentAdmissionRecord,
  calculateExpiryDate,
  getAdmissionStatus,
  getDaysRemaining,
  loadAdmissionConfig,
  loadStudentAdmissions,
  saveAdmissionConfig,
  updateStudentAdmission,
} from '../../../../src/services/admissionStore';

export const AdmissionManagementCMS: React.FC = () => {
  const isAdmin = adminAuthService.isAuthenticated();

  const connected = adminAuthService.isBackendConfigured();
  const [config, setConfig] = useState<AdmissionConfig>(() => connected
    ? { defaultDurationValue: 1, defaultDurationUnit: 'years' } : loadAdmissionConfig());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(connected);
  const [manualDate, setManualDate] = useState('');
  const [hasDefault, setHasDefault] = useState(false);
  const [admissions, setAdmissions] = useState<StudentAdmissionRecord[]>(() =>
    connected ? [] : loadStudentAdmissions()
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | AdmissionStatus>('All');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  async function loadDirectory() {
    const data = await adminAuthService.request<{ config: AdmissionConfig | null; students: StudentAdmissionRecord[] }>(
      '/api/v1/admin/admissions', { cache: 'no-store' });
    if (data.config) setConfig(data.config);
    setHasDefault(!!data.config);
    setAdmissions(data.students);
  }

  useEffect(() => {
    if (connected && isAdmin) {
      loadDirectory().catch(e => setError(e.message)).finally(() => setBusy(false));
    }
  }, [connected, isAdmin]);

  async function save(path: string, payload: AdmissionConfig | StudentAdmissionRecord) {
    setBusy(true);
    setError('');
    setStatusBanner(null);
    try {
      await adminAuthService.request('/api/v1/admin/admissions/' + path, {
        method: 'PUT', body: JSON.stringify(payload),
      });
      await loadDirectory();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save admission.');
      return false;
    } finally { setBusy(false); }
  }

  function statusOf(rec: StudentAdmissionRecord): AdmissionStatus {
    if (rec.expired) return 'Expired';
    return rec.expiryDate ? getAdmissionStatus(rec.expiryDate) : 'Active';
  }

  // Edit / Extend Modal
  const [editingRecord, setEditingRecord] = useState<StudentAdmissionRecord | null>(null);
  const [formStartDate, setFormStartDate] = useState('');
  const [formDurationValue, setFormDurationValue] = useState(1);
  const [formDurationUnit, setFormDurationUnit] = useState<DurationUnit>('years');

  const computedExpiryPreview = useMemo(() => {
    if (!formStartDate) return '';
    return calculateExpiryDate(formStartDate, formDurationValue, formDurationUnit);
  }, [formStartDate, formDurationValue, formDurationUnit]);

  const counts = useMemo(() => {
    let active = 0;
    let expiringSoon = 0;
    let expired = 0;
    admissions.forEach((rec) => {
      const status = statusOf(rec);
      if (status === 'Active') active++;
      else if (status === 'Expiring Soon') expiringSoon++;
      else expired++;
    });
    return { total: admissions.length, active, expiringSoon, expired };
  }, [admissions]);

  const filteredAdmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return admissions.filter((rec) => {
      const status = statusOf(rec);
      const matchesStatus = statusFilter === 'All' || status === statusFilter;
      const matchesQuery =
        !q ||
        rec.name.toLowerCase().includes(q) ||
        rec.email.toLowerCase().includes(q) ||
        rec.program.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [admissions, searchQuery, statusFilter]);

  if (!isAdmin) {
    return (
      <div className="bg-[#0c1420] border border-rose-800/60 rounded-2xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-rose-400 mx-auto" />
        <h2 className="text-base font-bold text-white">Administrator Access Required</h2>
        <p className="text-xs text-slate-400">
          Only authenticated administrators can manage student admission durations and expiry dates.
        </p>
      </div>
    );
  }

  const handleSaveDefaultConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const sanitized: AdmissionConfig = {
      defaultDurationValue: Math.max(1, Math.floor(config.defaultDurationValue)),
      defaultDurationUnit: config.defaultDurationUnit,
    };
    setConfig(sanitized);
    if (connected) {
      if (!window.confirm('Apply this duration to all students without an individual override? This may expire existing admissions.')) return;
      if (!await save('default', sanitized)) return;
    } else saveAdmissionConfig(sanitized);
    setStatusBanner(
      `Default admission duration updated to ${sanitized.defaultDurationValue} ${sanitized.defaultDurationUnit}.`
    );
  };

  const applyPreset = (value: number, unit: DurationUnit) => {
    const next: AdmissionConfig = { defaultDurationValue: value, defaultDurationUnit: unit };
    setConfig(next);
    if (connected) return;
    saveAdmissionConfig(next);
    setStatusBanner(`Default admission duration set to ${value} ${unit}.`);
  };

  const openEditModal = (rec: StudentAdmissionRecord) => {
    setEditingRecord(rec);
    setManualDate(rec.expiryDate || "");
    setFormStartDate(rec.startDate);
    setFormDurationValue(rec.durationValue);
    setFormDurationUnit(rec.durationUnit);
  };

  const handleQuickExtend = (extraMonths: number) => {
    if (manualDate) {
      setManualDate(calculateExpiryDate(manualDate, extraMonths, 'months'));
      return;
    }
    if (formDurationUnit === 'months') {
      setFormDurationValue((prev) => prev + extraMonths);
    } else if (extraMonths === 12) {
      setFormDurationValue((prev) => prev + 1);
    } else {
      setFormDurationUnit('months');
      setFormDurationValue((prev) => prev * 12 + extraMonths);
    }
  };

  const handleSaveStudentAdmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord || !formStartDate) return;

    const safeVal = Math.max(1, Math.floor(formDurationValue));
    const expiryDate = manualDate || calculateExpiryDate(formStartDate, safeVal, formDurationUnit);

    const updated: StudentAdmissionRecord = {
      ...editingRecord,
      startDate: formStartDate,
      durationValue: safeVal,
      durationUnit: formDurationUnit,
      expiryDate,
    };

    if (connected) {
      if (!await save(updated.id, updated)) return;
    } else setAdmissions(updateStudentAdmission(updated));
    setEditingRecord(null);
    setStatusBanner(`Updated admission validity for ${updated.name} (expires ${expiryDate}).`);
  };

  const renderStatusBadge = (expiryDate: string) => {
    const status = getAdmissionStatus(expiryDate);
    const days = getDaysRemaining(expiryDate);

    if (status === 'Active') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
          <CheckCircle2 className="w-3 h-3" />
          Active ({days}d left)
        </span>
      );
    }
    if (status === 'Expiring Soon') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
          <Clock className="w-3 h-3" />
          Expiring Soon ({days}d left)
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/30">
        <AlertTriangle className="w-3 h-3" />
        Expired
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#0c1420] border border-slate-800 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
            <CalendarClock className="w-4 h-4" />
            <span>LMS Administration • Admission Validity</span>
          </div>
          <h1 className="text-xl font-bold text-white mt-1">Admission Management</h1>
          <p className="text-xs text-slate-400 mt-1">
            Configure default admission durations, monitor expiry status, and extend student validity.
          </p>
        </div>
      </div>

      {busy && <p role="status" className="text-sm text-slate-400">Loading admissions...</p>}
      {error && !editingRecord && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      {connected && <p className="text-xs text-slate-400">
        Local server settings. {hasDefault ? 'Individual dates override the default.' : 'No default applied yet.'}
        {' '}Set a date below to override the duration. Use User Directory to suspend or reactivate accounts.
      </p>}
      {statusBanner && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border bg-emerald-950/50 border-emerald-700/60 text-emerald-300 text-xs font-medium">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Default Admission Duration Configuration */}
      <div className="bg-[#0c1420] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 text-slate-200 text-sm font-bold">
          <Settings2 className="w-4 h-4 text-amber-400" />
          <span>Default Admission Duration Configuration</span>
        </div>

        <form
          onSubmit={handleSaveDefaultConfig}
          className="flex flex-col md:flex-row md:items-end gap-3"
        >
          <div className="w-full md:w-40">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Duration Value
            </label>
            <input
              type="number"
              min={1}
              max={120}
              value={config.defaultDurationValue}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  defaultDurationValue: Number(e.target.value) || 1,
                }))
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="w-full md:w-44">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Duration Unit
            </label>
            <select
              value={config.defaultDurationUnit}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  defaultDurationUnit: e.target.value as DurationUnit,
                }))
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
            >
              <option value="months">Months</option>
              <option value="years">Years</option>
            </select>
          </div>

          <button
            type="submit" disabled={busy}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
          >
            Save Default Duration
          </button>

          <div className="flex flex-wrap items-center gap-1.5 md:ml-auto">
            <span className="text-[11px] text-slate-500 mr-1">Presets:</span>
            <button
              type="button"
              onClick={() => applyPreset(6, 'months')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:border-amber-500/50 cursor-pointer"
            >
              6 Months
            </button>
            <button
              type="button"
              onClick={() => applyPreset(12, 'months')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:border-amber-500/50 cursor-pointer"
            >
              12 Months
            </button>
            <button
              type="button"
              onClick={() => applyPreset(1, 'years')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:border-amber-500/50 cursor-pointer"
            >
              1 Year
            </button>
            <button
              type="button"
              onClick={() => applyPreset(2, 'years')}
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:border-amber-500/50 cursor-pointer"
            >
              2 Years
            </button>
          </div>
        </form>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0c1420] border border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] text-slate-400 uppercase font-semibold">Total Admitted</p>
          <p className="text-2xl font-bold text-white mt-1">{counts.total}</p>
        </div>
        <div className="bg-[#0c1420] border border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] text-emerald-400 uppercase font-semibold">Active</p>
          <p className="text-2xl font-bold text-emerald-400 mt-1">{counts.active}</p>
        </div>
        <div className="bg-[#0c1420] border border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] text-amber-400 uppercase font-semibold">Expiring Soon</p>
          <p className="text-2xl font-bold text-amber-400 mt-1">{counts.expiringSoon}</p>
        </div>
        <div className="bg-[#0c1420] border border-slate-800 rounded-2xl p-4">
          <p className="text-[11px] text-rose-400 uppercase font-semibold">Expired</p>
          <p className="text-2xl font-bold text-rose-400 mt-1">{counts.expired}</p>
        </div>
      </div>

      {/* Search, Filter & Student Table */}
      <div className="bg-[#0c1420] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search students by name or email..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center gap-2">
            {(['All', 'Active', 'Expiring Soon', 'Expired'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                  statusFilter === status
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4">Student</th>
                <th className="py-2.5 pr-4">Program</th>
                <th className="py-2.5 pr-4">Start Date</th>
                <th className="py-2.5 pr-4">Duration</th>
                <th className="py-2.5 pr-4">Expiry Date</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredAdmissions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No student admission records match your filter.
                  </td>
                </tr>
              ) : (
                filteredAdmissions.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-900/40">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-slate-100">{rec.name}</p>
                      <p className="text-[11px] text-slate-400">{rec.email}{rec.accountStatus && ' / ' + rec.accountStatus}</p>
                    </td>
                    <td className="py-3 pr-4 text-slate-300">{rec.program}</td>
                    <td className="py-3 pr-4 font-mono text-slate-300">{rec.startDate}</td>
                    <td className="py-3 pr-4 text-slate-300">
                      {rec.durationValue} {rec.durationUnit}
                    </td>
                    <td className="py-3 pr-4 font-mono text-slate-200">{rec.expiryDate || 'Not set'}</td>
                    <td className="py-3 pr-4">{rec.expired ? 'Expired' : rec.scheduled ? 'Scheduled' : rec.expiryDate ? renderStatusBadge(rec.expiryDate) : 'No expiry'}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 hover:border-amber-500/50 hover:text-amber-300 text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit / Extend</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit / Extend Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md bg-[#0c1420] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-white">Edit / Extend Admission</h2>
                <p className="text-[11px] text-slate-400">{editingRecord.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && <p role="alert" className="px-5 text-sm text-rose-300">{error}</p>}
            <form onSubmit={handleSaveStudentAdmission} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Admission Start Date
                </label>
                <input
                  type="date"
                  value={formStartDate}
                  required onChange={(e) => { setManualDate(''); setFormStartDate(e.target.value); }}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Duration Value
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={formDurationValue}
                    onChange={(e) => { setManualDate(''); setFormDurationValue(Number(e.target.value) || 1); }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Duration Unit
                  </label>
                  <select
                    value={formDurationUnit}
                    onChange={(e) => { setManualDate(''); setFormDurationUnit(e.target.value as DurationUnit); }}
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-amber-500"
                  >
                    <option value="months">Months</option>
                    <option value="years">Years</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">Quick Extend:</span>
                <button
                  type="button"
                  onClick={() => handleQuickExtend(6)}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-amber-300 hover:border-amber-500/50 cursor-pointer"
                >
                  +6 Months
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickExtend(12)}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-amber-300 hover:border-amber-500/50 cursor-pointer"
                >
                  +1 Year
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 flex items-center justify-between text-xs">
                <label htmlFor="admission-end" className="text-slate-400">Valid through (IST)</label>
                <input id="admission-end" type="date" required min={formStartDate}
                  className="bg-slate-900 text-amber-400" value={manualDate || computedExpiryPreview}
                  onChange={e => setManualDate(e.target.value)} />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit" disabled={busy}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Save Validity
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
