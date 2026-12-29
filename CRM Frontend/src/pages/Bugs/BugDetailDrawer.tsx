import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import {
  Download,
  MessageSquare,
  Paperclip,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Modal } from '../../components/common/Modal.tsx';
import { StatusBadge } from '../../components/common/StatusBadge.tsx';
import { usePermissions } from '../../hooks/usePermissions.ts';
import { getApiErrorMessage } from '../../services/api.ts';
import {
  addBugCommentRequest,
  deleteBugAttachmentRequest,
  downloadBugAttachmentRequest,
  getBugDetailRequest,
  updateBugStatusRequest,
  uploadBugAttachmentRequest,
} from '../../services/bugs.service.ts';
import type { BugStatus } from '../../types/bug.ts';

interface BugDetailDrawerProps {
  bugId: number | null;
  onClose: () => void;
}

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

export function BugDetailDrawer({ bugId, onClose }: BugDetailDrawerProps) {
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [commentText, setCommentText] = useState('');
  const [isInternal, setIsInternal] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['bug-detail', bugId],
    queryFn: () => getBugDetailRequest(bugId!),
    enabled: Boolean(bugId),
  });

  const statusMutation = useMutation({
    mutationFn: (nextStatus: BugStatus) => updateBugStatusRequest(bugId!, nextStatus),
    onSuccess: async () => {
      toast.success('Bug status updated.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bug-detail', bugId] }),
        queryClient.invalidateQueries({ queryKey: ['bugs'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-charts'] }),
      ]);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Status change failed'));
    },
  });

  const commentMutation = useMutation({
    mutationFn: () =>
      addBugCommentRequest(bugId!, {
        comment: commentText.trim(),
        isInternal,
      }),
    onSuccess: async () => {
      setCommentText('');
      toast.success('Comment posted.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bug-detail', bugId] }),
        queryClient.invalidateQueries({ queryKey: ['bugs'] }),
      ]);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to post comment'));
    },
  });

  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadBugAttachmentRequest(bugId!, file),
    onSuccess: async () => {
      toast.success('Attachment uploaded.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['bug-detail', bugId] }),
        queryClient.invalidateQueries({ queryKey: ['bugs'] }),
      ]);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to upload file'));
    },
  });

  const deleteAttMutation = useMutation({
    mutationFn: (attachmentId: number) =>
      deleteBugAttachmentRequest(bugId!, attachmentId),
    onSuccess: async () => {
      toast.success('Attachment removed.');
      await queryClient.invalidateQueries({ queryKey: ['bug-detail', bugId] });
    },
  });

  const bug = detailQuery.data;

  const canMoveWork = can('bugs.edit') || can('bugs.resolve');
  const canResolve = can('bugs.resolve');
  const canVerify = can('bugs.verify');

  const statusButtons: Array<{ status: BugStatus; label: string; allowed: boolean }> = [
    { status: 'open', label: 'Open', allowed: canMoveWork },
    { status: 'in_progress', label: 'In Progress', allowed: canMoveWork },
    { status: 'in_review', label: 'In Review', allowed: canMoveWork },
    { status: 'resolved', label: 'Mark Resolved', allowed: canResolve },
    { status: 'closed', label: 'Verify & Close', allowed: canVerify },
    { status: 'reopened', label: 'Reopen', allowed: canVerify },
  ];

  return (
    <Modal
      isOpen={Boolean(bugId)}
      onClose={onClose}
      title={bug ? `${bug.bugCode}: ${bug.title}` : 'Bug Details'}
      subtitle={bug ? `${bug.projectName} • Reported by ${bug.reportedByName ?? 'Unknown'}` : undefined}
      maxWidthClass="max-w-4xl"
    >
      {detailQuery.isLoading || !bug ? (
        <div className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
      ) : (
        <div className="space-y-5">
          {/* Status & Meta */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                style={{ backgroundColor: bug.projectColor }}
              >
                {bug.projectCode}
              </span>
              <StatusBadge
                label={bug.status.replace('_', ' ')}
                tone={STATUS_TONE[bug.status]}
              />
              <StatusBadge
                label={`Severity: ${bug.severity}`}
                tone={SEVERITY_TONE[bug.severity]}
              />
              <StatusBadge label={`Priority: ${bug.priority}`} tone="slate" />
              <StatusBadge label={bug.environment} tone="slate" />
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300">
              Assignee:{' '}
              <span className="font-semibold">
                {bug.assignedToName ?? 'Unassigned'}
              </span>
            </div>
          </div>

          {/* Workflow Status Transitions */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Move to:
            </span>
            {statusButtons
              .filter((b) => b.allowed && b.status !== bug.status)
              .map((b) => (
                <button
                  key={b.status}
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() => statusMutation.mutate(b.status)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-indigo-950/60"
                >
                  {b.label}
                </button>
              ))}
          </div>

          {/* Technical Details */}
          <div className="grid gap-3 md:grid-cols-2">
            {bug.description && (
              <div className="rounded-xl border border-slate-200 p-3 md:col-span-2 dark:border-slate-800">
                <p className="mb-1 text-xs font-semibold text-slate-500 uppercase">
                  Description
                </p>
                <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                  {bug.description}
                </p>
              </div>
            )}
            {bug.stepsToReproduce && (
              <div className="rounded-xl border border-slate-200 p-3 md:col-span-2 dark:border-slate-800">
                <p className="mb-1 text-xs font-semibold text-slate-500 uppercase">
                  Steps to Reproduce
                </p>
                <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                  {bug.stepsToReproduce}
                </p>
              </div>
            )}
            {bug.expectedBehavior && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                <p className="mb-1 text-xs font-semibold text-emerald-700 uppercase dark:text-emerald-400">
                  Expected
                </p>
                <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                  {bug.expectedBehavior}
                </p>
              </div>
            )}
            {bug.actualBehavior && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 dark:border-rose-900/50 dark:bg-rose-950/20">
                <p className="mb-1 text-xs font-semibold text-rose-700 uppercase dark:text-rose-400">
                  Actual
                </p>
                <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                  {bug.actualBehavior}
                </p>
              </div>
            )}
          </div>

          {/* Attachments */}
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Paperclip className="h-4 w-4 text-slate-500" />
                Screenshots &amp; Logs ({bug.attachments.length})
              </h4>
              {can('bugs.edit') && (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) uploadMutation.mutate(file);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploadMutation.isPending}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadMutation.isPending ? 'Uploading...' : 'Upload File'}
                  </button>
                </>
              )}
            </div>
            {bug.attachments.length === 0 ? (
              <p className="text-xs text-slate-500">
                No files attached yet (PDF, PNG, JPG, WEBP up to 5 MB).
              </p>
            ) : (
              <ul className="space-y-2">
                {bug.attachments.map((att) => (
                  <li
                    key={att.id}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {att.originalName}{' '}
                      <span className="text-slate-400">
                        ({Math.max(1, Math.round(att.sizeBytes / 1024))} KB)
                      </span>
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          void downloadBugAttachmentRequest(
                            bug.id,
                            att.id,
                            att.originalName,
                          )
                        }
                        className="rounded p-1 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400"
                        title="Download"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      {can('bugs.edit') && (
                        <button
                          type="button"
                          onClick={() => deleteAttMutation.mutate(att.id)}
                          className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Comments Timeline */}
          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <h4 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <MessageSquare className="h-4 w-4 text-slate-500" />
              Discussion ({bug.comments.length})
            </h4>

            <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
              {bug.comments.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No comments yet. Share reproduction findings or fix notes below.
                </p>
              ) : (
                bug.comments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl border p-3 text-sm ${
                      c.isInternal
                        ? 'border-amber-200 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20'
                        : 'border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {c.authorName ?? 'User'}{' '}
                        {c.isInternal && (
                          <span className="ml-1 rounded bg-amber-200/70 px-1.5 py-0.5 text-[10px] text-amber-900">
                            Internal
                          </span>
                        )}
                      </span>
                      <span>
                        {formatDistanceToNow(new Date(c.createdAt), {
                          addSuffix: true,
                        })}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                      {c.comment}
                    </p>
                  </div>
                ))
              )}
            </div>

            {can('bugs.comment') && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (commentText.trim()) commentMutation.mutate();
                }}
                className="mt-3 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800"
              >
                <textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  rows={2}
                  placeholder="Write a comment or verification note..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <input
                      type="checkbox"
                      checked={isInternal}
                      onChange={(e) => setIsInternal(e.target.checked)}
                      className="rounded accent-amber-600"
                    />
                    Internal dev/QA note
                  </label>
                  <button
                    type="submit"
                    disabled={!commentText.trim() || commentMutation.isPending}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Post Comment
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
