export type DashboardRange = '30d' | '90d' | '6m' | '1y' | 'all';

export interface DashboardSummary {
  range: DashboardRange;
  totalLeads: number;
  wonLeads: number;
  conversionRate: number;
  activeDealsCount: number;
  activeDealsValue: number;
  wonDealsCount: number;
  wonRevenue: number;
  overdueFollowUps: number;
  totalCustomers: number;
  openBugs?: number;
  criticalOpenBugs?: number;
}

export interface DashboardCharts {
  range: DashboardRange;
  funnel: Array<{ status: string; count: number }>;
  dealStages: Array<{ stage: string; count: number; totalValue: number }>;
  monthlyTrend: Array<{ month: string; totalLeads: number; wonLeads: number }>;
  bugsBySeverity?: Array<{ severity: string; count: number }>;
  leaderboard: Array<{
    userId: number;
    fullName: string;
    roleName: string;
    leadsCount: number;
    wonLeads: number;
    wonDeals: number;
    wonRevenue: number;
  }> | null;
}

export interface LeadReportRow {
  id: number;
  projectCode?: string | null;
  projectName?: string | null;
  businessName: string;
  storeType: string;
  contactName: string;
  phone: string;
  city: string | null;
  source: string;
  status: string;
  priority: string;
  estimatedValue: number;
  assignedToName: string | null;
  createdAt: string;
}

export interface LeadsReportResponse {
  summary: {
    totalRecords: number;
    wonCount: number;
    totalEstimatedValue: number;
  };
  items: LeadReportRow[];
}

export interface SalesReportRow {
  id: number;
  projectCode?: string | null;
  projectName?: string | null;
  title: string;
  accountName: string | null;
  stage: string;
  value: number;
  expectedCloseDate: string | null;
  assignedToName: string | null;
  createdAt: string;
}

export interface SalesReportResponse {
  summary: {
    totalDeals: number;
    totalPipelineValue: number;
    wonRevenue: number;
  };
  items: SalesReportRow[];
}

export interface BugReportRow {
  id: number;
  bugCode: string;
  projectCode: string;
  projectName: string;
  title: string;
  severity: string;
  priority: string;
  status: string;
  environment: string;
  moduleArea: string | null;
  reportedByName: string | null;
  assignedToName: string | null;
  createdAt: string;
}

export interface BugsReportResponse {
  summary: {
    totalBugs: number;
    openCount: number;
    criticalCount: number;
  };
  items: BugReportRow[];
}
