export type StoreType =
  | 'retail'
  | 'restaurant'
  | 'pharmacy'
  | 'supermarket'
  | 'salon'
  | 'other';

export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'proposal'
  | 'won'
  | 'lost';

export type LeadPriority = 'low' | 'medium' | 'high';

export type CustomerStatus = 'active' | 'inactive' | 'churned';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface Lead {
  id: number;
  projectId: number | null;
  projectCode: string | null;
  projectName: string | null;
  projectColor: string | null;
  businessName: string;
  storeType: StoreType;
  outletCount: number;
  contactName: string;
  phone: string;
  email: string | null;
  city: string | null;
  state: string | null;
  source: string;
  status: LeadStatus;
  priority: LeadPriority;
  estimatedValue: number;
  notes: string | null;
  assignedTo: number | null;
  assignedToName: string | null;
  createdBy: number | null;
  createdByName: string | null;
  convertedCustomerId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadFormPayload {
  projectId?: number;
  businessName: string;
  storeType: StoreType;
  outletCount: number;
  contactName: string;
  phone: string;
  email?: string | null;
  city?: string | null;
  state?: string | null;
  source: string;
  status: LeadStatus;
  priority: LeadPriority;
  estimatedValue: number;
  notes?: string | null;
  assignedTo?: number | null;
}

export interface Customer {
  id: number;
  projectId: number | null;
  projectCode: string | null;
  projectName: string | null;
  projectColor: string | null;
  leadId: number | null;
  businessName: string;
  storeType: StoreType;
  outletCount: number;
  contactName: string;
  phone: string;
  email: string | null;
  billingAddress: string | null;
  city: string | null;
  state: string | null;
  taxId: string | null;
  posPlan: string | null;
  status: CustomerStatus;
  accountOwnerId: number | null;
  accountOwnerName: string | null;
  createdBy: number | null;
  createdByName: string | null;
  leadSource: string | null;
  leadCreatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerDetail extends Customer {
  history: {
    counts: {
      deals: number;
      followUps: number;
      meetings: number;
      quotations: number;
    };
    recentDeals: Array<{
      id: number;
      title: string;
      stage: string;
      value: number;
      expectedCloseDate: string | null;
    }>;
  };
}

export interface CustomerFormPayload {
  projectId?: number;
  businessName: string;
  storeType: StoreType;
  outletCount: number;
  contactName: string;
  phone: string;
  email?: string | null;
  billingAddress?: string | null;
  city?: string | null;
  state?: string | null;
  taxId?: string | null;
  posPlan?: string | null;
  status: CustomerStatus;
  accountOwnerId?: number | null;
}

export interface RepOption {
  id: number;
  fullName: string;
  roleName: string;
  roleSlug: string;
}

export interface SalesTeamMember {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  roleSlug: string;
  roleName: string;
  dataScope: string;
  isActive: boolean;
  assignedLeadsCount: number;
  convertedLeadsCount: number;
  openDealsCount: number;
  wonDealsValue: number;
  pendingFollowUpsCount: number;
  completedFollowUpsCount: number;
  customersCount: number;
  openBugsCount?: number;
}

export const STORE_TYPE_OPTIONS: Array<{ value: StoreType; label: string }> = [
  { value: 'retail', label: 'Retail Store' },
  { value: 'restaurant', label: 'Restaurant / Cafe' },
  { value: 'pharmacy', label: 'Pharmacy' },
  { value: 'supermarket', label: 'Supermarket' },
  { value: 'salon', label: 'Salon / Spa' },
  { value: 'other', label: 'Other' },
];

export const LEAD_STATUS_OPTIONS: Array<{ value: LeadStatus; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'proposal', label: 'Proposal' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

export const LEAD_PRIORITY_OPTIONS: Array<{ value: LeadPriority; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

export const CUSTOMER_STATUS_OPTIONS: Array<{ value: CustomerStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'churned', label: 'Churned' },
];

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
