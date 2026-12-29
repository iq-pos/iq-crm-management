import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Bug,
  FolderKanban,
  Pencil,
  Plus,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.tsx';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { SearchInput } from '../../components/common/SearchInput.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import { useDebounce } from '../../hooks/useDebounce.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import { fetchMeRequest } from '../../services/auth.service.ts';
import {
  archiveProjectRequest,
  listProjectsRequest,
} from '../../services/projects.service.ts';
import { setSession } from '../../store/authSlice.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import { setActiveProjectId } from '../../store/projectSlice.ts';
import { formatCurrency } from '../../types/crm.ts';
import {
  PROJECT_CATEGORY_OPTIONS,
  type Project,
} from '../../types/project.ts';
import { ProjectAccessModal } from './ProjectAccessModal.tsx';
import { ProjectFormModal } from './ProjectFormModal.tsx';

export function ProjectsPage() {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();
  const { isSuperAdmin, can } = usePermissions();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [accessProject, setAccessProject] = useState<Project | null>(null);
  const [archivingProject, setArchivingProject] = useState<Project | null>(null);

  const debouncedSearch = useDebounce(search, 250);

  const projectsQuery = useQuery({
    queryKey: ['projects', { search: debouncedSearch, category: categoryFilter }],
    queryFn: () =>
      listProjectsRequest({
        search: debouncedSearch.trim() || undefined,
        category: categoryFilter || undefined,
      }),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: number) => archiveProjectRequest(id),
    onSuccess: async () => {
      toast.success('Project archived.');
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      const session = await fetchMeRequest();
      dispatch(setSession(session));
      setArchivingProject(null);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to archive project'));
    },
  });

  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);

  const handleOpenProject = (p: Project) => {
    dispatch(setActiveProjectId(p.id));
    void queryClient.invalidateQueries();
    toast.success(`Switched workspace to ${p.name}`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <FolderKanban className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Projects &amp; Products
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {isSuperAdmin
              ? 'Create products/projects, assign sales, developer & QA members, and configure per-project access.'
              : 'Showing only projects assigned to your account.'}
          </p>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => {
              setEditingProject(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            New Project
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search projects by name, code, or description..."
          label="Search projects"
          className="min-w-[220px] flex-1"
        />
        <Dropdown
          ariaLabel="Filter by category"
          fullWidth={false}
          className="min-w-[180px]"
          searchable={PROJECT_CATEGORY_OPTIONS.length > 5}
          searchPlaceholder="Search categories..."
          value={categoryFilter}
          onChange={setCategoryFilter}
          options={[
            { value: '', label: 'All categories' },
            ...PROJECT_CATEGORY_OPTIONS,
          ]}
        />
      </div>

      {/* Cards Grid */}
      {projectsQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <FolderKanban className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
            No projects yet
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {isSuperAdmin
              ? 'Create your first software project to start tracking leads, deals, customers, and bugs.'
              : 'Ask your Super Admin to assign you to a project.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <div
              key={p.id}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white shadow-sm"
                    style={{ backgroundColor: p.color }}
                  >
                    {p.code.slice(0, 4)}
                  </div>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => handleOpenProject(p)}
                      className="truncate text-left text-base font-bold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
                    >
                      {p.name}
                    </button>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.code} • <span className="capitalize">{p.category}</span>
                      {p.version ? ` • ${p.version}` : ''}
                    </p>
                  </div>
                </div>
                <StatusBadge
                  label={p.status}
                  tone={
                    p.status === 'active'
                      ? 'emerald'
                      : p.status === 'maintenance'
                        ? 'amber'
                        : 'slate'
                  }
                />
              </div>

              <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-xs text-slate-600 dark:text-slate-400">
                {p.description || 'No description provided.'}
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center dark:bg-slate-800/60">
                <div>
                  <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {p.leadsCount}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Leads
                  </p>
                </div>
                <div>
                  <p className="flex items-center justify-center gap-1 text-lg font-bold text-rose-600 dark:text-rose-400">
                    <Bug className="h-3.5 w-3.5" />
                    {p.openBugsCount}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Open Bugs
                  </p>
                </div>
                <div>
                  <p className="text-lg font-bold text-indigo-600 dark:text-indigo-400">
                    {p.membersCount}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Members
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Base: {formatCurrency(p.basePrice)}</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Won: {formatCurrency(p.wonRevenue)}
                </span>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleOpenProject(p)}
                  className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  Open Workspace
                </button>

                <div className="flex items-center gap-1">
                  {(isSuperAdmin || can('projects.assign_users')) && (
                    <button
                      type="button"
                      onClick={() => setAccessProject(p)}
                      title="Manage members & permissions"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Users className="h-3.5 w-3.5" />
                      Access
                    </button>
                  )}
                  {isSuperAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProject(p);
                          setFormOpen(true);
                        }}
                        aria-label={`Edit ${p.name}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setArchivingProject(p)}
                        aria-label={`Archive ${p.name}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ProjectFormModal
        isOpen={formOpen}
        editingProject={editingProject}
        onClose={() => setFormOpen(false)}
      />

      <ProjectAccessModal
        project={accessProject}
        onClose={() => setAccessProject(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(archivingProject)}
        onClose={() => setArchivingProject(null)}
        onConfirm={() => {
          if (archivingProject) archiveMutation.mutate(archivingProject.id);
        }}
        title="Archive project?"
        description={`"${archivingProject?.name ?? ''}" will be archived and hidden from active project switchers. Existing historical records remain safe.`}
        confirmLabel="Archive Project"
        confirmTone="danger"
        isLoading={archiveMutation.isPending}
      />
    </div>
  );
}
