import { api } from './api.ts';
import type { ApiEnvelope } from '../types/auth.ts';
import type {
  Customer,
  CustomerDetail,
  CustomerFormPayload,
  Lead,
  LeadFormPayload,
  PaginatedResponse,
  RepOption,
  SalesTeamMember,
} from '../types/crm.ts';

// ---- Leads ----
export async function fetchLeads(params: {
  search?: string;
  status?: string;
  priority?: string;
  storeType?: string;
  assignedTo?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Lead>> {
  const res = await api.get<ApiEnvelope<PaginatedResponse<Lead>>>('/leads', {
    params,
  });
  return res.data.data;
}

export async function createLead(payload: LeadFormPayload): Promise<Lead> {
  const res = await api.post<ApiEnvelope<Lead>>('/leads', payload);
  return res.data.data;
}

export async function updateLead(
  leadId: number,
  payload: Partial<LeadFormPayload>,
): Promise<Lead> {
  const res = await api.put<ApiEnvelope<Lead>>(`/leads/${leadId}`, payload);
  return res.data.data;
}

export async function deleteLead(leadId: number): Promise<void> {
  await api.delete(`/leads/${leadId}`);
}

export async function assignLead(
  leadId: number,
  assignedTo: number,
): Promise<Lead> {
  const res = await api.patch<ApiEnvelope<Lead>>(`/leads/${leadId}/assign`, {
    assignedTo,
  });
  return res.data.data;
}

export async function convertLead(
  leadId: number,
  payload: {
    posPlan?: string | null;
    billingAddress?: string | null;
    taxId?: string | null;
    accountOwnerId?: number | null;
    createDeal: boolean;
    dealTitle?: string;
  },
): Promise<{ lead: Lead; customerId: number }> {
  const res = await api.post<ApiEnvelope<{ lead: Lead; customerId: number }>>(
    `/leads/${leadId}/convert`,
    payload,
  );
  return res.data.data;
}

// ---- Customers ----
export async function fetchCustomers(params: {
  search?: string;
  status?: string;
  storeType?: string;
  accountOwnerId?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}): Promise<PaginatedResponse<Customer>> {
  const res = await api.get<ApiEnvelope<PaginatedResponse<Customer>>>(
    '/customers',
    { params },
  );
  return res.data.data;
}

export async function fetchCustomerDetail(
  customerId: number,
): Promise<CustomerDetail> {
  const res = await api.get<ApiEnvelope<CustomerDetail>>(
    `/customers/${customerId}`,
  );
  return res.data.data;
}

export async function createCustomer(
  payload: CustomerFormPayload,
): Promise<CustomerDetail> {
  const res = await api.post<ApiEnvelope<CustomerDetail>>('/customers', payload);
  return res.data.data;
}

export async function updateCustomer(
  customerId: number,
  payload: Partial<CustomerFormPayload>,
): Promise<CustomerDetail> {
  const res = await api.put<ApiEnvelope<CustomerDetail>>(
    `/customers/${customerId}`,
    payload,
  );
  return res.data.data;
}

export async function reassignCustomerOwner(
  customerId: number,
  accountOwnerId: number,
): Promise<CustomerDetail> {
  const res = await api.patch<ApiEnvelope<CustomerDetail>>(
    `/customers/${customerId}/owner`,
    { accountOwnerId },
  );
  return res.data.data;
}

export async function deleteCustomer(customerId: number): Promise<void> {
  await api.delete(`/customers/${customerId}`);
}

// ---- Sales Team ----
export async function fetchRepOptions(): Promise<RepOption[]> {
  const res = await api.get<ApiEnvelope<RepOption[]>>('/sales-team/options');
  return res.data.data;
}

export async function fetchSalesTeam(): Promise<SalesTeamMember[]> {
  const res = await api.get<ApiEnvelope<SalesTeamMember[]>>('/sales-team');
  return res.data.data;
}
