import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Paperclip, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { Can } from '../../components/common/Can.tsx';
import { Modal } from '../../components/common/Modal.tsx';
import { api, getApiErrorMessage } from '../../services/api.ts';
import type { ApiEnvelope } from '../../types/auth.ts';
import type { Quotation } from '../../types/operations.ts';

interface AttachmentItem {
  id: number;
  quotationId: number;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByName: string | null;
  createdAt: string;
}

const ALLOWED_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface QuotationAttachmentsModalProps {
  quotation: Quotation | null;
  onClose: () => void;
}

export function QuotationAttachmentsModal({
  quotation,
  onClose,
}: QuotationAttachmentsModalProps) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const listQuery = useQuery({
    queryKey: ['quotation-attachments', quotation?.id],
    queryFn: async () => {
      const res = await api.get<ApiEnvelope<AttachmentItem[]>>(
        `/quotations/${quotation!.id}/attachments`,
      );
      return res.data.data;
    },
    enabled: Boolean(quotation),
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post<ApiEnvelope<AttachmentItem>>(
        `/quotations/${quotation!.id}/attachments`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      return res.data.data;
    },
    onSuccess: (created) => {
      toast.success(`Uploaded "${created.originalName}"`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      void queryClient.invalidateQueries({
        queryKey: ['quotation-attachments', quotation?.id],
      });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Upload failed'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (attachmentId: number) => {
      await api.delete(`/quotations/${quotation!.id}/attachments/${attachmentId}`);
    },
    onSuccess: () => {
      toast.success('Attachment deleted.');
      void queryClient.invalidateQueries({
        queryKey: ['quotation-attachments', quotation?.id],
      });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Delete failed'));
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Only PDF, PNG, JPG, or WEBP files are allowed.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      toast.error('File exceeds the 5 MB upload limit.');
      e.target.value = '';
      return;
    }
    uploadMutation.mutate(file);
  };

  const handleDownload = async (item: AttachmentItem) => {
    if (!quotation) return;
    setDownloadingId(item.id);
    try {
      const res = await api.get<Blob>(
        `/quotations/${quotation.id}/attachments/${item.id}/download`,
        { responseType: 'blob' },
      );
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Download failed'));
    } finally {
      setDownloadingId(null);
    }
  };

  const items = listQuery.data ?? [];

  return (
    <Modal
      isOpen={Boolean(quotation)}
      onClose={onClose}
      title="Quotation Attachments"
      subtitle={quotation ? `${quotation.quoteNumber} · PDF, PNG, JPG, WEBP (max 5 MB)` : undefined}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <Can permission="quotations.edit">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950">
            <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
              <Upload className="h-4 w-4 text-indigo-500" />
              <span>Attach signed PO, floor plan, or hardware spec sheet</span>
            </div>
            <label className="cursor-pointer rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700">
              {uploadMutation.isPending ? 'Uploading...' : 'Choose File'}
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={handleFileChange}
                disabled={uploadMutation.isPending}
                className="hidden"
              />
            </label>
          </div>
        </Can>

        {listQuery.isLoading ? (
          <p className="py-6 text-center text-xs text-slate-500">
            Loading attachments...
          </p>
        ) : items.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            <Paperclip className="mx-auto mb-2 h-6 w-6 opacity-40" />
            No attachments uploaded for this quotation yet.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                    {item.originalName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatBytes(item.sizeBytes)} · {item.createdAt.slice(0, 10)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={downloadingId === item.id}
                    onClick={() => void handleDownload(item)}
                    title="Download"
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-indigo-50 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  <Can permission="quotations.edit">
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(item.id)}
                      title="Delete attachment"
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </Can>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
