import React, { useState } from 'react';
import { ShieldCheck, ShieldAlert, X } from 'lucide-react';
import { adminAuthService } from '../../services/adminAuthService';

interface InviteAdminModalProps {
  canInviteSuperAdmin: boolean;
  onClose: () => void;
  onInvited: (message: string, warning?: string | null) => void;
}

export const InviteAdminModal: React.FC<InviteAdminModalProps> = ({
  canInviteSuperAdmin,
  onClose,
  onInvited,
}) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [title, setTitle] = useState('Academic Coordinator');
  const [department, setDepartment] = useState('TREDA Administration');
  const [isFaculty, setIsFaculty] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await adminAuthService.request<{
        fullName: string;
        email: string;
        emailDelivered?: boolean | null;
        emailWarning?: string | null;
      }>('/api/v1/admin/users/admins', {
        method: 'POST',
        body: JSON.stringify({
          fullName,
          email,
          username,
          title,
          department,
          isFaculty,
          isSuperAdmin: canInviteSuperAdmin && !isFaculty && isSuperAdmin,
        }),
      });

      onInvited(
        res.emailDelivered === false
          ? `Administrator account created for ${res.fullName}.`
          : `Invitation sent to ${res.email} for ${res.fullName}.`,
        res.emailWarning
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite administrator.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl text-left">
        <div className="flex items-start justify-between mb-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>{isFaculty ? 'Invite Faculty' : 'Invite Administrator'}</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Send an activation link to a new TREDA staff member.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="mb-3 p-3 rounded-xl bg-rose-950/40 border border-rose-800/80 text-rose-200 text-xs flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-300 mb-1">Full Name *</label>
            <input
              type="text"
              required
              minLength={2}
              placeholder="e.g. Fr. Thomas Mathew"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Official Email *</label>
              <input
                type="email"
                required
                placeholder="thomas@tredabangalore.org"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Username *</label>
              <input
                type="text"
                required
                minLength={3}
                pattern="^[a-zA-Z0-9_.-]+$"
                placeholder="fr_thomas"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-300 mb-1">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-white outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {canInviteSuperAdmin && <label className="block text-sm text-white">Access level
            <select className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2" value={isFaculty ? 'faculty' : 'admin'}
              onChange={e => {
                const restricted = e.target.value === 'faculty';
                setIsFaculty(restricted);
                setIsSuperAdmin(false);
                setTitle(restricted ? 'Faculty Officer' : 'Academic Coordinator');
              }}>
              <option value="admin">Administrator</option>
              <option value="faculty">Faculty (assigned classes only)</option>
            </select>
          </label>}
          {isFaculty ? <p className="text-xs text-emerald-300">No classes are accessible until you assign permissions in User Directory.</p> : canInviteSuperAdmin ? (
            <label className="flex items-center gap-2 text-slate-300 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isSuperAdmin}
                onChange={(e) => setIsSuperAdmin(e.target.checked)}
                className="rounded border-slate-700 bg-slate-950 text-amber-500"
              />
              <span>Grant Super Administrator privileges</span>
            </label>
          ) : (
            <p className="text-[11px] text-slate-500 pt-1">
              Invites created by ordinary administrators are provisioned with standard Administrator permissions only.
            </p>
          )}

          <div className="flex items-center gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-slate-950 font-bold cursor-pointer"
            >
              {isSubmitting ? 'Sending...' : 'Send Admin Invitation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
