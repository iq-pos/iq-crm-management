import { LockKeyhole, LogOut } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';

export function NoAccessPage() {
  const { user, logout } = useAuth();
  const { permittedNavItems, firstPermittedRoute } = usePermissions();
  const navigate = useNavigate();

  if (permittedNavItems.length > 0 && firstPermittedRoute !== '/no-access') {
    return <Navigate to={firstPermittedRoute} replace />;
  }

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400">
          <LockKeyhole className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-slate-100">
          No projects or modules assigned
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Your account ({user?.email}) is active, but the Super Admin has not assigned you to any project or enabled CRM modules for you yet. Once access is granted, this page will update automatically in real time.
        </p>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="mt-6 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );
}
