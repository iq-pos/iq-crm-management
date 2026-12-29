import { useQueryClient } from '@tanstack/react-query';
import { FolderKanban, Layers } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Dropdown, type DropdownOption } from '../common/Dropdown.tsx';
import { NAVIGATION_ITEMS } from '../../config/navigation.ts';
import { useAppDispatch, useAppSelector } from '../../store/hooks.ts';
import { setActiveProjectId, type ActiveProjectId } from '../../store/projectSlice.ts';

export function ProjectSwitcher() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  const isSuperAdmin = useAppSelector((state) => state.auth.isSuperAdmin);
  const assignedProjects = useAppSelector((state) => state.project.assignedProjects);
  const activeProjectId = useAppSelector((state) => state.project.activeProjectId);

  const activeProject =
    typeof activeProjectId === 'number'
      ? assignedProjects.find((p) => p.id === activeProjectId) ?? null
      : null;

  const handleChange = (raw: string) => {
    const next: ActiveProjectId = raw === 'all' ? 'all' : Number(raw);
    dispatch(setActiveProjectId(next));
    void queryClient.invalidateQueries();

    // If a non-Super-Admin switches into a project where current route is not permitted, redirect safely
    if (!isSuperAdmin && typeof next === 'number') {
      const targetProj = assignedProjects.find((p) => p.id === next);
      if (targetProj) {
        const permSet = new Set(targetProj.permissions);
        const currentNav = NAVIGATION_ITEMS.find((n) =>
          location.pathname.startsWith(n.path),
        );
        if (currentNav && !permSet.has(currentNav.permission)) {
          const fallback =
            NAVIGATION_ITEMS.find((n) => permSet.has(n.permission))?.path ??
            '/no-access';
          navigate(fallback, { replace: true });
        }
      }
    }
  };

  if (!isSuperAdmin && assignedProjects.length === 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
        <FolderKanban className="h-3.5 w-3.5" />
        No projects assigned
      </span>
    );
  }

  const projectOptions: DropdownOption[] = [
    ...(isSuperAdmin
      ? [{ value: 'all', label: 'All Projects (Global)' }]
      : []),
    ...assignedProjects.map((project) => ({
      value: String(project.id),
      label: `${project.code} — ${project.name}${
        !isSuperAdmin ? ` (${project.roleName})` : ''
      }`,
      colorDot: project.color,
    })),
  ];

  return (
    <Dropdown
      ariaLabel="Active project switcher"
      size="sm"
      fullWidth={false}
      minMenuWidth={240}
      searchable={projectOptions.length > 5}
      searchPlaceholder="Search projects..."
      value={activeProjectId === null ? '' : String(activeProjectId)}
      onChange={handleChange}
      options={projectOptions}
      prefixIcon={
        !activeProject ? (
          <Layers className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
        ) : undefined
      }
      buttonClassName="max-w-[200px] bg-slate-50 font-semibold sm:max-w-[250px] sm:text-sm dark:bg-slate-800/80"
    />
  );
}
