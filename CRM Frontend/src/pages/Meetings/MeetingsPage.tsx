import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Video,
  XCircle,
} from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Can } from '../../components/common/Can.tsx';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.tsx';
import {
  DataTable,
  type DataTableColumn,
} from '../../components/common/DataTable.tsx';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { Pagination } from '../../components/common/Pagination.tsx';
import { SearchInput } from '../../components/common/SearchInput.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import { useDebounce } from '../../hooks/useDebounce.ts';
import { useModal } from '../../hooks/useModal.ts';
import { usePagination } from '../../hooks/usePagination.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import { fetchCustomers, fetchLeads } from '../../services/crm.service.ts';
import {
  createMeeting,
  deleteMeeting,
  fetchMeetings,
  updateMeeting,
  updateMeetingStatus,
} from '../../services/operations.service.ts';
import type { Meeting, MeetingMode, MeetingStatus } from '../../types/operations.ts';

const schema = z.object({
  projectId: z.string(),
  title: z.string().trim().min(2, 'Title is required').max(180),
  leadId: z.string(),
  customerId: z.string(),
  scheduledAt: z.string().min(1, 'Date & time is required'),
  durationMins: z.number().int().min(5).max(480),
  mode: z.enum(['online', 'in_person']),
  locationOrLink: z.string().trim().max(255),
  notes: z.string().trim().max(3000),
});

type FormValues = z.infer<typeof schema>;

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

function toLocalInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function MeetingsPage() {
  const queryClient = useQueryClient();
  const { assignedProjects, activeProjectId, isSuperAdmin } = usePermissions();
  const defaultProjectId =
    typeof activeProjectId === 'number'
      ? String(activeProjectId)
      : assignedProjects[0]
        ? String(assignedProjects[0].id)
        : '';
  const [statusFilter, setStatusFilter] = useState<MeetingStatus | ''>('');
  const [modeFilter, setModeFilter] = useState<MeetingMode | ''>('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const pagination = usePagination(1, 10);

  const formModal = useModal<Meeting | null>();
  const deleteConfirm = useModal<Meeting>();

  const meetingsQuery = useQuery({
    queryKey: [
      'meetings',
      activeProjectId,
      { statusFilter, modeFilter, search: debouncedSearch, page: pagination.page, limit: pagination.limit },
    ],
    queryFn: () =>
      fetchMeetings({
        status: statusFilter,
        mode: modeFilter,
        search: debouncedSearch.trim() || undefined,
        page: pagination.page,
        limit: pagination.limit,
      }),
  });

  const leadsQuery = useQuery({
    queryKey: ['leads-options'],
    queryFn: () => fetchLeads({ page: 1, limit: 100 }),
    enabled: formModal.isOpen,
  });

  const customersQuery = useQuery({
    queryKey: ['customers-options'],
    queryFn: () => fetchCustomers({ page: 1, limit: 100 }),
    enabled: formModal.isOpen,
  });

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      projectId: defaultProjectId,
      title: '',
      leadId: '',
      customerId: '',
      scheduledAt: toLocalInput(),
      durationMins: 30,
      mode: 'online',
      locationOrLink: '',
      notes: '',
    },
  });

  const editing = formModal.data ?? null;

  useEffect(() => {
    if (!formModal.isOpen) return;
    if (editing) {
      reset({
        projectId: editing.projectId ? String(editing.projectId) : '',
        title: editing.title,
        leadId: editing.leadId ? String(editing.leadId) : '',
        customerId: editing.customerId ? String(editing.customerId) : '',
        scheduledAt: toLocalInput(editing.scheduledAt),
        durationMins: editing.durationMins,
        mode: editing.mode,
        locationOrLink: editing.locationOrLink ?? '',
        notes: editing.notes ?? '',
      });
    } else {
      reset({
        projectId: defaultProjectId,
        title: '',
        leadId: '',
        customerId: '',
        scheduledAt: toLocalInput(),
        durationMins: 30,
        mode: 'online',
        locationOrLink: '',
        notes: '',
      });
    }
  }, [formModal.isOpen, editing, defaultProjectId, reset]);

  const saveMutation = useMutation({
    mutationFn: (v: FormValues) => {
      const payload = {
        title: v.title,
        leadId: v.leadId ? Number(v.leadId) : null,
        customerId: v.customerId ? Number(v.customerId) : null,
        scheduledAt: new Date(v.scheduledAt).toISOString(),
        durationMins: v.durationMins,
        mode: v.mode,
        locationOrLink: v.locationOrLink || null,
        notes: v.notes || null,
      };
      return editing
        ? updateMeeting(editing.id, payload)
        : createMeeting({
            ...payload,
            projectId: v.projectId ? Number(v.projectId) : undefined,
          });
    },
    onSuccess: () => {
      toast.success(editing ? 'Meeting updated.' : 'Meeting scheduled.');
      void queryClient.invalidateQueries({ queryKey: ['meetings'] });
      formModal.close();
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to save meeting')),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: MeetingStatus }) =>
      updateMeetingStatus(id, status),
    onSuccess: () => {
      toast.success('Meeting status updated.');
      void queryClient.invalidateQueries({ queryKey: ['meetings'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to update status')),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteMeeting(id),
    onSuccess: () => {
      toast.success('Meeting deleted.');
      void queryClient.invalidateQueries({ queryKey: ['meetings'] });
      deleteConfirm.close();
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to delete meeting')),
  });

  const items = meetingsQuery.data?.items ?? [];
  const meta = meetingsQuery.data?.pagination ?? {
    page: pagination.page,
    limit: pagination.limit,
    total: 0,
    totalPages: 1,
  };

  const columns = useMemo<DataTableColumn<Meeting>[]>(
    () => [
      {
        key: 'title',
        header: 'Meeting / Account',
        render: (m) => (
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {m.title}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {m.leadName ?? m.customerName ?? 'Unlinked'} · {m.durationMins} mins
            </p>
          </div>
        ),
      },
      {
        key: 'mode',
        header: 'Mode / Location',
        render: (m) => (
          <div className="space-y-1 text-xs">
            <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
              {m.mode === 'online' ? (
                <Video className="h-3.5 w-3.5 text-indigo-500" />
              ) : (
                <MapPin className="h-3.5 w-3.5 text-emerald-500" />
              )}
              {m.mode === 'online' ? 'Online' : 'In Person'}
            </span>
            {m.locationOrLink && (
              <p className="truncate max-w-[200px] text-slate-500 dark:text-slate-400">
                {m.mode === 'online' && /^https?:\/\//.test(m.locationOrLink) ? (
                  <a
                    href={m.locationOrLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Join link <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  m.locationOrLink
                )}
              </p>
            )}
          </div>
        ),
      },
      {
        key: 'scheduledAt',
        header: 'Scheduled At',
        render: (m) => (
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {format(new Date(m.scheduledAt), 'dd MMM yyyy, hh:mm a')}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (m) => (
          <StatusBadge
            label={m.status}
            tone={
              m.status === 'completed'
                ? 'emerald'
                : m.status === 'cancelled'
                  ? 'rose'
                  : 'indigo'
            }
          />
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (m) => (
          <div className="flex items-center justify-end gap-1.5">
            <Can permission="meetings.edit">
              {m.status === 'scheduled' && (
                <>
                  <button
                    type="button"
                    onClick={() => statusMutation.mutate({ id: m.id, status: 'completed' })}
                    title="Mark completed"
                    className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => statusMutation.mutate({ id: m.id, status: 'cancelled' })}
                    title="Cancel meeting"
                    className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                  >
                    <XCircle className="h-4 w-4" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => formModal.open(m)}
                title="Edit meeting"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </Can>
            <Can permission="meetings.delete">
              <button
                type="button"
                onClick={() => deleteConfirm.open(m)}
                title="Delete meeting"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </Can>
          </div>
        ),
      },
    ],
    [deleteConfirm, formModal, statusMutation],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <CalendarDays className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Meetings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Coordinate online POS demos and on-site walkthroughs linked to leads and customers.
          </p>
        </div>

        <Can permission="meetings.create">
          <button
            type="button"
            onClick={() => formModal.open(null)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Schedule Meeting
          </button>
        </Can>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            pagination.reset();
          }}
          placeholder="Search meeting title, link, or account..."
          label="Search meetings"
          className="min-w-[220px] flex-1"
        />
        <Dropdown
          ariaLabel="Filter by mode"
          fullWidth={false}
          className="min-w-[140px]"
          value={modeFilter}
          onChange={(val) => {
            setModeFilter(val as MeetingMode | '');
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All modes' },
            { value: 'online', label: 'Online' },
            { value: 'in_person', label: 'In Person' },
          ]}
        />
        <Dropdown
          ariaLabel="Filter by status"
          fullWidth={false}
          className="min-w-[150px]"
          value={statusFilter}
          onChange={(val) => {
            setStatusFilter(val as MeetingStatus | '');
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'scheduled', label: 'Scheduled' },
            { value: 'completed', label: 'Completed' },
            { value: 'cancelled', label: 'Cancelled' },
          ]}
        />
      </div>

      <DataTable
        columns={columns}
        data={items}
        rowKey={(m) => m.id}
        isLoading={meetingsQuery.isLoading}
        errorMessage={
          meetingsQuery.isError
            ? getApiErrorMessage(meetingsQuery.error, 'Failed to load meetings')
            : null
        }
        emptyTitle="No meetings scheduled"
        emptyDescription="Schedule an online demo or in-person POS setup walkthrough."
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

      <Modal
        isOpen={formModal.isOpen}
        onClose={formModal.close}
        title={editing ? 'Edit Meeting' : 'Schedule Meeting'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
          {!editing && (isSuperAdmin || activeProjectId === 'all' || !activeProjectId) && (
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
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    searchable={assignedProjects.length > 5}
                    searchPlaceholder="Search projects..."
                    placeholder="Select project..."
                    options={[
                      { value: '', label: 'Select project...' },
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
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Meeting title *
            </label>
            <input {...register('title')} className={INPUT_CLASS} placeholder="e.g. Live Restaurant POS Demo" />
            {errors.title && (
              <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Scheduled at *
              </label>
              <input type="datetime-local" {...register('scheduledAt')} className={INPUT_CLASS} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Duration (mins)
              </label>
              <input
                type="number"
                min={5}
                max={480}
                {...register('durationMins', { valueAsNumber: true })}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Mode
              </label>
              <Controller
                control={control}
                name="mode"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Mode"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    options={[
                      { value: 'online', label: 'Online' },
                      { value: 'in_person', label: 'In Person' },
                    ]}
                  />
                )}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Link or Location
              </label>
              <input {...register('locationOrLink')} className={INPUT_CLASS} placeholder="Meet URL or store address" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Link Lead
              </label>
              <Controller
                control={control}
                name="leadId"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Link Lead"
                    value={field.value}
                    onChange={field.onChange}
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
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Link Customer
              </label>
              <Controller
                control={control}
                name="customerId"
                render={({ field }) => (
                  <Dropdown
                    ariaLabel="Link Customer"
                    value={field.value}
                    onChange={field.onChange}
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
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Agenda / Notes
            </label>
            <textarea {...register('notes')} rows={3} className={INPUT_CLASS} />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={formModal.close}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saveMutation.isPending ? 'Saving...' : editing ? 'Save' : 'Schedule'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        onClose={deleteConfirm.close}
        onConfirm={() => {
          if (deleteConfirm.data) deleteMutation.mutate(deleteConfirm.data.id);
        }}
        title="Delete meeting?"
        description={`"${deleteConfirm.data?.title ?? ''}" will be permanently removed.`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
