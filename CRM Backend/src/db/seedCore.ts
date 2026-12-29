import bcrypt from 'bcrypt';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { env } from '../config/env.js';

interface IdRow extends RowDataPacket {
  id: number;
}

interface PermRow extends RowDataPacket {
  id: number;
  code: string;
}

interface RoleRow extends RowDataPacket {
  id: number;
  slug: string;
}

interface RoleSeed {
  slug: string;
  name: string;
  description: string;
  isSystem: number;
}

interface ModuleSeed {
  key: string;
  label: string;
  route: string;
  icon: string;
  section: string;
  sortOrder: number;
  actions: string[];
}

export const ROLES: RoleSeed[] = [
  {
    slug: 'super_admin',
    name: 'Super Admin',
    description: 'Unrestricted access to all projects, modules, records, and user access control.',
    isSystem: 1,
  },
  {
    slug: 'manager',
    name: 'Sales Manager',
    description: 'Oversees assigned project leads, customers, pipeline deals, quotations, bugs, and reports.',
    isSystem: 1,
  },
  {
    slug: 'sales_exec',
    name: 'Sales Executive',
    description: 'Manages assigned leads, deals, follow-ups, meetings, and quotations.',
    isSystem: 1,
  },
  {
    slug: 'presales',
    name: 'Presales / Telecaller',
    description: 'Captures and qualifies leads, schedules demos, and logs follow-ups.',
    isSystem: 1,
  },
  {
    slug: 'support',
    name: 'Customer Support',
    description: 'Views customers, reports bugs, and handles follow-ups and support meetings.',
    isSystem: 1,
  },
  {
    slug: 'developer',
    name: 'Developer / Engineer',
    description: 'Investigates, fixes, comments on, and resolves bugs inside assigned projects.',
    isSystem: 1,
  },
  {
    slug: 'qa_tester',
    name: 'QA / Tester',
    description: 'Reports, reproduces, comments on, verifies, closes, or reopens bugs inside assigned projects.',
    isSystem: 1,
  },
];

export const MODULES: ModuleSeed[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    route: '/dashboard',
    icon: 'LayoutDashboard',
    section: 'Overview',
    sortOrder: 10,
    actions: ['view'],
  },
  {
    key: 'projects',
    label: 'Projects',
    route: '/projects',
    icon: 'FolderKanban',
    section: 'Overview',
    sortOrder: 15,
    actions: ['view', 'create', 'edit', 'delete', 'assign_users', 'manage_permissions'],
  },
  {
    key: 'leads',
    label: 'Leads',
    route: '/leads',
    icon: 'UserPlus',
    section: 'CRM',
    sortOrder: 20,
    actions: ['view', 'create', 'edit', 'delete', 'assign', 'convert'],
  },
  {
    key: 'customers',
    label: 'Customers',
    route: '/customers',
    icon: 'Building2',
    section: 'CRM',
    sortOrder: 30,
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'deals',
    label: 'Deals Pipeline',
    route: '/deals',
    icon: 'Handshake',
    section: 'CRM',
    sortOrder: 40,
    actions: ['view', 'create', 'edit', 'delete', 'assign'],
  },
  {
    key: 'follow_ups',
    label: 'Follow-ups',
    route: '/follow-ups',
    icon: 'PhoneCall',
    section: 'Activities',
    sortOrder: 50,
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'meetings',
    label: 'Meetings',
    route: '/meetings',
    icon: 'CalendarDays',
    section: 'Activities',
    sortOrder: 60,
    actions: ['view', 'create', 'edit', 'delete'],
  },
  {
    key: 'quotations',
    label: 'Quotations',
    route: '/quotations',
    icon: 'FileText',
    section: 'Sales',
    sortOrder: 70,
    actions: ['view', 'create', 'edit', 'delete', 'export'],
  },
  {
    key: 'bugs',
    label: 'Bugs & Issues',
    route: '/bugs',
    icon: 'Bug',
    section: 'Support & QA',
    sortOrder: 75,
    actions: ['view', 'create', 'edit', 'delete', 'assign', 'resolve', 'verify', 'comment'],
  },
  {
    key: 'sales_team',
    label: 'Sales Team',
    route: '/sales-team',
    icon: 'UsersRound',
    section: 'Management',
    sortOrder: 80,
    actions: ['view'],
  },
  {
    key: 'reports',
    label: 'Reports',
    route: '/reports',
    icon: 'BarChart3',
    section: 'Management',
    sortOrder: 90,
    actions: ['view', 'export'],
  },
  {
    key: 'users',
    label: 'Users & Access',
    route: '/users',
    icon: 'ShieldCheck',
    section: 'Administration',
    sortOrder: 100,
    actions: ['view', 'create', 'edit', 'delete'],
  },
];

