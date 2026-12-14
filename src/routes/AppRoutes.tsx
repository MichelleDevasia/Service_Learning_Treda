import { VerifyCertificatePage } from '../pages/VerifyCertificatePage';
import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { AuthCallbackPage } from '../pages/AuthCallbackPage';
import { VerifyEmailPage } from '../pages/VerifyEmailPage';
import { ResetPasswordPage } from '../pages/ResetPasswordPage';
import { ActivateAccountPage } from '../pages/ActivateAccountPage';
import { UserDashboard } from '../pages/dashboards/UserDashboard';
import { StudentDashboard } from '../pages/dashboards/StudentDashboard';
import { ProtectedRoute } from './ProtectedRoute';

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Root redirect to login */}
      <Route path="/" element={<Navigate to="/login" replace />} />

      {/* Authentication Pages (Student and Community User only) */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/activate-account" element={<ActivateAccountPage />} />
      <Route path="/auth/callback/google" element={<AuthCallbackPage />} />

      {/* Role-Protected Normal User Dashboard */}
      <Route
        path="/user/dashboard/*"
        element={
          <ProtectedRoute allowedRole="user">
            <UserDashboard />
          </ProtectedRoute>
        }
      />

      {/* Role-Protected Student Dashboard */}
      <Route
        path="/student/dashboard/*"
        element={
          <ProtectedRoute allowedRole="student">
            <StudentDashboard />
          </ProtectedRoute>
        }
      />

      <Route path="/certificates/verify/:code" element={<VerifyCertificatePage key={window.location.pathname} />} />

      {/* Wildcard Fallback */}
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
};
