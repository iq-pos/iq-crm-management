import {
  BarChart3,
  Bug,
  Building2,
  CalendarDays,
  FileText,
  FolderKanban,
  Handshake,
  LayoutDashboard,
  PhoneCall,
  ShieldCheck,
  UserPlus,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  key: string;
  label: string;
  path: string;
  icon: LucideIcon;
  permission: string;
  section:
    | 'Overview'
    | 'CRM'
    | 'Activities'
    | 'Sales'
    | 'Support & QA'
    | 'Management'
    | 'Administration';
  description: string;
}

/**
 * Single source of truth for sidebar visibility, route guards,
 * post-login default landing route, and the Users / Project Access Live Sidebar Preview.
 */
export const NAVIGATION_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    path: '/dashboard',
    icon: LayoutDashboard,
    permission: 'dashboard.view',
    section: 'Overview',
    description: 'KPIs, funnel conversion trends, and recent sales & bug activity.',
  },
  {
    key: 'projects',
    label: 'Projects',
    path: '/projects',
    icon: FolderKanban,
    permission: 'projects.view',
    section: 'Overview',
    description: 'Create software products, assign users, and manage project-level access.',
  },
  {
    key: 'leads',
    label: 'Leads',
    path: '/leads',
    icon: UserPlus,
    permission: 'leads.view',
    section: 'CRM',
    description: 'Capture project inquiries, assign reps, and convert leads to customers.',
  },
  {
    key: 'customers',
    label: 'Customers',
    path: '/customers',
    icon: Building2,
    permission: 'customers.view',
    section: 'CRM',
    description: 'Manage converted client accounts and active subscriptions.',
  },
  {
    key: 'deals',
    label: 'Deals Pipeline',
    path: '/deals',
    icon: Handshake,
    permission: 'deals.view',
    section: 'CRM',
    description: 'Track opportunities across discovery, demo, proposal, and closing.',
  },
  {
    key: 'follow_ups',
    label: 'Follow-ups',
    path: '/follow-ups',
    icon: PhoneCall,
    permission: 'follow_ups.view',
    section: 'Activities',
    description: 'Schedule calls, WhatsApp nudges, emails, visits, and reminders.',
  },
  {
    key: 'meetings',
    label: 'Meetings',
    path: '/meetings',
    icon: CalendarDays,
    permission: 'meetings.view',
    section: 'Activities',
    description: 'Manage online demos and on-site walkthroughs.',
  },
  {
    key: 'quotations',
    label: 'Quotations',
    path: '/quotations',
    icon: FileText,
    permission: 'quotations.view',
    section: 'Sales',
    description: 'Build multi-line quotes and export branded PDFs.',
  },
  {
    key: 'bugs',
    label: 'Bugs & Issues',
    path: '/bugs',
    icon: Bug,
    permission: 'bugs.view',
    section: 'Support & QA',
    description: 'Report, assign, fix, and verify defects across assigned projects.',
  },
  {
    key: 'sales_team',
    label: 'Sales Team',
    path: '/sales-team',
    icon: UsersRound,
    permission: 'sales_team.view',
    section: 'Management',
    description: 'Review team workload, conversion metrics, and open bugs.',
  },
  {
    key: 'reports',
    label: 'Reports',
    path: '/reports',
    icon: BarChart3,
    permission: 'reports.view',
    section: 'Management',
    description: 'Filter lead, revenue, and bug summaries and export CSV/Excel.',
  },
  {
    key: 'users',
    label: 'Users & Access',
    path: '/users',
    icon: ShieldCheck,
    permission: 'users.view',
    section: 'Administration',
    description: 'Create users, assign role templates, data scopes, and module permissions.',
  },
];

export const NAVIGATION_SECTIONS: NavItem['section'][] = [
  'Overview',
  'CRM',
  'Activities',
  'Sales',
  'Support & QA',
  'Management',
  'Administration',
];
