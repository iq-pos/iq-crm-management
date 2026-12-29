import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';

type DbExecutor = PoolConnection | typeof pool;

export interface RefreshTokenRow extends RowDataPacket {
  id: number;
  user_id: number;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
}

export async function storeRefreshToken(
  userId: number,
  tokenHash: string,
  expiresAt: Date,
  executor: DbExecutor = pool,
): Promise<void> {
  await executor.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES (?, ?, ?)`,
    [userId, tokenHash, expiresAt],
  );
}

export async function findActiveRefreshToken(
  tokenHash: string,
  executor: DbExecutor = pool,
): Promise<RefreshTokenRow | null> {
  const [rows] = await executor.query<RefreshTokenRow[]>(
    `SELECT id, user_id, token_hash, expires_at, revoked_at
     FROM refresh_tokens
     WHERE token_hash = ?
       AND revoked_at IS NULL
       AND expires_at > UTC_TIMESTAMP()
     LIMIT 1`,
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function revokeRefreshTokenByHash(
  tokenHash: string,
  executor: DbExecutor = pool,
): Promise<void> {
  await executor.query(
    `UPDATE refresh_tokens
     SET revoked_at = UTC_TIMESTAMP()
     WHERE token_hash = ? AND revoked_at IS NULL`,
    [tokenHash],
  );
}

export async function revokeAllUserRefreshTokens(
  userId: number,
  executor: DbExecutor = pool,
): Promise<void> {
  await executor.query(
    `UPDATE refresh_tokens
     SET revoked_at = UTC_TIMESTAMP()
     WHERE user_id = ? AND revoked_at IS NULL`,
    [userId],
  );
}

export async function updateLastLogin(
  userId: number,
  executor: DbExecutor = pool,
): Promise<void> {
  await executor.query(
    `UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?`,
    [userId],
  );
}

export async function updateUserPasswordAndBumpVersion(
  userId: number,
  passwordHash: string,
  executor: DbExecutor = pool,
): Promise<void> {
  await executor.query(
    `UPDATE users
     SET password_hash = ?, token_version = token_version + 1
     WHERE id = ?`,
    [passwordHash, userId],
  );
}
