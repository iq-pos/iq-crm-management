import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Pencil, Power, ShieldCheck, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.tsx';
import {
  DataTable,
  type DataTableColumn,
} from '../../components/common/DataTable.tsx';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Pagination } from '../../components/common/Pagination.tsx';
import { SearchInput } from '../../components/common/SearchInput.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import { useAuth } from '../../hooks/useAuth.ts';
import { useDebounce } from '../../hooks/useDebounce.ts';
import { useModal } from '../../hooks/useModal.ts';
import { usePagination } from '../../hooks/usePagination.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import {
  fetchRoles,
  fetchUsers,
  toggleUserStatus,
} from '../../services/users.service.ts';
import type { UserListItem } from '../../types/rbac.ts';
import { ResetPasswordModal } from './ResetPasswordModal.tsx';
import { UserFormModal } from './UserFormModal.tsx';

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'true' | 'false'>('all');
  const debouncedSearch = useDebounce(search, 300);
  const pagination = usePagination(1, 10);

  const userModal = useModal<number | null>();
  const resetPwdModal = useModal<UserListItem>();
  const statusConfirm = useModal<UserListItem>();

  const rolesQuery = useQuery({
    queryKey: ['roles'],
    queryFn: fetchRoles,
  });

  const usersQuery = useQuery({
    queryKey: [
      'users',
      {
        search: debouncedSearch,
        roleFilter,
        statusFilter,
        page: pagination.page,
        limit: pagination.limit,
      },
    ],
    queryFn: () =>
      fetchUsers({
        search: debouncedSearch.trim() || undefined,
        roleId: roleFilter ? Number(roleFilter) : undefined,
        isActive: statusFilter === 'all' ? undefined : statusFilter,
        page: pagination.page,
        limit: pagination.limit,
      }),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: (target: UserListItem) =>
      toggleUserStatus(target.id, !target.isActive),
    onSuccess: (updated) => {
      toast.success(
        updated.isActive
          ? `${updated.fullName} reactivated.`
          : `${updated.fullName} deactivated and signed out.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      statusConfirm.close();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to update status'));
    },
  });

  const users = usersQuery.data?.items ?? [];
  const meta = usersQuery.data?.pagination ?? {
    page: pagination.page,
    limit: pagination.limit,
    total: 0,
    totalPages: 1,
  };
  const roles = rolesQuery.data ?? [];

  const columns = useMemo<DataTableColumn<UserListItem>[]>(
    () => [
      {
        key: 'user',
        header: 'User',
        render: (u) => (
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {u.fullName}
              {u.id === currentUser?.id && (
                <span className="ml-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  (You)
                </span>
              )}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
          </div>
        ),
      },
      {
        key: 'role',
        header: 'Default Role',
        render: (u) => (
          <StatusBadge
            label={u.roleName}
            tone={u.roleSlug === 'super_admin' ? 'indigo' : 'slate'}
          />
        ),
      },
      {
        key: 'access',
        header: 'Project Access',
        render: (u) =>
          u.roleSlug === 'super_admin' ? (
            <StatusBadge label="All Projects (Global)" tone="indigo" />
          ) : (
            <Link
              to="/projects"
              className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Manage in Projects →
            </Link>
          ),
      },
      {
        key: 'manager',
        header: 'Manager',
        render: (u) => (
          <span className="text-xs text-slate-600 dark:text-slate-400">
            {u.managerName ?? '—'}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (u) => (
          <StatusBadge
            label={u.isActive ? 'Active' : 'Inactive'}
            tone={u.isActive ? 'emerald' : 'rose'}
          />
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (u) => (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => userModal.open(u.id)}
              title="Edit user profile"
              aria-label={`Edit ${u.fullName}`}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-400"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => resetPwdModal.open(u)}
              title="Reset password"
              aria-label={`Reset password for ${u.fullName}`}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-amber-50 hover:text-amber-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-amber-950/60 dark:hover:text-amber-400"
            >
              <KeyRound className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => statusConfirm.open(u)}
              disabled={u.id === currentUser?.id && u.isActive}
              title={u.isActive ? 'Deactivate user' : 'Reactivate user'}
              aria-label={
                u.isActive ? `Deactivate ${u.fullName}` : `Reactivate ${u.fullName}`
              }
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
            >
              <Power className="h-4 w-4" />
            </button>
          </div>
        ),
      },
    ],
    [currentUser?.id, resetPwdModal, statusConfirm, userModal],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <ShieldCheck className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Users &amp; Access Control
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Create user accounts here with 0 default permissions. Grant project access, roles, data scopes, and module permissions in{' '}
            <Link to="/projects" className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
              Projects → Access
            </Link>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={() => userModal.open(null)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
        >
          <UserPlus className="h-4 w-4" />
          Create User
        </button>
      </div>

      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
        Single place for permissions: New non-admin users start with <strong>0 permissions</strong> and <strong>0 projects</strong>. Open{' '}
        <Link to="/projects" className="font-semibold underline hover:text-indigo-700 dark:hover:text-indigo-100">
          Projects &amp; Products → Access
        </Link>{' '}
        to assign projects, roles, scopes, and checkboxes — changes push live via Socket.IO.
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <SearchInput
          value={search}
          onChange={(val) => {
            setSearch(val);
            pagination.reset();
          }}
          placeholder="Search by name, email, or phone..."
          label="Search users"
          className="min-w-[220px] flex-1"
        />

        <Dropdown
          ariaLabel="Filter by role"
          fullWidth={false}
          className="min-w-[165px]"
          searchable={roles.length > 5}
          searchPlaceholder="Search roles..."
          value={roleFilter}
          onChange={(val) => {
            setRoleFilter(val);
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All roles' },
            ...roles.map((r) => ({ value: String(r.id), label: r.name })),
          ]}
        />

        <Dropdown
          ariaLabel="Filter by status"
          fullWidth={false}
          className="min-w-[145px]"
          value={statusFilter}
          onChange={(val) => {
            setStatusFilter(val as 'all' | 'true' | 'false');
            pagination.reset();
          }}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'true', label: 'Active' },
            { value: 'false', label: 'Inactive' },
          ]}
        />
      </div>

      {/* Reusable DataTable + Pagination */}
      <DataTable
        columns={columns}
        data={users}
        rowKey={(u) => u.id}
        isLoading={usersQuery.isLoading}
        errorMessage={
          usersQuery.isError
            ? getApiErrorMessage(usersQuery.error, 'Failed to load users')
            : null
        }
        emptyTitle="No users found"
        emptyDescription="Try clearing your filters or create a new CRM user."
        emptyAction={
          <button
            type="button"
            onClick={() => userModal.open(null)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Create User
          </button>
        }
        footer={
          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            limit={meta.limit}
            onPageChange={pagination.setPage}
            onLimitChange={pagination.setLimit}
          />
        }
      />

      <UserFormModal
        isOpen={userModal.isOpen}
        editingUserId={userModal.data ?? null}
        roles={roles}
        allUsers={users}
        onClose={userModal.close}
      />

      <ResetPasswordModal
        user={resetPwdModal.isOpen ? (resetPwdModal.data ?? null) : null}
        onClose={resetPwdModal.close}
      />

      <ConfirmDialog
        isOpen={statusConfirm.isOpen}
        onClose={statusConfirm.close}
        onConfirm={() => {
          if (statusConfirm.data) {
            toggleStatusMutation.mutate(statusConfirm.data);
          }
        }}
        title={
          statusConfirm.data?.isActive ? 'Deactivate user?' : 'Reactivate user?'
        }
        description={
          statusConfirm.data?.isActive
            ? `${statusConfirm.data.fullName} will be immediately signed out and blocked from logging in until reactivated.`
            : `${statusConfirm.data?.fullName ?? 'This user'} will regain access with their assigned permissions.`
        }
        confirmLabel={statusConfirm.data?.isActive ? 'Deactivate' : 'Reactivate'}
        confirmTone={statusConfirm.data?.isActive ? 'danger' : 'primary'}
        isLoading={toggleStatusMutation.isPending}
      />
    </div>
  );
}