const ROLE_PERMISSION_TEMPLATES: Record<string, string[] | '*'> = {
  super_admin: '*',
  manager: [
    'dashboard.view',
    'projects.view',
    'leads.view',
    'leads.create',
    'leads.edit',
    'leads.delete',
    'leads.assign',
    'leads.convert',
    'customers.view',
    'customers.create',
    'customers.edit',
    'deals.view',
    'deals.create',
    'deals.edit',
    'deals.delete',
    'deals.assign',
    'follow_ups.view',
    'follow_ups.create',
    'follow_ups.edit',
    'follow_ups.delete',
    'meetings.view',
    'meetings.create',
    'meetings.edit',
    'meetings.delete',
    'quotations.view',
    'quotations.create',
    'quotations.edit',
    'quotations.export',
    'bugs.view',
    'bugs.create',
    'bugs.edit',
    'bugs.assign',
    'bugs.resolve',
    'bugs.verify',
    'bugs.comment',
    'sales_team.view',
    'reports.view',
    'reports.export',
  ],
  sales_exec: [
    'dashboard.view',
    'projects.view',
    'leads.view',
    'leads.create',
    'leads.edit',
    'leads.convert',
    'customers.view',
    'deals.view',
    'deals.create',
    'deals.edit',
    'follow_ups.view',
    'follow_ups.create',
    'follow_ups.edit',
    'meetings.view',
    'meetings.create',
    'meetings.edit',
    'quotations.view',
    'quotations.create',
    'quotations.edit',
    'quotations.export',
    'bugs.view',
    'bugs.create',
    'bugs.comment',
  ],
  presales: [
    'dashboard.view',
    'projects.view',
    'leads.view',
    'leads.create',
    'leads.edit',
    'follow_ups.view',
    'follow_ups.create',
    'follow_ups.edit',
    'meetings.view',
    'meetings.create',
  ],
  support: [
    'dashboard.view',
    'projects.view',
    'customers.view',
    'follow_ups.view',
    'follow_ups.create',
    'follow_ups.edit',
    'meetings.view',
    'meetings.create',
    'bugs.view',
    'bugs.create',
    'bugs.comment',
  ],
  developer: [
    'dashboard.view',
    'projects.view',
    'customers.view',
    'bugs.view',
    'bugs.edit',
    'bugs.resolve',
    'bugs.comment',
  ],
  qa_tester: [
    'dashboard.view',
    'projects.view',
    'bugs.view',
    'bugs.create',
    'bugs.edit',
    'bugs.verify',
    'bugs.comment',
  ],
};

function actionLabel(moduleLabel: string, action: string): string {
  const clean = action.replace(/_/g, ' ');
  const verb = clean.charAt(0).toUpperCase() + clean.slice(1);
  return `${verb} ${moduleLabel}`;
}

export async function seedCore(
  conn: PoolConnection,
  options: { requireSuperAdminEnv?: boolean } = {},
): Promise<{
  roleMap: Map<string, number>;
  superAdminId: number | null;
}> {
  for (const role of ROLES) {
    await conn.query(
      `INSERT INTO roles (slug, name, description, is_system)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         name = VALUES(name),
         description = VALUES(description),
         is_system = VALUES(is_system)`,
      [role.slug, role.name, role.description, role.isSystem],
    );
  }

  for (const mod of MODULES) {
    await conn.query(
      `INSERT INTO modules (\`key\`, label, route, icon, section, sort_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE
         label = VALUES(label),
         route = VALUES(route),
         icon = VALUES(icon),
         section = VALUES(section),
         sort_order = VALUES(sort_order),
         is_active = VALUES(is_active)`,
      [mod.key, mod.label, mod.route, mod.icon, mod.section, mod.sortOrder],
    );

    for (const action of mod.actions) {
      const code = `${mod.key}.${action}`;
      await conn.query(
        `INSERT INTO permissions (module_key, action, code, description)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           module_key = VALUES(module_key),
           action = VALUES(action),
           description = VALUES(description)`,
        [mod.key, action, code, actionLabel(mod.label, action)],
      );
    }
  }

  const [roleRows] = await conn.query<RoleRow[]>('SELECT id, slug FROM roles');
  const roleMap = new Map<string, number>(
    roleRows.map((r) => [r.slug, Number(r.id)]),
  );

  const [permRows] = await conn.query<PermRow[]>(
    'SELECT id, code FROM permissions',
  );
  const permMap = new Map<string, number>(
    permRows.map((p) => [p.code, Number(p.id)]),
  );

  for (const [roleSlug, codes] of Object.entries(ROLE_PERMISSION_TEMPLATES)) {
    const roleId = roleMap.get(roleSlug);
    if (!roleId) continue;

    const targetCodes = codes === '*' ? Array.from(permMap.keys()) : codes;
    for (const code of targetCodes) {
      const permId = permMap.get(code);
      if (!permId) continue;
      await conn.query(
        'INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)',
        [roleId, permId],
      );
    }
  }

  const adminEmail = env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = env.SUPER_ADMIN_PASSWORD;
  const superAdminRoleId = roleMap.get('super_admin');

  if (!superAdminRoleId) {
    throw new Error('super_admin role missing after seed');
  }

  if (!adminEmail || !adminPassword) {
    if (options.requireSuperAdminEnv) {
      throw new Error(
        'SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD must be set in .env before running seed',
      );
    }
    return { roleMap, superAdminId: null };
  }

  const [existingAdmin] = await conn.query<IdRow[]>(
    'SELECT id FROM users WHERE email = ?',
    [adminEmail],
  );

  let superAdminId: number;

  if (existingAdmin[0]) {
    superAdminId = Number(existingAdmin[0].id);
    await conn.query(
      `UPDATE users
       SET role_id = ?, data_scope = 'all', is_active = 1
       WHERE id = ?`,
      [superAdminRoleId, superAdminId],
    );
  } else {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    const [result] = await conn.query(
      `INSERT INTO users (full_name, email, password_hash, role_id, data_scope, is_active)
       VALUES (?, ?, ?, ?, 'all', 1)`,
      [env.SUPER_ADMIN_NAME, adminEmail, passwordHash, superAdminRoleId],
    );
    superAdminId = Number((result as { insertId: number }).insertId);
    console.log(`[Schema] Created initial Super Admin: ${adminEmail} (id=${superAdminId})`);
  }

  return { roleMap, superAdminId };
}
