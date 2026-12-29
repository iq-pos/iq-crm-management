import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, Info } from 'lucide-react';
import toast from 'react-hot-toast';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { getApiErrorMessage } from '../../services/api.ts';
import {
  createUser,
  fetchUserDetail,
  updateUser,
} from '../../services/users.service.ts';
import type { RoleTemplate, UserDetail, UserListItem } from '../../types/rbac.ts';

interface UserFormState {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  roleId: number;
  managerId: number | '';
  isActive: boolean;
}

function buildInitialState(
  roles: RoleTemplate[],
  detail?: UserDetail,
): UserFormState {
  if (detail) {
    return {
      fullName: detail.fullName,
      email: detail.email,
      phone: detail.phone ?? '',
      password: '',
      roleId: detail.roleId,
      managerId: detail.managerId ?? '',
      isActive: detail.isActive,
    };
  }
  const defaultRole = roles.find((r) => r.slug === 'sales_exec') ?? roles[0];
  return {
    fullName: '',
    email: '',
    phone: '',
    password: '',
    roleId: defaultRole?.id ?? 0,
    managerId: '',
    isActive: true,
  };
}

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:disabled:bg-slate-800';
const LABEL_CLASS =
  'mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300';

interface UserFormFieldsProps {
  editingUserId: number | null;
  detail?: UserDetail;
  roles: RoleTemplate[];
  allUsers: UserListItem[];
  onClose: () => void;
}

