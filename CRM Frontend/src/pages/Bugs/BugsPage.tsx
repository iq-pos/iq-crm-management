import { useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bug,
  Columns3,
  Eye,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  Table2,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { ConfirmDialog } from '../../components/common/ConfirmDialog.tsx';
import {
  DataTable,
  type DataTableColumn,
} from '../../components/common/DataTable.tsx';
import { Dropdown } from '../../components/common/Dropdown.tsx';
import { Pagination } from '../../components/common/Pagination.tsx';
import { SearchInput } from '../../components/common/SearchInput.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import { useDebounce } from '../../hooks/useDebounce.ts';
import { usePagination } from '../../hooks/usePagination.ts';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import {
  deleteBugRequest,
  listBugsRequest,
  updateBugStatusRequest,
} from '../../services/bugs.service.ts';
import {
  BUG_PRIORITY_OPTIONS,
  BUG_SEVERITY_OPTIONS,
  BUG_STATUS_OPTIONS,
  type BugItem,
  type BugStatus,
} from '../../types/bug.ts';
import { BugDetailDrawer } from './BugDetailDrawer.tsx';
import { BugFormModal } from './BugFormModal.tsx';

const SEVERITY_TONE = {
  critical: 'rose',
  high: 'amber',
  medium: 'indigo',
  low: 'slate',
} as const;

const STATUS_TONE = {
  open: 'rose',
  in_progress: 'indigo',
  in_review: 'amber',
  resolved: 'emerald',
  closed: 'slate',
  reopened: 'rose',
} as const;

function KanbanBugCard({
  bug,
  onOpen,
}: {
  bug: BugItem;
  onOpen: (id: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `bug-${bug.id}`,
    data: { bug },
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onClick={() => onOpen(bug.id)}
      className={`cursor-grab rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 ${
        isDragging ? 'z-30 opacity-80 shadow-lg ring-2 ring-indigo-500' : ''
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-1">
        <span className="font-mono text-[11px] font-bold text-slate-600 dark:text-slate-300">
          {bug.bugCode}
        </span>
        <StatusBadge label={bug.severity} tone={SEVERITY_TONE[bug.severity]} />
      </div>
      <p className="line-clamp-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
        {bug.title}
      </p>
      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span className="truncate">{bug.assignedToName ?? 'Unassigned'}</span>
        <span className="inline-flex items-center gap-1.5">
          {bug.commentsCount > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare className="h-3 w-3" />
              {bug.commentsCount}
            </span>
          )}
          {bug.attachmentsCount > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <Paperclip className="h-3 w-3" />
              {bug.attachmentsCount}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}

function KanbanColumn({
  status,
  label,
  bugs,
  onOpen,
}: {
  status: BugStatus;
  label: string;
  bugs: BugItem[];
  onOpen: (id: number) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={`flex min-w-[230px] flex-1 flex-col rounded-2xl border p-3 transition ${
        isOver
          ? 'border-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30'
          : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50'
      }`}
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
          {label}
        </span>
        <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {bugs.length}
        </span>
      </div>
      <div className="flex-1 space-y-2.5">
        {bugs.map((bug) => (
          <KanbanBugCard key={bug.id} bug={bug} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

export function BugsPage() {
  const queryClient = useQueryClient();
  const { can, activeProjectId } = usePermissions();

  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingBug, setEditingBug] = useState<BugItem | null>(null);
  const [detailBugId, setDetailBugId] = useState<number | null>(null);
  const [deletingBug, setDeletingBug] = useState<BugItem | null>(null);

  const debouncedSearch = useDebounce(search, 250);
  const pagination = usePagination(1, viewMode === 'kanban' ? 100 : 10);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const bugsQuery = useQuery({
    queryKey: [
      'bugs',
      {
        projectId: activeProjectId,
        search: debouncedSearch,
        status: viewMode === 'kanban' ? '' : statusFilter,
        severity: severityFilter,
        priority: priorityFilter,
        page: viewMode === 'kanban' ? 1 : pagination.page,
        limit: viewMode === 'kanban' ? 100 : pagination.limit,
      },
    ],
    queryFn: () =>
      listBugsRequest({
        search: debouncedSearch.trim() || undefined,
        status: viewMode === 'kanban' ? undefined : statusFilter || undefined,
        severity: severityFilter || undefined,
        priority: priorityFilter || undefined,
        page: viewMode === 'kanban' ? 1 : pagination.page,
        limit: viewMode === 'kanban' ? 100 : pagination.limit,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: BugStatus }) =>
      updateBugStatusRequest(id, status),
    onSuccess: async () => {
      toast.success('Bug status updated.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bugs'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] }),
      ]);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Permission denied for this status change'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteBugRequest(id),
    onSuccess: async () => {
      toast.success('Bug deleted.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bugs'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
      ]);
      setDeletingBug(null);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to delete bug'));
    },
  });

  const items = useMemo(() => bugsQuery.data?.items ?? [], [bugsQuery.data?.items]);
  const meta = bugsQuery.data?.pagination ?? {
    page: pagination.page,
    limit: pagination.limit,
    total: 0,
    totalPages: 1,
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const overStatus = event.over?.id as BugStatus | undefined;
    const bug = event.active.data.current?.bug as BugItem | undefined;
    if (!overStatus || !bug || bug.status === overStatus) return;
    statusMutation.mutate({ id: bug.id, status: overStatus });
  };

  const columns = useMemo<DataTableColumn<BugItem>[]>(
    () => [
      {
        key: 'bug',
        header: 'Bug',
        render: (b) => (
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {b.bugCode}
              </span>
              {activeProjectId === 'all' && (
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                  style={{ backgroundColor: b.projectColor }}
                >
                  {b.projectCode}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setDetailBugId(b.id)}
              className="mt-0.5 text-left font-medium text-slate-900 hover:text-indigo-600 dark:text-slate-100"
            >
              {b.title}
            </button>
          </div>
        ),
      },
      {
        key: 'severity',
        header: 'Severity',
        render: (b) => (
          <StatusBadge label={b.severity} tone={SEVERITY_TONE[b.severity]} />
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (b) => (
          <StatusBadge
            label={b.status.replace('_', ' ')}
            tone={STATUS_TONE[b.status]}
          />
        ),
      },
      {
        key: 'environment',
        header: 'Env / Area',
        render: (b) => (
          <div className="text-xs">
            <p className="capitalize text-slate-800 dark:text-slate-200">
              {b.environment}
            </p>
            <p className="text-slate-500">{b.moduleArea || '—'}</p>
          </div>
        ),
      },
      {
        key: 'assignee',
        header: 'Assignee',
        render: (b) => (
          <span className="text-xs text-slate-700 dark:text-slate-300">
            {b.assignedToName ?? 'Unassigned'}
          </span>
        ),
      },
      {
        key: 'actions',
        header: 'Actions',
        align: 'right',
        render: (b) => (
          <div className="flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => setDetailBugId(b.id)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"
              title="View details & comments"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            {can('bugs.edit') && (
              <button
                type="button"
                onClick={() => {
                  setEditingBug(b);
                  setFormOpen(true);
                }}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"
                title="Edit bug"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            {can('bugs.delete') && (
              <button
                type="button"
                onClick={() => setDeletingBug(b)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
                title="Delete bug"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ),
      },
    ],
    [activeProjectId, can],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-slate-100">
            <Bug className="h-6 w-6 text-rose-600 dark:text-rose-400" />
            Bugs &amp; Issues
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track defects per project with role-separated resolve (Dev) and verify/close (QA) permissions.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                viewMode === 'table'
                  ? 'bg-slate-900 text-white dark:bg-indigo-600'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                viewMode === 'kanban'
                  ? 'bg-slate-900 text-white dark:bg-indigo-600'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Board
            </button>
          </div>

          {can('bugs.create') && (
            <button
              type="button"
              onClick={() => {
                setEditingBug(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-rose-700"
            >
              <Plus className="h-4 w-4" />
              Report Bug
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            pagination.reset();
          }}
          placeholder="Search bug code, title, or module..."
          label="Search bugs"
          className="min-w-[220px] flex-1"
        />

        {viewMode === 'table' && (
          <Dropdown
            ariaLabel="Filter by status"
            fullWidth={false}
            className="min-w-[155px]"
            searchable={BUG_STATUS_OPTIONS.length > 5}
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              pagination.reset();
            }}
            options={[
              { value: '', label: 'All statuses' },
              ...BUG_STATUS_OPTIONS,
            ]}
          />
        )}

        <Dropdown
          ariaLabel="Filter by severity"
          fullWidth={false}
          className="min-w-[155px]"
          value={severityFilter}
          onChange={(val) => {
            setSeverityFilter(val);
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All severities' },
            ...BUG_SEVERITY_OPTIONS,
          ]}
        />

        <Dropdown
          ariaLabel="Filter by priority"
          fullWidth={false}
          className="min-w-[155px]"
          value={priorityFilter}
          onChange={(val) => {
            setPriorityFilter(val);
            pagination.reset();
          }}
          options={[
            { value: '', label: 'All priorities' },
            ...BUG_PRIORITY_OPTIONS,
          ]}
        />
      </div>

      {viewMode === 'table' ? (
        <DataTable
          columns={columns}
          data={items}
          rowKey={(b) => b.id}
          isLoading={bugsQuery.isLoading}
          errorMessage={
            bugsQuery.isError
              ? getApiErrorMessage(bugsQuery.error, 'Failed to load bugs')
              : null
          }
          emptyTitle="No bugs reported"
          emptyDescription="Looks clean! Report a bug whenever QA or a client flags an issue."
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
      ) : (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="flex gap-3 overflow-x-auto pb-4">
            {BUG_STATUS_OPTIONS.map((col) => (
              <KanbanColumn
                key={col.value}
                status={col.value}
                label={col.label}
                bugs={items.filter((b) => b.status === col.value)}
                onOpen={setDetailBugId}
              />
            ))}
          </div>
        </DndContext>
      )}

      <BugFormModal
        isOpen={formOpen}
        editingBug={editingBug}
        onClose={() => setFormOpen(false)}
      />

      <BugDetailDrawer
        bugId={detailBugId}
        onClose={() => setDetailBugId(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingBug)}
        onClose={() => setDeletingBug(null)}
        onConfirm={() => {
          if (deletingBug) deleteMutation.mutate(deletingBug.id);
        }}
        title="Delete bug report?"
        description={`"${deletingBug?.bugCode}: ${deletingBug?.title}" will be soft-deleted.`}
        confirmLabel="Delete"
        confirmTone="danger"
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}
