import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';
import { env } from '../config/env.js';
import { seedCore } from './seedCore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface MigrationRow extends RowDataPacket {
  filename: string;
}

function resolveMigrationsDir(): string {
  const localDir = path.join(__dirname, 'migrations');
  if (existsSync(localDir)) return localDir;

  // When running compiled `node dist/server.js`, tsc doesn't copy `.sql` assets.
  const srcFallback = path.resolve(process.cwd(), 'src', 'db', 'migrations');
  if (existsSync(srcFallback)) return srcFallback;

  throw new Error(
    `Migrations directory not found. Checked "${localDir}" and "${srcFallback}".`,
  );
}

function assertSafeDatabaseName(dbName: string): string {
  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error(`Unsafe DB_NAME identifier: "${dbName}"`);
  }
  return dbName;
}

export async function runMigrations(): Promise<number> {
  const safeDbName = assertSafeDatabaseName(env.DB_NAME);

  // Step 1: Create the database itself if it does not exist yet.
  const adminConn = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    multipleStatements: true,
    timezone: 'Z',
  });

  let appliedCount = 0;

  try {
    await adminConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${safeDbName}\`
       CHARACTER SET utf8mb4
       COLLATE utf8mb4_unicode_ci`,
    );
    await adminConn.changeUser({ database: safeDbName });

    // Step 2: Ensure migration tracking table exists.
    await adminConn.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        filename VARCHAR(255) NOT NULL,
        applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_schema_migrations_filename (filename)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    const [appliedRows] = await adminConn.query<MigrationRow[]>(
      'SELECT filename FROM schema_migrations',
    );
    const appliedSet = new Set(appliedRows.map((row) => row.filename));

    // Step 3: Apply any pending `.sql` migrations in deterministic filename order.
    const migrationsDir = resolveMigrationsDir();
    const entries = await readdir(migrationsDir);
    const sqlFiles = entries.filter((f) => f.endsWith('.sql')).sort();

    for (const filename of sqlFiles) {
      if (appliedSet.has(filename)) {
        continue;
      }

      const fullPath = path.join(migrationsDir, filename);
      const sql = await readFile(fullPath, 'utf8');

      console.log(`[Schema] Applying migration: ${filename}`);
      await adminConn.query(sql);
      await adminConn.query(
        'INSERT INTO schema_migrations (filename) VALUES (?)',
        [filename],
      );
      appliedCount += 1;
      console.log(`[Schema] Applied migration: ${filename}`);
    }
  } finally {
    await adminConn.end();
  }

  return appliedCount;
}

/**
 * Automatic startup initializer called by `src/server.ts`.
 * 1. Creates the database if missing.
 * 2. Applies any pending SQL migration files (`001_init.sql`, `002_attachments.sql`, ...).
 * 3. Idempotently seeds core RBAC rows (roles, modules, permissions, templates, Super Admin).
 */
export async function ensureSchema(): Promise<{
  appliedMigrations: number;
}> {
  const appliedMigrations = await runMigrations();

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await seedCore(conn, { requireSuperAdminEnv: false });
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  console.log(
    appliedMigrations > 0
      ? `[Schema] Ready (${appliedMigrations} new migration(s) applied + core RBAC ensured).`
      : '[Schema] Ready (all migrations already applied + core RBAC ensured).',
  );

  return { appliedMigrations };
}
