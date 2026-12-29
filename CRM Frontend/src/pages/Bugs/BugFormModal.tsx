import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm, useWatch } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import { createBugRequest, updateBugRequest } from '../../services/bugs.service.ts';
import { fetchCustomers, fetchLeads } from '../../services/crm.service.ts';
import { listProjectOptionsRequest } from '../../services/projects.service.ts';
import {
  BUG_ENVIRONMENT_OPTIONS,
  BUG_PRIORITY_OPTIONS,
  BUG_SEVERITY_OPTIONS,
  type BugItem,
} from '../../types/bug.ts';

const bugSchema = z.object({
  projectId: z.number().int().positive('Please select a project'),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
  description: z.string().trim().max(5000).optional(),
  stepsToReproduce: z.string().trim().max(5000).optional(),
  expectedBehavior: z.string().trim().max(2000).optional(),
  actualBehavior: z.string().trim().max(2000).optional(),
  environment: z.enum(['production', 'staging', 'dev', 'client_site']),
  moduleArea: z.string().trim().max(120).optional(),
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  priority: z.enum(['p1', 'p2', 'p3', 'p4']),
  assignedTo: z.number().int().positive().nullable().optional(),
  customerId: z.number().int().positive().nullable().optional(),
  leadId: z.number().int().positive().nullable().optional(),
});

type BugFormValues = z.infer<typeof bugSchema>;

interface BugFormModalProps {
  isOpen: boolean;
  editingBug: BugItem | null;
  onClose: () => void;
}

