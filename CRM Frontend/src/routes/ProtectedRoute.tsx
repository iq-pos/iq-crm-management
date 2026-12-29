import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { LoadingScreen } from '../components/common/LoadingScreen.tsx';
import { useAuth } from '../hooks/useAuth.ts';

export function ProtectedRoute() {
  const { isAuthenticated, isInitialized } = useAuth();
  const location = useLocation();

  if (!isInitialized) {
    return <LoadingScreen message="Restoring your session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <Outlet />;
}
