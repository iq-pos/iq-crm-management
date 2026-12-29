import type { PaginatedResponse } from './crm.ts';

export type FollowUpType = 'call' | 'whatsapp' | 'email' | 'visit';
export type FollowUpStatus = 'pending' | 'completed' | 'missed';
export type FollowUpTab = 'today' | 'upcoming' | 'overdue' | 'completed' | 'all';

export interface FollowUp {
  id: number;
  projectId?: number | null;
  projectCode?: string | null;
  projectName?: string | null;
  projectColor?: string | null;
  leadId: number | null;
  leadName: string | null;
  customerId: number | null;
  customerName: string | null;
  type: FollowUpType;
  dueAt: string;
  status: FollowUpStatus;
  notes: string | null;
  reminderSent: boolean;
  assignedTo: number | null;
  assignedToName: string | null;
  createdAt: string;
}

export interface FollowUpsResponse extends PaginatedResponse<FollowUp> {
  tabCounts: {
    today: number;
    upcoming: number;
    overdue: number;
    completed: number;
  };
}

export type MeetingMode = 'online' | 'in_person';
export type MeetingStatus = 'scheduled' | 'completed' | 'cancelled';

export interface Meeting {
  id: number;
  projectId?: number | null;
  projectCode?: string | null;
  projectName?: string | null;
  projectColor?: string | null;
  title: string;
  leadId: number | null;
  leadName: string | null;
  customerId: number | null;
  customerName: string | null;
  scheduledAt: string;
  durationMins: number;
  mode: MeetingMode;
  locationOrLink: string | null;
  status: MeetingStatus;
  notes: string | null;
  hostId: number | null;
  hostName: string | null;
  createdAt: string;
}

export type DealStage =
  | 'discovery'
  | 'demo_scheduled'
  | 'proposal_sent'
  | 'negotiation'
  | 'closed_won'
  | 'closed_lost';

export interface Deal {
  id: number;
  projectId?: number | null;
  projectCode?: string | null;
  projectName?: string | null;
  projectColor?: string | null;
  title: string;
  leadId: number | null;
  leadName: string | null;
  customerId: number | null;
  customerName: string | null;
  stage: DealStage;
  value: number;
  expectedCloseDate: string | null;
  position: number;
  assignedTo: number | null;
  assignedToName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DealsResponse extends PaginatedResponse<Deal> {
  stageSummary: Array<{
    stage: DealStage;
    count: number;
    totalValue: number;
  }>;
}

export type QuotationStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';
export type ItemCategory = 'hardware' | 'software' | 'amc' | 'setup' | 'other';

export interface QuotationItem {
  id?: number;
  itemName: string;
  category: ItemCategory;
  quantity: number;
  unitPrice: number;
  lineTotal?: number;
}

export interface Quotation {
  id: number;
  projectId?: number | null;
  projectCode?: string | null;
  projectName?: string | null;
  projectColor?: string | null;
  quoteNumber: string;
  leadId: number | null;
  leadName: string | null;
  customerId: number | null;
  customerName: string | null;
  dealId: number | null;
  dealTitle: string | null;
  subtotal: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  status: QuotationStatus;
  validUntil: string | null;
  terms: string | null;
  createdByName: string | null;
  itemCount?: number;
  createdAt: string;
}

export interface QuotationDetail extends Quotation {
  items: QuotationItem[];
}

export const FOLLOW_UP_TYPE_OPTIONS: Array<{ value: FollowUpType; label: string }> = [
  { value: 'call', label: 'Call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'visit', label: 'Site Visit' },
];

export const DEAL_STAGE_OPTIONS: Array<{ value: DealStage; label: string }> = [
  { value: 'discovery', label: 'Discovery' },
  { value: 'demo_scheduled', label: 'Demo Scheduled' },
  { value: 'proposal_sent', label: 'Proposal Sent' },
  { value: 'negotiation', label: 'Negotiation' },
  { value: 'closed_won', label: 'Closed Won' },
  { value: 'closed_lost', label: 'Closed Lost' },
];

export const QUOTATION_STATUS_OPTIONS: Array<{ value: QuotationStatus; label: string }> = [
  { value: 'draft', label: 'Draft' },
  { value: 'sent', label: 'Sent' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'expired', label: 'Expired' },
];

export const ITEM_CATEGORY_OPTIONS: Array<{ value: ItemCategory; label: string }> = [
  { value: 'software', label: 'Software License' },
  { value: 'hardware', label: 'POS Hardware' },
  { value: 'setup', label: 'Setup & Training' },
  { value: 'amc', label: 'AMC / Support' },
  { value: 'other', label: 'Other' },
];
