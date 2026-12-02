import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { LoadingSpinner } from '../ui/StateFeedback';
import { useAuth } from '../../context/AuthContext';
import type { UserRole } from '../../services/authApi';

interface ProtectedRouteProps {
  children: ReactNode;
  requireVerified?: boolean;
  allowedRoles?: UserRole[];
}

export function ProtectedRoute({
  children,
  requireVerified = false,
  allowedRoles,
}: ProtectedRouteProps) {
  const { user, isLoading, hasActiveSession, sessionExpired } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingSpinner label="Checking authentication status..." />;
  }

  if (!user || !hasActiveSession) {
    return (
      <Navigate
        to="/login"
        state={{ from: location.pathname, sessionExpired }}
        replace
      />
    );
  }

  if (requireVerified && (!user.emailVerified || !user.phoneVerified || user.accountStatus !== 'ACTIVE')) {
    if (!user.emailVerified) {
      return <Navigate to="/verify-pending" replace />;
    }
    return <Navigate to="/verify-phone" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <Navigate
        to="/auth-error?reason=forbidden"
        replace
      />
    );
  }

  return <>{children}</>;
}
