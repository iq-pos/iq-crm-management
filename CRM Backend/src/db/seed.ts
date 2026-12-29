import { closeDatabase, pool } from '../config/database.js';
import { runMigrations } from './ensureSchema.js';
import { seedCore } from './seedCore.js';

/**
 * Seeds ONLY required RBAC system metadata (roles, modules, permissions,
 * role permission templates) and the initial Super Admin account from `.env`.
 * No dummy or demo CRM records are seeded.
 */
async function main(): Promise<void> {
  await runMigrations();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await seedCore(conn, { requireSuperAdminEnv: true });
    await conn.commit();
    console.log('[Seed] Core RBAC metadata and Super Admin ensured.');
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await closeDatabase();
  }
}

main().catch((err) => {
  console.error('[Seed] Failed:', err);
  process.exit(1);
});
