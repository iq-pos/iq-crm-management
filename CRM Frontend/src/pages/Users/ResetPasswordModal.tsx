import { useId } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Modal } from '../../components/common/Modal.tsx';
import { getApiErrorMessage } from '../../services/api.ts';
import { resetUserPassword } from '../../services/users.service.ts';
import type { UserListItem } from '../../types/rbac.ts';

const schema = z
  .object({
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(1, 'Please confirm the password'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type FormValues = z.infer<typeof schema>;

interface ResetPasswordModalProps {
  user: UserListItem | null;
  onClose: () => void;
}

export function ResetPasswordModal({ user, onClose }: ResetPasswordModalProps) {
  const newPwdId = useId();
  const confirmPwdId = useId();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const mutation = useMutation({
    mutationFn: (password: string) => resetUserPassword(user!.id, password),
    onSuccess: () => {
      toast.success(`Password reset for ${user?.fullName}. Active sessions revoked.`);
      reset();
      onClose();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to reset password'));
    },
  });

  return (
    <Modal
      isOpen={Boolean(user)}
      onClose={() => {
        reset();
        onClose();
      }}
      title="Reset user password"
      subtitle={user ? `${user.fullName} (${user.email})` : undefined}
      maxWidthClass="max-w-md"
    >
      <form
        onSubmit={handleSubmit((v) => mutation.mutate(v.newPassword))}
        className="space-y-4"
        noValidate
      >
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300">
          Resetting the password immediately logs this user out of all active sessions.
        </p>

        <div>
          <label
            htmlFor={newPwdId}
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            New password
          </label>
          <input
            id={newPwdId}
            type="password"
            {...register('newPassword')}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            placeholder="Minimum 8 characters"
          />
          {errors.newPassword && (
            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
              {errors.newPassword.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={confirmPwdId}
            className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Confirm new password
          </label>
          <input
            id={confirmPwdId}
            type="password"
            {...register('confirmPassword')}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            placeholder="Re-enter password"
          />
          {errors.confirmPassword && (
            <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              reset();
              onClose();
            }}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Resetting...' : 'Reset password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