export function BugFormModal({ isOpen, editingBug, onClose }: BugFormModalProps) {
  const queryClient = useQueryClient();
  const { assignedProjects, activeProjectId, isSuperAdmin } = usePermissions();

  const defaultProjectId =
    editingBug?.projectId ??
    (typeof activeProjectId === 'number'
      ? activeProjectId
      : assignedProjects[0]?.id ?? 0);

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<BugFormValues>({
    resolver: zodResolver(bugSchema),
    defaultValues: {
      projectId: defaultProjectId,
      title: '',
      description: '',
      stepsToReproduce: '',
      expectedBehavior: '',
      actualBehavior: '',
      environment: 'production',
      moduleArea: '',
      severity: 'medium',
      priority: 'p2',
      assignedTo: null,
      customerId: null,
      leadId: null,
    },
  });

  const selectedProjectId = useWatch({ control, name: 'projectId' });

  useEffect(() => {
    if (!isOpen) return;
    if (editingBug) {
      reset({
        projectId: editingBug.projectId,
        title: editingBug.title,
        description: editingBug.description ?? '',
        stepsToReproduce: editingBug.stepsToReproduce ?? '',
        expectedBehavior: editingBug.expectedBehavior ?? '',
        actualBehavior: editingBug.actualBehavior ?? '',
        environment: editingBug.environment,
        moduleArea: editingBug.moduleArea ?? '',
        severity: editingBug.severity,
        priority: editingBug.priority,
        assignedTo: editingBug.assignedTo,
        customerId: editingBug.customerId,
        leadId: editingBug.leadId,
      });
    } else {
      reset({
        projectId: defaultProjectId,
        title: '',
        description: '',
        stepsToReproduce: '',
        expectedBehavior: '',
        actualBehavior: '',
        environment: 'production',
        moduleArea: '',
        severity: 'medium',
        priority: 'p2',
        assignedTo: null,
        customerId: null,
        leadId: null,
      });
    }
  }, [isOpen, editingBug, defaultProjectId, reset]);

  const membersQuery = useQuery({
    queryKey: ['project-options', selectedProjectId],
    queryFn: () => listProjectOptionsRequest(selectedProjectId),
    enabled: isOpen && selectedProjectId > 0,
  });

  const customersQuery = useQuery({
    queryKey: ['customers', { page: 1, limit: 50 }],
    queryFn: () => fetchCustomers({ sortBy: 'createdAt', sortOrder: 'desc', page: 1, limit: 50 }),
    enabled: isOpen,
  });

  const leadsQuery = useQuery({
    queryKey: ['leads', { page: 1, limit: 50 }],
    queryFn: () => fetchLeads({ sortBy: 'createdAt', sortOrder: 'desc', page: 1, limit: 50 }),
    enabled: isOpen,
  });

  const mutation = useMutation({
    mutationFn: async (vals: BugFormValues) => {
      const payload = {
        ...vals,
        description: vals.description?.trim() || null,
        stepsToReproduce: vals.stepsToReproduce?.trim() || null,
        expectedBehavior: vals.expectedBehavior?.trim() || null,
        actualBehavior: vals.actualBehavior?.trim() || null,
        moduleArea: vals.moduleArea?.trim() || null,
        assignedTo: vals.assignedTo && Number.isFinite(vals.assignedTo) ? vals.assignedTo : null,
        customerId: vals.customerId && Number.isFinite(vals.customerId) ? vals.customerId : null,
        leadId: vals.leadId && Number.isFinite(vals.leadId) ? vals.leadId : null,
      };
      if (editingBug) {
        return updateBugRequest(editingBug.id, payload);
      }
      return createBugRequest(payload);
    },
    onSuccess: async () => {
      toast.success(editingBug ? 'Bug updated.' : 'Bug report created.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bugs'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] }),
      ]);
      onClose();
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to save bug'));
    },
  });

  const showProjectPicker = !editingBug && (isSuperAdmin || activeProjectId === 'all' || !activeProjectId);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={editingBug ? `Edit ${editingBug.bugCode}` : 'Report New Bug / Issue'}
      subtitle="Provide clear reproduction steps, environment, and severity so developers can resolve quickly."
      maxWidthClass="max-w-3xl"
    >
      <form
        onSubmit={handleSubmit((vals) => mutation.mutate(vals))}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          {showProjectPicker && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Project *
              </label>
              <Controller
                control={control}
                name="projectId"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Project"
                    required
                    value={field.value > 0 ? String(field.value) : '0'}
                    onChange={(val) => field.onChange(Number(val))}
                    onBlur={field.onBlur}
                    searchable={assignedProjects.length > 5}
                    searchPlaceholder="Search projects..."
                    error={errors.projectId?.message}
                    options={[
                      { value: '0', label: 'Select project...' },
                      ...assignedProjects.map((p) => ({
                        value: String(p.id),
                        label: `${p.code} — ${p.name}`,
                        colorDot: p.color,
                      })),
                    ]}
                  />
                )}
              />
            </div>
          )}

          <div className={showProjectPicker ? 'sm:col-span-2' : 'sm:col-span-3'}>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Bug Title *
            </label>
            <input
              {...register('title')}
              placeholder="Thermal printer cuts receipt footer on Bluetooth reconnect"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {errors.title && (
              <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Severity
            </label>
            <Controller
              control={control}
              name="severity"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Severity"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={BUG_SEVERITY_OPTIONS}
                />
              )}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Priority
            </label>
            <Controller
              control={control}
              name="priority"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Priority"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={BUG_PRIORITY_OPTIONS}
                />
              )}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Environment
            </label>
            <Controller
              control={control}
              name="environment"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Environment"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  options={BUG_ENVIRONMENT_OPTIONS}
                />
              )}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Module / Screen
            </label>
            <input
              {...register('moduleArea')}
              placeholder="Billing / KOT"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Description
          </label>
          <textarea
            {...register('description')}
            rows={2}
            placeholder="Summarize the issue and business impact..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
            Steps to Reproduce
          </label>
          <textarea
            {...register('stepsToReproduce')}
            rows={3}
            placeholder={'1. Open Billing screen\n2. Disconnect Bluetooth printer\n3. Reconnect and print receipt'}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Expected Behavior
            </label>
            <textarea
              {...register('expectedBehavior')}
              rows={2}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Actual Behavior
            </label>
            <textarea
              {...register('actualBehavior')}
              rows={2}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Assign To
            </label>
            <Controller
              control={control}
              name="assignedTo"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Assign To"
                  value={field.value ? String(field.value) : ''}
                  onChange={(val) => field.onChange(val === '' ? null : Number(val))}
                  onBlur={field.onBlur}
                  searchable={(membersQuery.data?.length ?? 0) > 5}
                  searchPlaceholder="Search members..."
                  options={[
                    { value: '', label: 'Unassigned' },
                    ...(membersQuery.data ?? []).map((m) => ({
                      value: String(m.id),
                      label: `${m.fullName} (${m.roleName})`,
                    })),
                  ]}
                />
              )}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Linked Customer (optional)
            </label>
            <Controller
              control={control}
              name="customerId"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Linked Customer"
                  value={field.value ? String(field.value) : ''}
                  onChange={(val) => field.onChange(val === '' ? null : Number(val))}
                  onBlur={field.onBlur}
                  searchable
                  searchPlaceholder="Search customers..."
                  options={[
                    { value: '', label: 'None' },
                    ...(customersQuery.data?.items ?? []).map((c) => ({
                      value: String(c.id),
                      label: c.businessName,
                    })),
                  ]}
                />
              )}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Linked Lead (optional)
            </label>
            <Controller
              control={control}
              name="leadId"
              render={({ field }) => (
                <Dropdown
                  ariaLabel="Linked Lead"
                  value={field.value ? String(field.value) : ''}
                  onChange={(val) => field.onChange(val === '' ? null : Number(val))}
                  onBlur={field.onBlur}
                  searchable
                  searchPlaceholder="Search leads..."
                  options={[
                    { value: '', label: 'None' },
                    ...(leadsQuery.data?.items ?? []).map((l) => ({
                      value: String(l.id),
                      label: l.businessName,
                    })),
                  ]}
                />
              )}
            />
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
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {mutation.isPending
              ? 'Saving...'
              : editingBug
                ? 'Save Changes'
                : 'Submit Bug Report'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
