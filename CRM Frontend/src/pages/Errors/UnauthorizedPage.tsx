import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePermissions } from '../../hooks/usePermissions.ts';

interface UnauthorizedPageProps {
  missingPermission?: string;
}

export function UnauthorizedPage({ missingPermission }: UnauthorizedPageProps) {
  const { firstPermittedRoute } = usePermissions();

  return (
    <div className="flex min-h-[65vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <p className="mt-4 text-xs font-semibold tracking-wider text-rose-600 uppercase dark:text-rose-400">
          403 · Access Denied
        </p>
        <h1 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
          You don&apos;t have permission to view this page
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {missingPermission
            ? `Required permission: ${missingPermission}.`
            : 'This area is restricted based on your account permissions.'}{' '}
          Contact your Super Admin if you need access.
        </p>
        <Link
          to={firstPermittedRoute}
          className="mt-6 inline-flex items-center rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-indigo-700"
        >
          Go to allowed workspace
        </Link>
      </div>
    </div>
  );
}
