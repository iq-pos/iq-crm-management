import { api } from './api.ts';
import type { ApiEnvelope } from '../types/auth.ts';
import type { PaginatedResponse } from '../types/crm.ts';
import type {
  Deal,
  DealsResponse,
  DealStage,
  FollowUp,
  FollowUpsResponse,
  FollowUpTab,
  FollowUpType,
  Meeting,
  MeetingMode,
  MeetingStatus,
  Quotation,
  QuotationDetail,
  QuotationItem,
  QuotationStatus,
} from '../types/operations.ts';

// ---- Follow-ups ----
export async function fetchFollowUps(params: {
  tab: FollowUpTab;
  type?: FollowUpType | '';
  search?: string;
  page?: number;
  limit?: number;
}): Promise<FollowUpsResponse> {
  const res = await api.get<ApiEnvelope<FollowUpsResponse>>('/follow-ups', {
    params: {
      ...params,
      type: params.type || undefined,
      search: params.search || undefined,
    },
  });
  return res.data.data;
}

export async function createFollowUp(payload: {
  projectId?: number;
  leadId?: number | null;
  customerId?: number | null;
  type: FollowUpType;
  dueAt: string;
  notes?: string | null;
  assignedTo?: number | null;
}): Promise<FollowUp> {
  const res = await api.post<ApiEnvelope<FollowUp>>('/follow-ups', payload);
  return res.data.data;
}

export async function updateFollowUp(
  id: number,
  payload: Partial<{
    leadId: number | null;
    customerId: number | null;
    type: FollowUpType;
    dueAt: string;
    status: string;
    notes: string | null;
  }>,
): Promise<FollowUp> {
  const res = await api.put<ApiEnvelope<FollowUp>>(`/follow-ups/${id}`, payload);
  return res.data.data;
}

export async function completeFollowUp(id: number): Promise<FollowUp> {
  const res = await api.patch<ApiEnvelope<FollowUp>>(`/follow-ups/${id}/complete`);
  return res.data.data;
}

export async function deleteFollowUp(id: number): Promise<void> {
  await api.delete(`/follow-ups/${id}`);
}

