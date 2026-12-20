import { FacultyPermissions } from '../../components/users/FacultyPermissions';
import { ProfileEditor } from '../../../../src/components/common/ProfileEditor';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Users,
  GraduationCap,
  PlusCircle,
  Search,
  KeyRound,
  CheckCircle2,
  ShieldAlert,
  FileSpreadsheet,
  ShieldCheck,
  AlertTriangle,
  Mail,
} from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';
import { adminDataService } from '../../services/adminDataService';
import { BulkStudentImportModal } from '../../components/users/BulkStudentImportModal';
import { InviteAdminModal } from '../../components/users/InviteAdminModal';
import type { UserAccount } from '../../types/admin';

export const UserManagerCMS: React.FC = () => {
  const useBackend = adminAuthService.isBackendConfigured();
  const currentAdmin = adminAuthService.getCurrentAdmin();

  const [users, setUsers] = useState<UserAccount[]>(() =>
    useBackend ? [] : adminDataService.getUsers()
  );
  const [roleFilter, setRoleFilter] = useState<'all' | 'student' | 'user' | 'admin'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionWarning, setActionWarning] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [staff, setStaff] = useState<UserAccount | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showInviteAdminModal, setShowInviteAdminModal] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'student' | 'user'>('student');
  const [identifier, setIdentifier] = useState('');
  const [details, setDetails] = useState('');

  const loadBackendUsers = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: '1', page_size: '100' });
      if (roleFilter !== 'all') params.set('role', roleFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const res = await adminAuthService.request<{
        items: Array<{
          id: string;
          fullName: string;
          email: string;
          role: 'student' | 'user' | 'admin';
          identifier: string;
          enrolledDetails: string;
          status: 'active' | 'suspended';
          isEmailVerified: boolean;
          isSuperAdmin: boolean;
          isFaculty: boolean;
          createdAt: string;
        }>;
      }>(`/api/v1/admin/users?${params.toString()}`);

      setUsers(
        res.items.map((item) => ({
          id: item.id,
          fullName: item.fullName,
          email: item.email,
          role: item.role,
          identifier: item.identifier,
          enrolledDetails: item.enrolledDetails,
          status: item.status,
          isEmailVerified: item.isEmailVerified,
          isSuperAdmin: item.isSuperAdmin,
          isFaculty: item.isFaculty,
          createdAt: item.createdAt,
        }))
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load user directory.');
    }
  }, [roleFilter, searchQuery]);

  useEffect(() => {
    if (useBackend) {
      loadBackendUsers();
    }
  }, [useBackend, loadBackendUsers]);

  const handleToggleStatus = async (id: string) => {
    setActionError(null);
    setActionWarning(null);
    if (useBackend) {
      const current = users.find((u) => u.id === id);
      const nextStatus = current?.status === 'active' ? 'suspended' : 'active';
      try {
        await adminAuthService.request(`/api/v1/admin/users/${id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        });
        await loadBackendUsers();
        setActionSuccess(`Account status updated to ${nextStatus}.`);
        setTimeout(() => setActionSuccess(null), 3000);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Unable to update status.');
      }
      return;
    }
    adminDataService.toggleUserStatus(id);
    setUsers(adminDataService.getUsers());
  };

  const handleResetPassword = async (u: UserAccount) => {
    setActionError(null);
    setActionWarning(null);
    if (useBackend) {
      try {
        const res = await adminAuthService.request<{
          success: boolean;
          message: string;
          emailDelivered?: boolean | null;
        }>(`/api/v1/admin/users/${u.id}/reset-password`, { method: 'POST' });

        if (res.emailDelivered === false) {
          setActionWarning(res.message);
        } else {
          setActionSuccess(res.message);
          setTimeout(() => setActionSuccess(null), 3500);
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to trigger password reset.');
      }
      return;
    }
    setActionSuccess(`Temporary password reset credentials dispatched to ${u.email}.`);
    setTimeout(() => setActionSuccess(null), 3000);
  };

  const handleResendActivation = async (u: UserAccount) => {
    setActionSuccess(null);
    setActionError(null);
    setActionWarning(null);
    try {
      const res = await adminAuthService.request<{
        success: boolean;
        message: string;
        emailDelivered?: boolean | null;
      }>(`/api/v1/admin/users/${u.id}/resend-activation`, { method: 'POST' });

      if (!res.success || res.emailDelivered !== true) {
        setActionWarning(res.message);
      } else {
        setActionSuccess(res.message);
        setTimeout(() => setActionSuccess(null), 3500);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to resend activation link.');
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !email || !identifier) return;
    setActionSuccess(null);
    setActionError(null);
    setActionWarning(null);

    if (useBackend) {
      if (role !== 'student') {
        setActionError('Community Users must register via the public portal. Select Enrolled Academic Student to provision.');
        return;
      }
      try {
        const created = await adminAuthService.request<{
          emailDelivered?: boolean | null;
          emailWarning?: string | null;
        }>('/api/v1/admin/users/students', {
          method: 'POST',
          body: JSON.stringify({
            fullName: name,
            email,
            username: identifier.toLowerCase().replace(/[^a-z0-9_.-]/g, '_'),
            studentId: identifier,
            department: details || 'Department of Social Work',
          }),
        });
        await loadBackendUsers();
        setShowAddModal(false);
        setName('');
        setEmail('');
        setIdentifier('');
        setDetails('');
        if (created.emailDelivered !== true) {
          setActionWarning(created.emailWarning || 'Account created. Email delivery was not confirmed.');
        } else {
          setActionSuccess(`Provisioned student account for ${name}. Activation email sent.`);
          setTimeout(() => setActionSuccess(null), 3500);
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to provision student.');
      }
      return;
    }

    adminDataService.addUser({
      fullName: name,
      email,
      role,
      identifier,
      enrolledDetails: details || (role === 'student' ? 'MSW (Semester 1)' : 'General Learner Account'),
      status: 'active',
    });

    setUsers(adminDataService.getUsers());
    setShowAddModal(false);
    setName('');
    setEmail('');
    setIdentifier('');
    setDetails('');
    setActionSuccess(`Provisioned new ${role} account for ${name}.`);
    setTimeout(() => setActionSuccess(null), 3000);
  };

  const filtered = users.filter((u) => {
    const matchesRole = roleFilter === 'all' || u.role === roleFilter;
    const matchesSearch =
      u.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.identifier.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesRole && matchesSearch;
  });

  return (
    <div className="space-y-6 text-left animate-in fade-in duration-200">
      {/* Header */}
      <div className="p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-500/20 text-blue-400 border border-blue-500/30">
              Identity & Access Management
            </span>
            <span className="text-xs text-slate-400">
              Total Accounts: {users.length}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-400" />
            <span>User & Student Directory</span>
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Maintain institutional student rosters, manage community learners, invite administrators, and govern portal access status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {useBackend && (
            <>
              <button
                onClick={() => setShowBulkModal(true)}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold text-xs border border-slate-700 flex items-center gap-2 transition-all cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Bulk Import CSV/XLSX</span>
              </button>

              <button
                onClick={() => setShowInviteAdminModal(true)}
                className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-semibold text-xs border border-slate-700 flex items-center gap-2 transition-all cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{currentAdmin?.isSuperAdmin ? 'Invite Admin / Faculty' : 'Invite Admin'}</span>
              </button>
            </>
          )}

          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-md"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Provision Account</span>
          </button>
        </div>
      </div>

      {actionSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-800/80 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {actionWarning && (
        <div className="p-3.5 rounded-2xl bg-amber-950/40 border border-amber-700/80 text-amber-200 text-xs flex items-start gap-2 animate-in fade-in">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span role="alert">{actionWarning}</span>
        </div>
      )}

      {actionError && (
        <div className="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-800/80 text-rose-300 text-xs flex items-center gap-2 animate-in fade-in">
          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Filter and Search Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setRoleFilter('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all ${
              roleFilter === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            All Accounts ({users.length})
          </button>
          <button
            onClick={() => setRoleFilter('student')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 ${
              roleFilter === 'student'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Students ({users.filter((u) => u.role === 'student').length})</span>
          </button>
          <button
            onClick={() => setRoleFilter('user')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 ${
              roleFilter === 'user'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Learners ({users.filter((u) => u.role === 'user').length})</span>
          </button>
          {useBackend && (
            <button
              onClick={() => setRoleFilter('admin')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-all flex items-center gap-1.5 ${
                roleFilter === 'admin'
                  ? 'bg-amber-600 text-slate-950 font-bold'
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Staff ({users.filter((u) => u.role === 'admin').length})</span>
            </button>
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search name, email, roll no..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-xl text-xs bg-slate-900 border border-slate-800 text-white outline-none focus:border-amber-500"
          />
        </div>
      </div>

      {/* Accounts Table */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-3xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 uppercase font-semibold text-[10px] tracking-wider border-b border-slate-800">
              <tr>
                <th className="py-3.5 px-4">User Details</th>
                <th className="py-3.5 px-4">Role & Identifier</th>
                <th className="py-3.5 px-4">Affiliation / Enrollment</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filtered.map((u) => {
                const isActive = u.status === 'active';
                const badgeClass =
                  u.role === 'student'
                    ? 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/40'
                    : u.role === 'admin'
                    ? 'bg-amber-950/80 text-amber-300 border border-amber-700/50'
                    : 'bg-indigo-950/80 text-indigo-400 border border-indigo-800/40';

                return (
                  <tr key={u.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-white flex items-center gap-1.5">
                        <span>{u.fullName}</span>
                        {u.isSuperAdmin && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40">
                            Super
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">{u.email}</div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${badgeClass}`}>
                          {u.isFaculty ? 'faculty' : u.role}
                        </span>
                        <span className="font-mono text-slate-300 font-semibold">{u.identifier}</span>
                      </div>
                      {useBackend && (
                        <div className="text-[10px] mt-1">
                          {u.isEmailVerified ? (
                            <span className="text-emerald-400">Email Verified</span>
                          ) : (
                            <span className="text-amber-400">Pending Activation</span>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-slate-300">
                      {u.enrolledDetails}
                    </td>

                    <td className="py-3.5 px-4">
                      <button
                        onClick={() => handleToggleStatus(u.id)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                            : 'bg-rose-950 text-rose-400 border border-rose-800'
                        }`}
                        title="Click to toggle status"
                      >
                        {u.status}
                      </button>
                    </td>

                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {useBackend && currentAdmin?.isSuperAdmin && u.role === 'admin' && !u.isSuperAdmin &&
                        <button className="rounded-lg bg-slate-800 p-2 text-xs text-teal-300" onClick={() => setStaff(u)}>
                          Faculty permissions
                        </button>}
                      {useBackend && u.role !== 'admin' && (
                        <button onClick={() => setProfileId(u.id)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-teal-300 text-[11px] border border-slate-700">
                          Profile
                        </button>
                      )}
                      {useBackend && !u.isEmailVerified && (
                        <button
                          onClick={() => handleResendActivation(u)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 hover:text-emerald-200 text-[11px] font-medium border border-slate-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
                          title="Resend activation / invitation email"
                        >
                          <Mail className="w-3 h-3" />
                          <span>Resend Invite</span>
                        </button>
                      )}

                      <button
                        onClick={() => handleResetPassword(u)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 hover:text-amber-200 text-[11px] font-medium border border-slate-700 transition-colors inline-flex items-center gap-1 cursor-pointer"
                        title="Reset password credential"
                      >
                        <KeyRound className="w-3 h-3" />
                        <span>Reset Pass</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {staff && <FacultyPermissions account={staff} close={() => setStaff(null)} refresh={loadBackendUsers}/>}
      {profileId && <ProfileEditor client={adminAuthService} adminTarget={profileId}
        onSaved={() => void loadBackendUsers()} onClose={() => setProfileId(null)} />}

      {/* Add Student / User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white mb-1">Provision New Account</h3>
            <p className="text-xs text-slate-400 mb-4">Grant portal access credentials</p>

            <form onSubmit={handleAddUser} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Samuel K. John"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Email Address *</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. samuel@tredabangalore.org"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Account Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'student' | 'user')}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                  >
                    <option value="student">Enrolled Academic Student</option>
                    {!useBackend && <option value="user">Community Public Learner</option>}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">
                    {role === 'student' ? 'Student Roll No. *' : 'Username *'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={role === 'student' ? 'MSW-2026-055' : 'samuel_j'}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-300 mb-1">Academic Department / Note</label>
                <input
                  type="text"
                  placeholder={role === 'student' ? 'MSW (Semester 1) • Dept of Social Work' : 'General Practitioner'}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="flex items-center gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Student CSV/XLSX Modal */}
      {showBulkModal && (
        <BulkStudentImportModal
          onClose={() => setShowBulkModal(false)}
          onImported={async (msg, warning) => {
            setShowBulkModal(false);
            await loadBackendUsers();
            setActionSuccess(msg);
            if (warning) setActionWarning(warning);
            setTimeout(() => setActionSuccess(null), 4000);
          }}
        />
      )}

      {/* Invite Administrator Modal */}
      {showInviteAdminModal && (
        <InviteAdminModal
          canInviteSuperAdmin={Boolean(currentAdmin?.isSuperAdmin)}
          onClose={() => setShowInviteAdminModal(false)}
          onInvited={async (msg, warning) => {
            setShowInviteAdminModal(false);
            await loadBackendUsers();
            if (warning) {
              setActionWarning(warning);
            } else {
              setActionSuccess(msg);
              setTimeout(() => setActionSuccess(null), 4000);
            }
          }}
        />
      )}
    </div>
  );
};
