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

  useEffect(() => {
    if (!authService.isBackendConfigured() || authService.isAuthenticated()) {
      return;
    }
    let mounted = true;
    authService.refreshSession().then((user) => {
      if (!mounted) return;
      setCurrentUser(user);
      setChecking(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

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
