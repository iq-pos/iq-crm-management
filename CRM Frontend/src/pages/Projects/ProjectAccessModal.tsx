import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.tsx';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import {
  NAVIGATION_ITEMS,
  NAVIGATION_SECTIONS,
  type NavItem,
} from '../../config/navigation.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import {
  assignProjectMemberRequest,
  listProjectMembersRequest,
  removeProjectMemberRequest,
  resetProjectMemberPermissionsRequest,
  updateProjectMemberRequest,
} from '../../services/projects.service.ts';
import {
  fetchPermissionCatalog,
  fetchRoles,
  fetchUsers,
} from '../../services/users.service.ts';
import type { DataScope } from '../../types/auth.ts';
import type { Project, ProjectMember } from '../../types/project.ts';

interface ProjectAccessModalProps {
  project: Project | null;
  onClose: () => void;
}

export function ProjectAccessModal({ project, onClose }: ProjectAccessModalProps) {
  const queryClient = useQueryClient();

  const [selectedUserId, setSelectedUserId] = useState<number | ''>('');
  const [selectedRoleId, setSelectedRoleId] = useState<number>(0);
  const [dataScope, setDataScope] = useState<DataScope>('own');
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [editingMember, setEditingMember] = useState<ProjectMember | null>(null);
  const [removingMember, setRemovingMember] = useState<ProjectMember | null>(null);

  const projectId = project?.id ?? null;

  const membersQuery = useQuery({
    queryKey: ['project-members', projectId],
    queryFn: () => listProjectMembersRequest(projectId!),
    enabled: Boolean(projectId),
  });

  const usersQuery = useQuery({
    queryKey: ['users', { limit: 100 }],
    queryFn: () => fetchUsers({ page: 1, limit: 100 }),
    enabled: Boolean(projectId),
  });

  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: fetchRoles,
    enabled: Boolean(projectId),
  });

  const catalogQuery = useQuery({
    queryKey: ['permission-catalog'],
    queryFn: fetchPermissionCatalog,
    enabled: Boolean(projectId),
  });

  const roles = useMemo(
    () => (rolesQuery.data ?? []).filter((r) => r.slug !== 'super_admin'),
    [rolesQuery.data],
  );
  const allUsers = useMemo(
    () => (usersQuery.data?.items ?? []).filter((u) => u.roleSlug !== 'super_admin'),
    [usersQuery.data?.items],
  );
  const members = useMemo(() => membersQuery.data ?? [], [membersQuery.data]);
  const catalog = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data]);

  const effectiveRoleId = selectedRoleId || roles[0]?.id || 0;

  const applyRolePreset = (roleId: number) => {
    setSelectedRoleId(roleId);
    const role = roles.find((r) => r.id === roleId);
    if (role) {
      setSelectedPerms([...role.defaultPermissions].sort());
      if (role.slug === 'developer' || role.slug === 'qa_tester' || role.slug === 'manager') {
        setDataScope('all');
      } else {
        setDataScope('own');
      }
    }
  };

  const resetForm = () => {
    setEditingMember(null);
    setSelectedUserId('');
    const defaultRole = roles[0];
    if (defaultRole) {
      setSelectedRoleId(defaultRole.id);
      setSelectedPerms([...defaultRole.defaultPermissions].sort());
      setDataScope('own');
    } else {
      setSelectedRoleId(0);
      setSelectedPerms([]);
    }
  };

  const startEditMember = (member: ProjectMember) => {
    setEditingMember(member);
    setSelectedUserId(member.userId);
    setSelectedRoleId(member.projectRoleId);
    setDataScope(member.projectDataScope);
    setSelectedPerms([...member.effectivePermissions].sort());
  };

  const togglePermission = (
    moduleKey: string,
    action: string,
    code: string,
    moduleCodes: string[],
    hasView: boolean,
  ) => {
    const next = new Set(selectedPerms);
    if (next.has(code)) {
      if (action === 'view') {
        for (const mc of moduleCodes) next.delete(mc);
      } else {
        next.delete(code);
      }
    } else {
      next.add(code);
      if (action !== 'view' && hasView) {
        next.add(`${moduleKey}.view`);
      }
    }
    setSelectedPerms(Array.from(next).sort());
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!projectId) throw new Error('No project selected');
      if (!selectedUserId) throw new Error('Please choose a user');
      if (!effectiveRoleId) throw new Error('Please choose a project role');

      if (editingMember) {
        return updateProjectMemberRequest(projectId, editingMember.userId, {
          projectRoleId: effectiveRoleId,
          projectDataScope: dataScope,
          isActive: true,
          permissions: selectedPerms,
        });
      }

      return assignProjectMemberRequest(projectId, {
        userId: Number(selectedUserId),
        projectRoleId: effectiveRoleId,
        projectDataScope: dataScope,
        isActive: true,
        permissions: selectedPerms,
      });
    },
    onSuccess: async () => {
      toast.success(
        editingMember
          ? 'Project access updated live.'
          : 'User assigned to project.',
      );
      await queryClient.invalidateQueries({ queryKey: ['project-members', projectId] });
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      resetForm();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to save project access'));
    },
  });

  const resetPermMutation = useMutation({
    mutationFn: async (userId: number) =>
      resetProjectMemberPermissionsRequest(projectId!, userId),
    onSuccess: async (updatedMembers) => {
      toast.success('Permissions reset to role default for this project.');
      await queryClient.invalidateQueries({ queryKey: ['project-members', projectId] });
      if (editingMember) {
        const refreshed = updatedMembers.find((m) => m.userId === editingMember.userId);
        if (refreshed) {
          setSelectedPerms([...refreshed.effectivePermissions].sort());
        }
      }
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to reset permissions'));
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (userId: number) =>
      removeProjectMemberRequest(projectId!, userId),
    onSuccess: async () => {
      toast.success('User removed from project.');
      await queryClient.invalidateQueries({ queryKey: ['project-members', projectId] });
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      if (editingMember?.userId === removingMember?.userId) {
        resetForm();
      }
      setRemovingMember(null);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to remove user'));
    },
  });

  const previewSections = useMemo(() => {
    const permSet = new Set(selectedPerms);
    const bySection = new Map<NavItem['section'], NavItem[]>();
    for (const item of NAVIGATION_ITEMS) {
      if (permSet.has(item.permission)) {
        const list = bySection.get(item.section) ?? [];
        list.push(item);
        bySection.set(item.section, list);
      }
    }
    return NAVIGATION_SECTIONS.map((section) => ({
      section,
      items: bySection.get(section) ?? [],
    })).filter((g) => g.items.length > 0);
  }, [selectedPerms]);

  const unassignedUsers = useMemo(() => {
    const memberIds = new Set(members.map((m) => m.userId));
    return allUsers.filter((u) => !memberIds.has(u.id));
  }, [allUsers, members]);

  return (
    <Modal
      isOpen={Boolean(project)}
      onClose={() => {
        resetForm();
        onClose();
      }}
      title={project ? `${project.name} — Members & Access` : 'Project Access'}
      subtitle="Assign users with a project-specific role, data scope, and granular permissions. Changes push immediately via Socket.IO."
      maxWidthClass="max-w-6xl"
    >
      <div className="space-y-6">
        {/* Existing Assigned Members Table */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Assigned Users ({members.length})
            </h3>
            {editingMember && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                + Assign another user
              </button>
            )}
          </div>

          {membersQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading members...</p>
          ) : members.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
              No non-admin users assigned yet. Use the form below to grant access to this project.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
                <thead className="bg-slate-50 text-xs font-semibold text-slate-600 uppercase dark:bg-slate-800/60 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2 text-left">User</th>
                    <th className="px-3 py-2 text-left">Project Role</th>
                    <th className="px-3 py-2 text-left">Scope</th>
                    <th className="px-3 py-2 text-left">Permissions</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                  {members.map((m) => (
                    <tr
                      key={m.userId}
                      className={
                        editingMember?.userId === m.userId
                          ? 'bg-indigo-50/60 dark:bg-indigo-950/30'
                          : ''
                      }
                    >
                      <td className="px-3 py-2">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {m.fullName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {m.email}
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge label={m.roleName} tone="indigo" />
                      </td>
                      <td className="px-3 py-2 capitalize text-slate-700 dark:text-slate-300">
                        {m.projectDataScope}
                      </td>
                      <td className="px-3 py-2">
                        {m.overrideCount > 0 ? (
                          <StatusBadge
                            label={`${m.effectivePermissions.length} (${m.overrideCount} override)`}
                            tone="amber"
                          />
                        ) : (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {m.effectivePermissions.length} (role default)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditMember(m)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
                          >
                            Edit Access
                          </button>
                          <button
                            type="button"
                            onClick={() => setRemovingMember(m)}
                            aria-label={`Remove ${m.fullName}`}
                            className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Assign / Edit Member Permission Matrix + Sticky Live Preview */}
        <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {editingMember ? (
                <>
                  <ShieldCheck className="h-4 w-4 text-indigo-600" />
                  Editing Access: {editingMember.fullName}
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4 text-indigo-600" />
                  Assign User to Project
                </>
              )}
            </h3>
            {editingMember && (
              <button
                type="button"
                onClick={() => resetPermMutation.mutate(editingMember.userId)}
                disabled={resetPermMutation.isPending}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to Role Default
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                User
              </label>
              <Dropdown
                ariaLabel="Select user"
                value={selectedUserId === '' ? '' : String(selectedUserId)}
                disabled={Boolean(editingMember)}
                searchable
                searchPlaceholder="Search users..."
                placeholder="Select user..."
                onChange={(val) =>
                  setSelectedUserId(val ? Number(val) : '')
                }
                options={[
                  { value: '', label: 'Select user...' },
                  ...(editingMember ? allUsers : unassignedUsers).map((u) => ({
                    value: String(u.id),
                    label: `${u.fullName} (${u.email})`,
                  })),
                ]}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Project Role Preset
              </label>
              <Dropdown
                ariaLabel="Project Role Preset"
                value={effectiveRoleId ? String(effectiveRoleId) : ''}
                searchable={roles.length > 5}
                searchPlaceholder="Search roles..."
                onChange={(val) => applyRolePreset(Number(val))}
                options={roles.map((r) => ({
                  value: String(r.id),
                  label: r.name,
                }))}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Project Data Scope
              </label>
              <Dropdown
                ariaLabel="Project Data Scope"
                value={dataScope}
                onChange={(val) => setDataScope(val as DataScope)}
                options={[
                  { value: 'own', label: 'Own records only' },
                  { value: 'team', label: 'Team records' },
                  { value: 'all', label: 'All records in project' },
                ]}
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_240px]">
            {/* Permission Matrix */}
            <div className="space-y-2.5">
              {catalog.map((mod) => {
                const modCodes = mod.actions.map((a) => a.code);
                const hasView = mod.actions.some((a) => a.action === 'view');
                const checkedCount = modCodes.filter((c) =>
                  selectedPerms.includes(c),
                ).length;

                return (
                  <div
                    key={mod.key}
                    className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {mod.label}{' '}
                        <span className="font-normal text-slate-400">
                          ({checkedCount}/{modCodes.length})
                        </span>
                      </span>
                      <div className="flex gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPerms(
                              Array.from(new Set([...selectedPerms, ...modCodes])).sort(),
                            )
                          }
                          className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          All
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPerms(
                              selectedPerms.filter((c) => !modCodes.includes(c)),
                            )
                          }
                          className="font-medium text-slate-500 hover:underline dark:text-slate-400"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {mod.actions.map((act) => {
                        const checked = selectedPerms.includes(act.code);
                        return (
                          <label
                            key={act.code}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                              checked
                                ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                togglePermission(
                                  mod.key,
                                  act.action,
                                  act.code,
                                  modCodes,
                                  hasView,
                                )
                              }
                              className="h-3.5 w-3.5 rounded accent-indigo-600"
                            />
                            <span className="capitalize">
                              {act.action.replaceAll('_', ' ')}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sticky Live Sidebar Preview */}
            <div className="rounded-2xl bg-slate-900 p-3.5 text-slate-100 lg:sticky lg:top-0 lg:self-start">
              <div className="mb-3 flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <Sparkles className="h-4 w-4 text-indigo-400" />
                <div>
                  <p className="text-xs font-bold">Live Sidebar Preview</p>
                  <p className="text-[10px] text-slate-400">
                    Inside {project?.code}
                  </p>
                </div>
              </div>
              {previewSections.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No modules visible for this user in {project?.code}.
                </p>
              ) : (
                <div className="space-y-3">
                  {previewSections.map(({ section, items }) => (
                    <div key={section}>
                      <p className="mb-1 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                        {section}
                      </p>
                      <ul className="space-y-1">
                        {items.map((item) => {
                          const Icon = item.icon;
                          return (
                            <li
                              key={item.key}
                              className="flex items-center gap-2 rounded-lg bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200"
                            >
                              <Icon className="h-3.5 w-3.5 text-indigo-400" />
                              {item.label}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            {editingMember && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel Edit
              </button>
            )}
            <button
              type="button"
              disabled={!selectedUserId || saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saveMutation.isPending
                ? 'Saving...'
                : editingMember
                  ? 'Save Project Access'
                  : 'Assign User'}
            </button>
          </div>
        </section>
      </div>

      <ConfirmDialog
        isOpen={Boolean(removingMember)}
        onClose={() => setRemovingMember(null)}
        onConfirm={() => {
          if (removingMember) removeMutation.mutate(removingMember.userId);
        }}
        title="Remove user from project?"
        description={`${removingMember?.fullName ?? 'This user'} will lose access to ${project?.name ?? 'this project'} immediately.`}
        confirmLabel="Remove Access"
        confirmTone="danger"
        isLoading={removeMutation.isPending}
      />
    </Modal>
  );
}
