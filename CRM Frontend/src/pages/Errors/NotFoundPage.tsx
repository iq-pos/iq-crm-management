import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';

export function NotFoundPage() {
  const { isAuthenticated } = useAuth();
  const { firstPermittedRoute } = usePermissions();

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <Compass className="h-6 w-6" />
        </div>
        <p className="mt-4 text-xs font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
          404 · Not Found
        </p>
        <h1 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          The page you are looking for does not exist or may have moved.
        </p>
        <Link
          to={isAuthenticated ? firstPermittedRoute : '/login'}
          className="mt-6 inline-flex items-center rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
        >
          {isAuthenticated ? 'Back to workspace' : 'Back to login'}
        </Link>
      </div>
    </div>
  );
}
