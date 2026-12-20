import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { authService } from '../services/authService';
import type { UserRole } from '../types/auth';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRole: UserRole;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRole }) => {
  const location = useLocation();
  const [checking, setChecking] = useState<boolean>(
    () => authService.isBackendConfigured() && !authService.isAuthenticated()
  );
  const [currentUser, setCurrentUser] = useState(() => authService.getCurrentUser());

  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  useEffect(() => {
    if (!authService.isBackendConfigured() || authService.isAuthenticated()) {
      return;
    }
    let mounted = true;
    authService.refreshSession().then((user) => {
      if (!mounted) return;
      setCurrentUser(user);
      setChecking(false);
    }).catch(() => {
      if (mounted) setSessionUnavailable(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  if (sessionUnavailable) {
    return <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 p-6 text-center text-slate-200">
      <p role="alert">Unable to reach the TREDA server to verify your session.</p>
      <button className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-slate-950"
        onClick={() => window.location.reload()}>Retry connection</button>
    </main>;
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0b1219] text-slate-300 text-sm">
        Verifying session...
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to={`/login?role=${allowedRole}`} state={{ from: location }} replace />;
  }

  if (currentUser.role !== allowedRole) {
    const roleRoutes: Record<UserRole, string> = {
      admin: '/admin/dashboard',
      user: '/user/dashboard',
      student: '/student/dashboard',
    };
    return <Navigate to={roleRoutes[currentUser.role] || '/login'} replace />;
  }

  return <>{children}</>;
};