function UserFormFields({
  editingUserId,
  detail,
  roles,
  allUsers,
  onClose,
}: UserFormFieldsProps) {
  const isEditing = editingUserId !== null;
  const queryClient = useQueryClient();

  const fullNameId = useId();
  const emailId = useId();
  const phoneId = useId();
  const passwordId = useId();
  const roleIdField = useId();
  const managerIdField = useId();
  const activeId = useId();

  const [form, setForm] = useState<UserFormState>(() =>
    buildInitialState(roles, detail),
  );
  const [formError, setFormError] = useState<string | null>(null);

  const selectedRole = roles.find((r) => r.id === form.roleId);
  const isSuperAdminRole = selectedRole?.slug === 'super_admin';

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (isEditing) {
        return updateUser(editingUserId!, {
          fullName: form.fullName.trim(),
          phone: form.phone.trim() || null,
          roleId: form.roleId,
          managerId: form.managerId === '' ? null : Number(form.managerId),
          dataScope: isSuperAdminRole ? 'all' : undefined,
        });
      }

      // Omit `permissions` so backend creates non-Super-Admin accounts with 0 permissions.
      // All project access & module/action permissions are granted in Projects → Access.
      return createUser({
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim() || null,
        password: form.password,
        roleId: form.roleId,
        managerId: form.managerId === '' ? null : Number(form.managerId),
        dataScope: isSuperAdminRole ? 'all' : 'own',
        isActive: form.isActive,
      });
    },
    onSuccess: (saved) => {
      toast.success(
        isEditing
          ? `Updated profile for ${saved.fullName}.`
          : saved.isSuperAdmin
            ? `Created Super Admin ${saved.fullName}.`
            : `Created ${saved.fullName} with 0 permissions. Grant access under Projects → Access.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void queryClient.invalidateQueries({ queryKey: ['user-detail', saved.id] });
      onClose();
    },
    onError: (err) => {
      setFormError(getApiErrorMessage(err, 'Failed to save user'));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (form.fullName.trim().length < 2) {
      setFormError('Full name must be at least 2 characters.');
      return;
    }
    if (!isEditing && !form.email.includes('@')) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (!isEditing && form.password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }
    if (!form.roleId) {
      setFormError('Please select a default role.');
      return;
    }

    saveMutation.mutate();
  };

  const managerOptions = allUsers.filter((u) => u.id !== editingUserId && u.isActive);

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {formError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {formError}
        </div>
      )}

      {!isSuperAdminRole ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 text-xs text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
          <FolderKanban className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <p>
            New non-admin users start with <strong>0 permissions</strong> and{' '}
            <strong>0 assigned projects</strong>. If they sign in before assignment, they see{' '}
            <code>/no-access</code>. Assign them projects, roles, data scopes, and module
            permissions under <strong>Projects → Access</strong> (pushes live via Socket.IO).
          </p>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p>
            <strong>Super Admin</strong> accounts receive full global access across all
            projects, <code>/users</code>, and <code>/projects</code>.
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={fullNameId} className={LABEL_CLASS}>
            Full Name *
          </label>
          <input
            id={fullNameId}
            type="text"
            required
            placeholder="e.g. Arun Kumar"
            value={form.fullName}
            onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor={emailId} className={LABEL_CLASS}>
            Email Address *
          </label>
          <input
            id={emailId}
            type="email"
            required
            disabled={isEditing}
            placeholder="arun@iqposcrm.local"
            value={form.email}
            onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor={phoneId} className={LABEL_CLASS}>
            Phone
          </label>
          <input
            id={phoneId}
            type="tel"
            placeholder="+91 98XXX XXXXX"
            value={form.phone}
            onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
            className={INPUT_CLASS}
          />
        </div>

        {!isEditing && (
          <div>
            <label htmlFor={passwordId} className={LABEL_CLASS}>
              Initial Password *
            </label>
            <input
              id={passwordId}
              type="password"
              required
              placeholder="Min 8 characters"
              value={form.password}
              onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
              className={INPUT_CLASS}
            />
          </div>
        )}

        <div>
          <label htmlFor={roleIdField} className={LABEL_CLASS}>
            Role (Default Label) *
          </label>
          <Dropdown
            id={roleIdField}
            value={form.roleId ? String(form.roleId) : ''}
            onChange={(val) =>
              setForm((p) => ({ ...p, roleId: Number(val) }))
            }
            placeholder="Select role"
            searchable={roles.length > 5}
            options={roles.map((r) => ({ value: String(r.id), label: r.name }))}
          />
        </div>

        <div>
          <label htmlFor={managerIdField} className={LABEL_CLASS}>
            Reports To (Manager)
          </label>
          <Dropdown
            id={managerIdField}
            value={form.managerId === '' ? '' : String(form.managerId)}
            onChange={(val) =>
              setForm((p) => ({
                ...p,
                managerId: val === '' ? '' : Number(val),
              }))
            }
            searchable={managerOptions.length > 5}
            searchPlaceholder="Search managers..."
            options={[
              { value: '', label: 'None' },
              ...managerOptions.map((u) => ({
                value: String(u.id),
                label: `${u.fullName} (${u.roleName})`,
              })),
            ]}
          />
        </div>
      </div>

      {!isEditing && (
        <label
          htmlFor={activeId}
          className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300"
        >
          <input
            id={activeId}
            type="checkbox"
            checked={form.isActive}
            onChange={(e) =>
              setForm((p) => ({ ...p, isActive: e.target.checked }))
            }
            className="h-4 w-4 rounded accent-indigo-600"
          />
          Account active (can sign in immediately)
        </label>
      )}

      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
        >
          {saveMutation.isPending
            ? 'Saving...'
            : isEditing
              ? 'Save Changes'
              : 'Create User'}
        </button>
      </div>
    </form>
  );
}

interface UserFormModalProps {
  isOpen: boolean;
  editingUserId: number | null;
  roles: RoleTemplate[];
  allUsers: UserListItem[];
  onClose: () => void;
}

export function UserFormModal({
  isOpen,
  editingUserId,
  roles,
  allUsers,
  onClose,
}: UserFormModalProps) {
  const isEditing = editingUserId !== null;
  const detailQuery = useQuery({
    queryKey: ['user-detail', editingUserId],
    queryFn: () => fetchUserDetail(editingUserId!),
    enabled: isOpen && isEditing,
  });

  const formKey = isEditing
    ? `edit-${editingUserId}-${detailQuery.dataUpdatedAt}`
    : `create-${isOpen}-${roles.length}`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Edit User Profile' : 'Create User Account'}
      subtitle={
        isEditing
          ? 'Update profile details, default role label, or reporting manager.'
          : 'Create the user account first, then grant project & module permissions inside Projects → Access.'
      }
      maxWidthClass="max-w-xl"
    >
      {isEditing && detailQuery.isLoading ? (
        <div className="space-y-3 py-4">
          <div className="h-10 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
          <div className="h-10 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
          <div className="h-10 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
        </div>
      ) : (
        <UserFormFields
          key={formKey}
          editingUserId={editingUserId}
          detail={isEditing ? detailQuery.data : undefined}
          roles={roles}
          allUsers={allUsers}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}
