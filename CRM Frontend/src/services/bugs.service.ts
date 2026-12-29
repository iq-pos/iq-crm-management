import type { ApiEnvelope } from '../types/auth.ts';
import type {
  BugAttachment,
  BugDetail,
  BugFormPayload,
  BugItem,
  BugStatus,
} from '../types/bug.ts';
import type { PaginationMeta } from '../types/crm.ts';
import { api } from './api.ts';

export interface BugListResponse {
  items: BugItem[];
  statusSummary: Array<{ status: string; count: number }>;
  pagination: PaginationMeta;
}

export async function listBugsRequest(params: {
  search?: string;
  status?: string;
  severity?: string;
  priority?: string;
  environment?: string;
  assignedTo?: number;
  page: number;
  limit: number;
}) {
  const res = await api.get<ApiEnvelope<BugListResponse>>('/bugs', { params });
  return res.data.data;
}

export async function getBugDetailRequest(id: number) {
  const res = await api.get<ApiEnvelope<BugDetail>>(`/bugs/${id}`);
  return res.data.data;
}

export async function createBugRequest(payload: BugFormPayload) {
  const res = await api.post<ApiEnvelope<BugDetail>>('/bugs', payload);
  return res.data.data;
}

export async function updateBugRequest(
  id: number,
  payload: Partial<BugFormPayload>,
) {
  const res = await api.put<ApiEnvelope<BugDetail>>(`/bugs/${id}`, payload);
  return res.data.data;
}

export async function updateBugStatusRequest(id: number, status: BugStatus) {
  const res = await api.patch<ApiEnvelope<BugDetail>>(`/bugs/${id}/status`, {
    status,
  });
  return res.data.data;
}

export async function assignBugRequest(id: number, assignedTo: number | null) {
  const res = await api.patch<ApiEnvelope<BugDetail>>(`/bugs/${id}/assign`, {
    assignedTo,
  });
  return res.data.data;
}

export async function deleteBugRequest(id: number) {
  await api.delete(`/bugs/${id}`);
}

export async function addBugCommentRequest(
  id: number,
  payload: { comment: string; isInternal: boolean },
) {
  const res = await api.post<ApiEnvelope<BugDetail>>(
    `/bugs/${id}/comments`,
    payload,
  );
  return res.data.data;
}

export async function uploadBugAttachmentRequest(bugId: number, file: File) {
  const form = new FormData();
  form.append('file', file);
  const res = await api.post<ApiEnvelope<BugAttachment>>(
    `/bugs/${bugId}/attachments`,
    form,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  );
  return res.data.data;
}

export async function downloadBugAttachmentRequest(
  bugId: number,
  attachmentId: number,
  originalName: string,
) {
  const res = await api.get(`/bugs/${bugId}/attachments/${attachmentId}/download`, {
    responseType: 'blob',
  });
  const blobUrl = URL.createObjectURL(res.data as Blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = originalName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}

export async function deleteBugAttachmentRequest(
  bugId: number,
  attachmentId: number,
) {
  await api.delete(`/bugs/${bugId}/attachments/${attachmentId}`);
}
