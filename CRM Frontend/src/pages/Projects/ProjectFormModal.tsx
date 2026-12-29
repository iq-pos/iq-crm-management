import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm, useWatch } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { fetchMeRequest } from '../../services/auth.service.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import {
  createProjectRequest,
  updateProjectRequest,
} from '../../services/projects.service.ts';
import { setSession } from '../../store/authSlice.ts';
import { useAppDispatch } from '../../store/hooks.ts';
import {
  PROJECT_CATEGORY_OPTIONS,
  PROJECT_COLOR_PRESETS,
  PROJECT_STATUS_OPTIONS,
  type Project,
} from '../../types/project.ts';

const projectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Code must be 2-12 uppercase letters/numbers')
    .max(12, 'Max 12 characters')
    .regex(/^[A-Za-z0-9_-]+$/, 'Only letters, numbers, - and _ allowed'),
  name: z.string().trim().min(2, 'Project name is required').max(150),
  description: z.string().trim().max(2000).optional(),
  category: z.enum(['pos', 'erp', 'ecommerce', 'mobile_app', 'saas', 'custom', 'other']),
  status: z.enum(['active', 'maintenance', 'archived']),
  version: z.string().trim().max(40).optional(),
  basePrice: z.number().min(0, 'Price must be 0 or higher'),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Pick a valid hex color'),
});

type ProjectFormValues = z.infer<typeof projectSchema>;

interface ProjectFormModalProps {
  isOpen: boolean;
  editingProject: Project | null;
  onClose: () => void;
}

export function ProjectFormModal({
  isOpen,
  editingProject,
  onClose,
}: ProjectFormModalProps) {
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors },
  } = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      code: '',
      name: '',
      description: '',
      category: 'pos',
      status: 'active',
      version: 'v1.0',
      basePrice: 0,
      color: '#4f46e5',
    },
  });

  const selectedColor = useWatch({ control, name: 'color' });

  useEffect(() => {
    if (!isOpen) return;
    if (editingProject) {
      reset({
        code: editingProject.code,
        name: editingProject.name,
        description: editingProject.description ?? '',
        category: editingProject.category,
        status: editingProject.status,
        version: editingProject.version ?? '',
        basePrice: editingProject.basePrice,
        color: editingProject.color,
      });
    } else {
      reset({
        code: '',
        name: '',
        description: '',
        category: 'saas',
        status: 'active',
        version: 'v1.0',
        basePrice: 0,
        color: '#4f46e5',
      });
    }
  }, [isOpen, editingProject, reset]);

  const mutation = useMutation({
    mutationFn: async (values: ProjectFormValues) => {
      const payload = {
        ...values,
        code: values.code.toUpperCase(),
        description: values.description?.trim() || null,
        version: values.version?.trim() || null,
      };
      if (editingProject) {
        return updateProjectRequest(editingProject.id, payload);
      }
      return createProjectRequest(payload);
    },
    onSuccess: async () => {
      toast.success(
        editingProject ? 'Project updated.' : 'Project created successfully.',
      );
      await queryClient.invalidateQueries({ queryKey: ['projects'] });
      const session = await fetchMeRequest();
      dispatch(setSession(session));
      onClose();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to save project'));
    },
  });

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingProject ? `Edit ${editingProject.name}` : 'Create New Project'}
      subtitle="Add a software product or client project to manage sales, bugs, and user access separately."
      maxWidthClass="max-w-2xl"
    >
      <form
        onSubmit={handleSubmit((vals) => mutation.mutate(vals))}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Project Code *
            </label>
            <input
              {...register('code')}
              placeholder="IQPOS"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm uppercase outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {errors.code && (
              <p className="mt-1 text-xs text-rose-600">{errors.code.message}</p>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Project Name *
            </label>
            <input
              {...register('name')}
              placeholder="IQ POS Restaurant"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {errors.name && (
              <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>
            )}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Description
          </label>
          <textarea
            {...register('description')}
            rows={2}
            placeholder="Brief overview of the product, target industry, and key modules..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Category
            </label>
            <Controller
              control={control}
              name="category"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Category"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  searchable={PROJECT_CATEGORY_OPTIONS.length > 5}
                  options={PROJECT_CATEGORY_OPTIONS}
                />
              )}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Status
            </label>
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Status"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={PROJECT_STATUS_OPTIONS}
                />
              )}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Version
            </label>
            <input
              {...register('version')}
              placeholder="v2.1"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Base Price (₹)
            </label>
            <input
              type="number"
              step="100"
              {...register('basePrice', { valueAsNumber: true })}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Badge Color
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {PROJECT_COLOR_PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setValue('color', hex, { shouldValidate: true })}
                aria-label={`Select color ${hex}`}
                className={`h-7 w-7 rounded-full border-2 transition ${
                  selectedColor === hex
                    ? 'scale-110 border-slate-900 ring-2 ring-indigo-300 dark:border-white'
                    : 'border-transparent'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending
              ? 'Saving...'
              : editingProject
                ? 'Save Changes'
                : 'Create Project'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
