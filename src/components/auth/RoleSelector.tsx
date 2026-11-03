import React from 'react';
import { User, GraduationCap } from 'lucide-react';
import type { UserRole } from '../../types/auth';

interface RoleSelectorProps {
  currentRole: UserRole;
  onRoleChange: (role: UserRole) => void;
}

interface RoleOption {
  id: UserRole;
  label: string;
  badge: string;
  icon: React.ReactNode;
  hint: string;
}

const ROLES: RoleOption[] = [
  {
    id: 'user',
    label: 'User',
    badge: 'Learner',
    icon: <User className="w-4 h-4" />,
    hint: 'Prospective students, practitioners & general accounts',
  },
  {
    id: 'student',
    label: 'Student',
    badge: 'Academic ID',
    icon: <GraduationCap className="w-4 h-4" />,
    hint: 'Enrolled students with university / institutional credentials',
  },
];

export const RoleSelector: React.FC<RoleSelectorProps> = ({ currentRole, onRoleChange }) => {
  return (
    <div className="w-full mb-6">
      <div
        role="tablist"
        aria-label="Authentication Role Selection"
        className="grid grid-cols-2 p-1.5 bg-slate-900/90 border border-slate-800 rounded-2xl relative shadow-inner"
      >
        {ROLES.map((role) => {
          const isActive = currentRole === role.id;
          return (
            <button
              key={role.id}
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-${role.id}`}
              id={`tab-${role.id}`}
              onClick={() => onRoleChange(role.id)}
              className={`
                relative flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl font-medium text-xs sm:text-sm
                transition-all duration-200 select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500
                ${
                  isActive
                    ? 'bg-slate-800 text-white shadow-md border border-slate-700/80 font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }
              `}
            >
              <span className={`transition-colors ${isActive ? 'text-emerald-400' : 'text-slate-500'}`}>
                {role.icon}
              </span>
              <span>{role.label}</span>
              {isActive && (
                <span className="hidden md:inline-block text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-950/80 text-emerald-300 border border-emerald-800/40">
                  {role.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 text-center px-2">
        <p className="text-xs text-slate-400 font-normal">
          {ROLES.find((r) => r.id === currentRole)?.hint}
        </p>
      </div>
    </div>
  );
};