// ---- Meetings ----
export async function fetchMeetings(params: {
  status?: MeetingStatus | '';
  mode?: MeetingMode | '';
  search?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Meeting>> {
  const res = await api.get<ApiEnvelope<PaginatedResponse<Meeting>>>('/meetings', {
    params: {
      ...params,
      status: params.status || undefined,
      mode: params.mode || undefined,
      search: params.search || undefined,
    },
  });
  return res.data.data;
}

export async function createMeeting(payload: {
  projectId?: number;
  title: string;
  leadId?: number | null;
  customerId?: number | null;
  scheduledAt: string;
  durationMins: number;
  mode: MeetingMode;
  locationOrLink?: string | null;
  notes?: string | null;
}): Promise<Meeting> {
  const res = await api.post<ApiEnvelope<Meeting>>('/meetings', payload);
  return res.data.data;
}

export async function updateMeeting(
  id: number,
  payload: Partial<{
    title: string;
    leadId: number | null;
    customerId: number | null;
    scheduledAt: string;
    durationMins: number;
    mode: MeetingMode;
    locationOrLink: string | null;
    notes: string | null;
  }>,
): Promise<Meeting> {
  const res = await api.put<ApiEnvelope<Meeting>>(`/meetings/${id}`, payload);
  return res.data.data;
}

export async function updateMeetingStatus(
  id: number,
  status: MeetingStatus,
): Promise<Meeting> {
  const res = await api.patch<ApiEnvelope<Meeting>>(`/meetings/${id}/status`, {
    status,
  });
  return res.data.data;
}

export async function deleteMeeting(id: number): Promise<void> {
  await api.delete(`/meetings/${id}`);
}

// ---- Deals ----
export async function fetchDeals(params: {
  stage?: DealStage | '';
  search?: string;
  page?: number;
  limit?: number;
}): Promise<DealsResponse> {
  const res = await api.get<ApiEnvelope<DealsResponse>>('/deals', {
    params: {
      ...params,
      stage: params.stage || undefined,
      search: params.search || undefined,
    },
  });
  return res.data.data;
}

export async function createDeal(payload: {
  projectId?: number;
  title: string;
  leadId?: number | null;
  customerId?: number | null;
  stage: DealStage;
  value: number;
  expectedCloseDate?: string | null;
  assignedTo?: number | null;
}): Promise<Deal> {
  const res = await api.post<ApiEnvelope<Deal>>('/deals', payload);
  return res.data.data;
}

export async function updateDeal(
  id: number,
  payload: Partial<{
    title: string;
    leadId: number | null;
    customerId: number | null;
    stage: DealStage;
    value: number;
    expectedCloseDate: string | null;
  }>,
): Promise<Deal> {
  const res = await api.put<ApiEnvelope<Deal>>(`/deals/${id}`, payload);
  return res.data.data;
}

export async function updateDealStage(id: number, stage: DealStage): Promise<Deal> {
  const res = await api.patch<ApiEnvelope<Deal>>(`/deals/${id}/stage`, { stage });
  return res.data.data;
}

export async function deleteDeal(id: number): Promise<void> {
  await api.delete(`/deals/${id}`);
}

// ---- Quotations ----
export async function fetchQuotations(params: {
  status?: QuotationStatus | '';
  search?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Quotation>> {
  const res = await api.get<ApiEnvelope<PaginatedResponse<Quotation>>>(
    '/quotations',
    {
      params: {
        ...params,
        status: params.status || undefined,
        search: params.search || undefined,
      },
    },
  );
  return res.data.data;
}

export async function fetchQuotationDetail(id: number): Promise<QuotationDetail> {
  const res = await api.get<ApiEnvelope<QuotationDetail>>(`/quotations/${id}`);
  return res.data.data;
}

export async function createQuotation(payload: {
  projectId?: number;
  leadId?: number | null;
  customerId?: number | null;
  dealId?: number | null;
  discountAmount: number;
  taxRate: number;
  status: QuotationStatus;
  validUntil?: string | null;
  terms?: string | null;
  items: Array<Pick<QuotationItem, 'itemName' | 'category' | 'quantity' | 'unitPrice'>>;
}): Promise<QuotationDetail> {
  const res = await api.post<ApiEnvelope<QuotationDetail>>('/quotations', payload);
  return res.data.data;
}

export async function updateQuotation(
  id: number,
  payload: Partial<{
    leadId: number | null;
    customerId: number | null;
    dealId: number | null;
    discountAmount: number;
    taxRate: number;
    status: QuotationStatus;
    validUntil: string | null;
    terms: string | null;
    items: Array<Pick<QuotationItem, 'itemName' | 'category' | 'quantity' | 'unitPrice'>>;
  }>,
): Promise<QuotationDetail> {
  const res = await api.put<ApiEnvelope<QuotationDetail>>(
    `/quotations/${id}`,
    payload,
  );
  return res.data.data;
}

export async function updateQuotationStatus(
  id: number,
  status: QuotationStatus,
): Promise<QuotationDetail> {
  const res = await api.patch<ApiEnvelope<QuotationDetail>>(
    `/quotations/${id}/status`,
    { status },
  );
  return res.data.data;
}

export async function deleteQuotation(id: number): Promise<void> {
  await api.delete(`/quotations/${id}`);
}

/**
 * Downloads quotation PDF via Axios so the Bearer token header is attached
 * automatically (never puts JWT in query strings).
 */
export async function downloadQuotationPdf(
  id: number,
  quoteNumber: string,
): Promise<void> {
  const res = await api.get<Blob>(`/quotations/${id}/pdf`, {
    responseType: 'blob',
  });
  const url = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${quoteNumber}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
