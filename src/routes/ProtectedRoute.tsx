import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { authService } from '../services/authService';
import type { UserRole } from '../types/auth';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRole: UserRole;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRole }) => {
  const location = useLocation();
  const isAuthenticated = authService.isAuthenticated();
  const currentUser = authService.getCurrentUser();

  if (!isAuthenticated || !currentUser) {
    // Redirect unauthenticated visitor to the specific role tab on the login screen
    return <Navigate to={`/login?role=${allowedRole}`} state={{ from: location }} replace />;
  }

  if (currentUser.role !== allowedRole) {
    // If authenticated as a different role, navigate them to their legitimate dashboard
    const roleRoutes: Record<UserRole, string> = {
      admin: '/admin/dashboard',
      user: '/user/dashboard',
      student: '/student/dashboard',
    };
    return <Navigate to={roleRoutes[currentUser.role] || '/login'} replace />;
  }

  return <>{children}</>;
};
