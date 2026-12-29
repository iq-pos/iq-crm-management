import { NAVIGATION_ITEMS } from '../../config/navigation.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { Can } from '../../components/common/Can.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';

interface ModulePlaceholderPageProps {
  moduleKey: string;
}

export function ModulePlaceholderPage({ moduleKey }: ModulePlaceholderPageProps) {
  const { permissions, isSuperAdmin, dataScope } = usePermissions();
  const item = NAVIGATION_ITEMS.find((n) => n.key === moduleKey);
  if (!item) return null;

  const Icon = item.icon;
  const modulePermissions = permissions.filter((code) =>
    code.startsWith(`${moduleKey}.`),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
            <Icon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase dark:text-indigo-400">
              {item.section}
            </p>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {item.label}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {item.description}
            </p>
          </div>
        </div>
        <StatusBadge
          label={`Data scope: ${isSuperAdmin ? 'all' : (dataScope ?? 'own')}`}
          tone="indigo"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Your granted actions for {item.label}
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {modulePermissions.length === 0 ? (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                No actions granted
              </span>
            ) : (
              modulePermissions.map((code) => (
                <StatusBadge key={code} label={code} tone="emerald" />
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Action-level guard preview (&lt;Can /&gt;)
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <Can
              permission={`${moduleKey}.create`}
              fallback={<StatusBadge label="Create hidden" tone="slate" />}
            >
              <span className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white">
                + Create {item.label.replace(/s$/, '')}
              </span>
            </Can>
            <Can
              permission={`${moduleKey}.edit`}
              fallback={<StatusBadge label="Edit hidden" tone="slate" />}
            >
              <span className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">
                Edit
              </span>
            </Can>
            <Can
              permission={`${moduleKey}.delete`}
              fallback={<StatusBadge label="Delete hidden" tone="slate" />}
            >
              <span className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                Delete
              </span>
            </Can>
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Full CRUD screens for this module will be implemented in Phases 5–7.
          </p>
        </div>
      </div>
    </div>
  );
}
