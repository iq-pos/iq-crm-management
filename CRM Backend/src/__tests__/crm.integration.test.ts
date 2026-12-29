import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../app.js';
import { pingDatabase, pool } from '../config/database.js';
import { env } from '../config/env.js';
import { ensureSchema } from '../db/ensureSchema.js';
import { processDueFollowUpReminders } from '../jobs/followupReminder.js';

/**
 * Full database-backed integration test suite for Multi-Project Sales & Bug CRM.
 * Runs automatically when MySQL/MariaDB is reachable and migrated/seeded.
 * Set REQUIRE_DB_TESTS=1 in CI to fail instead of skipping when DB is offline.
 */
let dbAvailable = false;

try {
  await pingDatabase();
  dbAvailable = true;
} catch {
  if (process.env.REQUIRE_DB_TESTS === '1') {
    throw new Error('Database unreachable and REQUIRE_DB_TESTS=1 is set.');
  }
  console.warn(
    '[Vitest] Skipping DB integration tests because MySQL/MariaDB is unreachable.',
  );
}

const describeDb = dbAvailable ? describe : describe.skip;

describeDb('Multi-Project Sales & Bug CRM — Full DB Integration & RBAC Suite', () => {
  const createdUserIds: number[] = [];
  const createdProjectIds: number[] = [];
  const createdLeadIds: number[] = [];
  const createdCustomerIds: number[] = [];
  const createdBugIds: number[] = [];

  let adminAccessToken = '';
  let adminUserId = 0;
  let adminRefreshCookie = '';

  let projectAId = 0;
  let projectBId = 0;
  let projectACode = '';
  let projectBCode = '';

  let restrictedUserId = 0;
  let restrictedAccessToken = '';
  let restrictedEmail = '';

  let adminLeadAId = 0;
  let restrictedLeadAId = 0;
  let adminLeadBId = 0;
  let bugA1Id = 0;
  let bugB1Id = 0;

  let salesExecRoleId = 0;
  let developerRoleId = 0;

  beforeAll(async () => {
    await ensureSchema();

    const email = env.SUPER_ADMIN_EMAIL;
    const password = env.SUPER_ADMIN_PASSWORD;
    if (!email || !password) {
      throw new Error('SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD must be set.');
    }

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password });

    expect(res.status).toBe(200);
    adminAccessToken = res.body.data.accessToken;
    adminUserId = res.body.data.user.id;
    const setCookie = res.headers['set-cookie'];
    adminRefreshCookie = Array.isArray(setCookie) ? setCookie[0] ?? '' : '';

    const rolesRes = await request(app)
      .get('/api/roles')
      .set('Authorization', `Bearer ${adminAccessToken}`);
    expect(rolesRes.status).toBe(200);
    salesExecRoleId = rolesRes.body.data.find((r: { slug: string }) => r.slug === 'sales_exec').id;
    developerRoleId = rolesRes.body.data.find((r: { slug: string }) => r.slug === 'developer').id;
  });

  afterAll(async () => {
    // Clean up strictly test records created during this run.
    for (const bid of createdBugIds) {
      await pool.query('DELETE FROM bugs WHERE id = ?', [bid]);
    }
    for (const cid of createdCustomerIds) {
      await pool.query('DELETE FROM deals WHERE customer_id = ?', [cid]);
      await pool.query(
        'UPDATE leads SET converted_customer_id = NULL WHERE converted_customer_id = ?',
        [cid],
      );
      await pool.query('DELETE FROM customers WHERE id = ?', [cid]);
    }
    for (const lid of createdLeadIds) {
      await pool.query('DELETE FROM follow_ups WHERE lead_id = ?', [lid]);
      await pool.query('DELETE FROM leads WHERE id = ?', [lid]);
    }
    for (const pid of createdProjectIds) {
      await pool.query('DELETE FROM project_user_permissions WHERE project_id = ?', [pid]);
      await pool.query('DELETE FROM project_users WHERE project_id = ?', [pid]);
      await pool.query('DELETE FROM projects WHERE id = ?', [pid]);
    }
    for (const uid of createdUserIds) {
      await pool.query('DELETE FROM notifications WHERE user_id = ?', [uid]);
      await pool.query('DELETE FROM users WHERE id = ?', [uid]);
    }
  });

  it('rejects invalid login credentials with 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: env.SUPER_ADMIN_EMAIL, password: 'WrongPassword!1' });
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('rotates refresh tokens and revokes the old refresh token', async () => {
    const res1 = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [adminRefreshCookie]);
    expect(res1.status).toBe(200);
    const nextCookies = res1.headers['set-cookie'];
    const rotatedCookie = Array.isArray(nextCookies) ? nextCookies[0] ?? '' : '';

    const reuse = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [adminRefreshCookie]);
    expect(reuse.status).toBe(401);

    adminAccessToken = res1.body.data.accessToken;
    adminRefreshCookie = rotatedCookie;
  });

  it('gives Super Admin all 12 sidebar modules and access to RBAC APIs', async () => {
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${adminAccessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.isSuperAdmin).toBe(true);
    expect(me.body.data.sidebarModules).toHaveLength(12);

    const users = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${adminAccessToken}`);
    expect(users.status).toBe(200);
  });

  it('blocks deactivating the current / last active Super Admin', async () => {
    const res = await request(app)
      .patch(`/api/users/${adminUserId}/status`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({ isActive: false });
    expect(res.status).toBe(400);
    expect(['CANNOT_DEACTIVATE_SELF', 'LAST_SUPER_ADMIN']).toContain(res.body.code);
  });

  it('creates two projects (Project A & Project B) as Super Admin', async () => {
    const suffix = String(Date.now()).slice(-4);
    projectACode = `QA${suffix}A`;
    projectBCode = `QA${suffix}B`;

    const resA = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        code: projectACode,
        name: `QA Alpha POS ${suffix}`,
        category: 'pos',
        status: 'active',
        basePrice: 25000,
        color: '#4f46e5',
      });
    expect(resA.status).toBe(201);
    projectAId = resA.body.data.id;
    createdProjectIds.push(projectAId);

    const resB = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        code: projectBCode,
        name: `QA Beta Cloud ${suffix}`,
        category: 'saas',
        status: 'active',
        basePrice: 40000,
        color: '#10b981',
      });
    expect(resB.status).toBe(201);
    projectBId = resB.body.data.id;
    createdProjectIds.push(projectBId);
  });

  it('creates restricted User B with 0 global perms, then grants access via Project A only', async () => {
    restrictedEmail = `qa.restricted.${Date.now()}@iqposcrm.local`;
    // Omit `permissions` intentionally: non-Super-Admin must start with 0 permissions & 0 projects.
    const createRes = await request(app)
      .post('/api/users')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        fullName: 'QA Restricted User',
        email: restrictedEmail,
        password: 'TestUser@123',
        roleId: salesExecRoleId,
        dataScope: 'own',
        isActive: true,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.effectivePermissions).toEqual([]);
    expect(createRes.body.data.sidebarModules).toEqual([]);
    restrictedUserId = createRes.body.data.id;
    createdUserIds.push(restrictedUserId);

    // Before project assignment, User B gets 0 assigned projects & 403 on CRM APIs
    const loginBefore = await request(app)
      .post('/api/auth/login')
      .send({ email: restrictedEmail, password: 'TestUser@123' });
    expect(loginBefore.status).toBe(200);
    expect(loginBefore.body.data.assignedProjects).toEqual([]);
    expect(loginBefore.body.data.sidebarModules).toEqual([]);
    const blockedLeads = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${loginBefore.body.data.accessToken}`);
    expect(blockedLeads.status).toBe(403);

    // Assign User B only to Project A with custom permissions (NO bugs.resolve, NO bugs.verify)
    const assignRes = await request(app)
      .post(`/api/projects/${projectAId}/members`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        userId: restrictedUserId,
        projectRoleId: salesExecRoleId,
        projectDataScope: 'own',
        isActive: true,
        permissions: [
          'leads.view',
          'leads.create',
          'follow_ups.view',
          'bugs.view',
          'bugs.create',
          'bugs.comment',
        ],
      });
    expect(assignRes.status).toBe(201);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: restrictedEmail, password: 'TestUser@123' });
    expect(loginRes.status).toBe(200);
    restrictedAccessToken = loginRes.body.data.accessToken;

    const assignedIds = loginRes.body.data.assignedProjects.map((p: { id: number }) => p.id);
    expect(assignedIds).toEqual([projectAId]);

    const projectsList = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${restrictedAccessToken}`);
    expect(projectsList.status).toBe(200);
    expect(projectsList.body.data.map((p: { id: number }) => p.id)).toEqual([projectAId]);
  });

  it('blocks User B from accessing Project B (403 PROJECT_ACCESS_DENIED) and unauthorized modules', async () => {
    const crossProj = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${restrictedAccessToken}`)
      .set('X-Project-Id', String(projectBId));
    expect(crossProj.status).toBe(403);
    expect(crossProj.body.code).toBe('PROJECT_ACCESS_DENIED');

    for (const url of ['/api/users', '/api/customers', '/api/deals', '/api/reports/export?type=leads']) {
      const res = await request(app)
        .get(url)
        .set('Authorization', `Bearer ${restrictedAccessToken}`)
        .set('X-Project-Id', String(projectAId));
      expect(res.status, url).toBe(403);
    }
  });

  it('isolates leads by BOTH project_id AND own data scope', async () => {
    const adminLeadA = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .set('X-Project-Id', String(projectAId))
      .send({
        businessName: 'QA Admin Store A',
        storeType: 'retail',
        outletCount: 1,
        contactName: 'Admin Contact',
        phone: '9999900001',
        source: 'website',
        status: 'new',
        priority: 'high',
        estimatedValue: 50000,
        assignedTo: adminUserId,
      });
    expect(adminLeadA.status).toBe(201);
    adminLeadAId = adminLeadA.body.data.id;
    createdLeadIds.push(adminLeadAId);

    const adminLeadB = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .set('X-Project-Id', String(projectBId))
      .send({
        businessName: 'QA Admin Store B',
        storeType: 'other',
        outletCount: 1,
        contactName: 'Admin B',
        phone: '9999900003',
        source: 'referral',
        status: 'new',
        priority: 'medium',
        estimatedValue: 30000,
        assignedTo: adminUserId,
      });
    expect(adminLeadB.status).toBe(201);
    adminLeadBId = adminLeadB.body.data.id;
    createdLeadIds.push(adminLeadBId);

    const bLeadA = await request(app)
      .post('/api/leads')
      .set('Authorization', `Bearer ${restrictedAccessToken}`)
      .set('X-Project-Id', String(projectAId))
      .send({
        businessName: 'QA User B Own Store A',
        storeType: 'restaurant',
        outletCount: 2,
        contactName: 'B Contact',
        phone: '9999900002',
        source: 'referral',
        status: 'qualified',
        priority: 'medium',
        estimatedValue: 80000,
      });
    expect(bLeadA.status).toBe(201);
    restrictedLeadAId = bLeadA.body.data.id;
    createdLeadIds.push(restrictedLeadAId);

    // User B cannot fetch Admin's lead in Project A (own scope) OR in Project B (cross-project)
    const fetchOtherA = await request(app)
      .get(`/api/leads/${adminLeadAId}`)
      .set('Authorization', `Bearer ${restrictedAccessToken}`)
      .set('X-Project-Id', String(projectAId));
    expect(fetchOtherA.status).toBe(404);

    const fetchOtherB = await request(app)
      .get(`/api/leads/${adminLeadBId}`)
      .set('Authorization', `Bearer ${restrictedAccessToken}`)
      .set('X-Project-Id', String(projectAId));
    expect(fetchOtherB.status).toBe(404);
  });

  it('generates unique project-prefixed bug codes and enforces strict Dev/QA status permissions', async () => {
    const bugA = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${restrictedAccessToken}`)
      .set('X-Project-Id', String(projectAId))
      .send({
        title: 'Printer cuts footer on Bluetooth reconnect',
        severity: 'critical',
        priority: 'p1',
        environment: 'production',
        moduleArea: 'Printing',
      });
    expect(bugA.status).toBe(201);
    expect(bugA.body.data.bugCode).toBe(`${projectACode}-BUG-0001`);
    bugA1Id = bugA.body.data.id;
    createdBugIds.push(bugA1Id);

    const bugB = await request(app)
      .post('/api/bugs')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .set('X-Project-Id', String(projectBId))
      .send({
        title: 'Beta dashboard filter glitch',
        severity: 'low',
        priority: 'p4',
        environment: 'staging',
      });
    expect(bugB.status).toBe(201);
    expect(bugB.body.data.bugCode).toBe(`${projectBCode}-BUG-0001`);
    bugB1Id = bugB.body.data.id;
    createdBugIds.push(bugB1Id);

    // Cross-project bug read returns 404
    const crossRead = await request(app)
      .get(`/api/bugs/${bugB1Id}`)
      .set('Authorization', `Bearer ${restrictedAccessToken}`)
      .set('X-Project-Id', String(projectAId));
    expect(crossRead.status).toBe(404);

    // User B lacks bugs.resolve & bugs.verify in Project A
    const tryResolve = await request(app)
      .patch(`/api/bugs/${bugA1Id}/status`)
      .set('Authorization', `Bearer ${restrictedAccessToken}`)
      .set('X-Project-Id', String(projectAId))
      .send({ status: 'resolved' });
    expect(tryResolve.status).toBe(403);

    const tryClose = await request(app)
      .patch(`/api/bugs/${bugA1Id}/status`)
      .set('Authorization', `Bearer ${restrictedAccessToken}`)
      .set('X-Project-Id', String(projectAId))
      .send({ status: 'closed' });
    expect(tryClose.status).toBe(403);

    // Assign User B to Project B as Developer -> gains bugs.resolve on Project B only!
    const assignDevB = await request(app)
      .post(`/api/projects/${projectBId}/members`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        userId: restrictedUserId,
        projectRoleId: developerRoleId,
        projectDataScope: 'all',
        isActive: true,
      });
    expect(assignDevB.status).toBe(201);

    const resolveInB = await request(app)
      .patch(`/api/bugs/${bugB1Id}/status`)
      .set('Authorization', `Bearer ${restrictedAccessToken}`)
      .set('X-Project-Id', String(projectBId))
      .send({ status: 'resolved' });
    expect(resolveInB.status).toBe(200);
    expect(resolveInB.body.data.status).toBe('resolved');

    // Developer still cannot close/verify in Project B without bugs.verify
    const closeInB = await request(app)
      .patch(`/api/bugs/${bugB1Id}/status`)
      .set('Authorization', `Bearer ${restrictedAccessToken}`)
      .set('X-Project-Id', String(projectBId))
      .send({ status: 'closed' });
    expect(closeInB.status).toBe(403);
  });

  it('converts lead to customer transactionally and returns 409 on double convert', async () => {
    const first = await request(app)
      .post(`/api/leads/${adminLeadAId}/convert`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .set('X-Project-Id', String(projectAId))
      .send({ posPlan: 'IQ POS Pro', createDeal: true });
    expect(first.status).toBe(201);
    const customerId = first.body.data.customerId as number;
    createdCustomerIds.push(customerId);

    const second = await request(app)
      .post(`/api/leads/${adminLeadAId}/convert`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .set('X-Project-Id', String(projectAId))
      .send({ posPlan: 'IQ POS Pro', createDeal: true });
    expect(second.status).toBe(409);
    expect(second.body.code).toBe('ALREADY_CONVERTED');
  });

  it('classifies future +1h UTC follow-up as Today/Upcoming, never Overdue', async () => {
    const futureIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const createFu = await request(app)
      .post('/api/follow-ups')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .set('X-Project-Id', String(projectAId))
      .send({
        leadId: adminLeadAId,
        type: 'call',
        dueAt: futureIso,
        notes: 'QA UTC timing check',
      });
    expect(createFu.status).toBe(201);

    const overdueRes = await request(app)
      .get('/api/follow-ups?tab=overdue')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .set('X-Project-Id', String(projectAId));
    expect(overdueRes.status).toBe(200);
    const overdueIds = overdueRes.body.data.items.map((f: { id: number }) => f.id);
    expect(overdueIds).not.toContain(createFu.body.data.id);
  });

  it('revokes permissions immediately by bumping token_version', async () => {
    const updateRes = await request(app)
      .put(`/api/users/${restrictedUserId}/permissions`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({ permissions: ['leads.view', 'follow_ups.view', 'deals.view'] });
    expect(updateRes.status).toBe(200);

    const staleAttempt = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${restrictedAccessToken}`)
      .set('X-Project-Id', String(projectAId));
    expect(staleAttempt.status).toBe(401);
    expect(staleAttempt.body.code).toBe('TOKEN_STALE');
  });

  it('dispatches due follow-up reminder exactly once via cron processor using UTC_TIMESTAMP()', async () => {
    await pool.query(
      `INSERT INTO follow_ups (project_id, lead_id, type, due_at, status, notes, reminder_sent, assigned_to, created_by)
       VALUES (?, ?, 'call', DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 MINUTE), 'pending', 'QA due reminder', 0, ?, ?)`,
      [projectAId, adminLeadAId, adminUserId, adminUserId],
    );

    const firstCount = await processDueFollowUpReminders();
    expect(firstCount).toBeGreaterThanOrEqual(1);

    const secondCount = await processDueFollowUpReminders();
    expect(secondCount).toBe(0);
  });

  it('revokes refresh cookie on logout', async () => {
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', [adminRefreshCookie]);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [adminRefreshCookie]);
    expect(afterLogout.status).toBe(401);
  });
});
