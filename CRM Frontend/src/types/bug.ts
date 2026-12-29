export type BugSeverity = 'critical' | 'high' | 'medium' | 'low';
export type BugPriority = 'p1' | 'p2' | 'p3' | 'p4';
export type BugStatus =
  | 'open'
  | 'in_progress'
  | 'in_review'
  | 'resolved'
  | 'closed'
  | 'reopened';
export type BugEnvironment = 'production' | 'staging' | 'dev' | 'client_site';

export interface BugItem {
  id: number;
  bugCode: string;
  projectId: number;
  projectCode: string;
  projectName: string;
  projectColor: string;
  customerId: number | null;
  customerName: string | null;
  leadId: number | null;
  leadName: string | null;
  title: string;
  description: string | null;
  stepsToReproduce: string | null;
  expectedBehavior: string | null;
  actualBehavior: string | null;
  environment: BugEnvironment;
  moduleArea: string | null;
  severity: BugSeverity;
  priority: BugPriority;
  status: BugStatus;
  reportedBy: number | null;
  reportedByName: string | null;
  assignedTo: number | null;
  assignedToName: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  commentsCount: number;
  attachmentsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface BugComment {
  id: number;
  authorId: number | null;
  authorName: string | null;
  comment: string;
  isInternal: boolean;
  createdAt: string;
}

export interface BugAttachment {
  id: number;
  bugId: number;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedByName: string | null;
  createdAt: string;
}

export interface BugDetail extends BugItem {
  comments: BugComment[];
  attachments: BugAttachment[];
}

export interface BugFormPayload {
  projectId?: number;
  customerId?: number | null;
  leadId?: number | null;
  title: string;
  description?: string | null;
  stepsToReproduce?: string | null;
  expectedBehavior?: string | null;
  actualBehavior?: string | null;
  environment: BugEnvironment;
  moduleArea?: string | null;
  severity: BugSeverity;
  priority: BugPriority;
  assignedTo?: number | null;
}

export const BUG_SEVERITY_OPTIONS: Array<{ value: BugSeverity; label: string }> = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

export const BUG_PRIORITY_OPTIONS: Array<{ value: BugPriority; label: string }> = [
  { value: 'p1', label: 'P1 — Critical' },
  { value: 'p2', label: 'P2 — High' },
  { value: 'p3', label: 'P3 — Medium' },
  { value: 'p4', label: 'P4 — Low' },
];

export const BUG_STATUS_OPTIONS: Array<{ value: BugStatus; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'in_review', label: 'In Review' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
  { value: 'reopened', label: 'Reopened' },
];

export const BUG_ENVIRONMENT_OPTIONS: Array<{ value: BugEnvironment; label: string }> = [
  { value: 'production', label: 'Production' },
  { value: 'staging', label: 'Staging' },
  { value: 'dev', label: 'Development' },
  { value: 'client_site', label: 'Client Site' },
];
