import { api } from './api.ts';
import type { ApiEnvelope } from '../types/auth.ts';
import type {
  BugsReportResponse,
  DashboardCharts,
  DashboardRange,
  DashboardSummary,
  LeadsReportResponse,
  SalesReportResponse,
} from '../types/analytics.ts';

export async function fetchDashboardSummary(
  range: DashboardRange,
): Promise<DashboardSummary> {
  const res = await api.get<ApiEnvelope<DashboardSummary>>('/dashboard/summary', {
    params: { range },
  });
  return res.data.data;
}

export async function fetchDashboardCharts(
  range: DashboardRange,
): Promise<DashboardCharts> {
  const res = await api.get<ApiEnvelope<DashboardCharts>>('/dashboard/charts', {
    params: { range },
  });
  return res.data.data;
}

export async function fetchLeadsReport(params: {
  from?: string;
  to?: string;
  status?: string;
  storeType?: string;
}): Promise<LeadsReportResponse> {
  const res = await api.get<ApiEnvelope<LeadsReportResponse>>('/reports/leads', {
    params: {
      from: params.from || undefined,
      to: params.to || undefined,
      status: params.status || undefined,
      storeType: params.storeType || undefined,
    },
  });
  return res.data.data;
}

export async function fetchSalesReport(params: {
  from?: string;
  to?: string;
  stage?: string;
}): Promise<SalesReportResponse> {
  const res = await api.get<ApiEnvelope<SalesReportResponse>>('/reports/sales', {
    params: {
      from: params.from || undefined,
      to: params.to || undefined,
      stage: params.stage || undefined,
    },
  });
  return res.data.data;
}

export async function fetchBugsReport(params: {
  from?: string;
  to?: string;
  status?: string;
  severity?: string;
  priority?: string;
}): Promise<BugsReportResponse> {
  const res = await api.get<ApiEnvelope<BugsReportResponse>>('/reports/bugs', {
    params: {
      from: params.from || undefined,
      to: params.to || undefined,
      status: params.status || undefined,
      severity: params.severity || undefined,
      priority: params.priority || undefined,
    },
  });
  return res.data.data;
}

export async function downloadReportCsv(params: {
  type: 'leads' | 'sales' | 'bugs';
  format?: 'csv' | 'xlsx';
  from?: string;
  to?: string;
  status?: string;
  storeType?: string;
  stage?: string;
  severity?: string;
  priority?: string;
}): Promise<void> {
  const fmt = params.format ?? 'csv';
  const res = await api.get<Blob>('/reports/export', {
    params: {
      type: params.type,
      format: fmt,
      from: params.from || undefined,
      to: params.to || undefined,
      status: params.status || undefined,
      storeType: params.storeType || undefined,
      stage: params.stage || undefined,
      severity: params.severity || undefined,
      priority: params.priority || undefined,
    },
    responseType: 'blob',
  });
  const url = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `crm-${params.type}-report.${fmt}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
