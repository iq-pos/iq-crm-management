import {
  listActiveRepOptions,
  listSalesTeamMetrics,
} from '../repositories/salesTeamRepository.js';
import type { ProjectRequestContext } from '../types/auth.js';
import type { DataScopeFilter } from '../utils/scopeHelper.js';

export async function getRepOptions(projectContext?: ProjectRequestContext) {
  const rows = await listActiveRepOptions(projectContext);
  return rows.map((r) => ({
    id: Number(r.id),
    fullName: r.full_name,
    roleName: r.role_name,
    roleSlug: r.role_slug,
  }));
}

export async function getSalesTeam(
  projectContext?: ProjectRequestContext,
  scopeFilter?: DataScopeFilter,
) {
  const rows = await listSalesTeamMetrics(projectContext, scopeFilter);
  return rows.map((r) => ({
    id: Number(r.id),
    fullName: r.full_name,
    email: r.email,
    phone: r.phone,
    roleSlug: r.role_slug,
    roleName: r.role_name,
    dataScope: r.data_scope,
    isActive: Number(r.is_active) === 1,
    assignedLeadsCount: Number(r.assigned_leads_count),
    convertedLeadsCount: Number(r.converted_leads_count),
    openDealsCount: Number(r.open_deals_count),
    wonDealsValue: Number(r.won_deals_value),
    pendingFollowUpsCount: Number(r.pending_follow_ups_count),
    completedFollowUpsCount: Number(r.completed_follow_ups_count),
    customersCount: Number(r.customers_count),
    openBugsCount: Number(r.open_bugs_count),
  }));
}
