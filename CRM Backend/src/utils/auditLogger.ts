import type { PoolConnection } from 'mysql2/promise';
import { pool } from '../config/database.js';

export interface AuditLogInput {
  actorId: number | null;
  entityType: string;
  entityId?: number | null;
  action: string;
  oldValue?: unknown;
  newValue?: unknown;
}

export async function writeAuditLog(
  input: AuditLogInput,
  connection?: PoolConnection,
): Promise<void> {
  const executor = connection ?? pool;
  await executor.query(
    `INSERT INTO audit_logs (actor_id, entity_type, entity_id, action, old_value, new_value)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.actorId,
      input.entityType,
      input.entityId ?? null,
      input.action,
      input.oldValue !== undefined ? JSON.stringify(input.oldValue) : null,
      input.newValue !== undefined ? JSON.stringify(input.newValue) : null,
    ],
  );
}
