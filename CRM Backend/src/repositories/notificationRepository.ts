import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/database.js';

export interface NotificationRow extends RowDataPacket {
  id: number;
  user_id: number;
  type: string;
  title: string;
  message: string;
  entity_type: string | null;
  entity_id: number | null;
  is_read: number;
  created_at: Date | string;
}

interface CountRow extends RowDataPacket {
  cnt: number;
}

export interface NotificationDTO {
  id: number;
  userId: number;
  type: string;
  title: string;
  message: string;
  entityType: string | null;
  entityId: number | null;
  isRead: boolean;
  createdAt: string;
}

function mapNotification(row: NotificationRow): NotificationDTO {
  return {
    id: Number(row.id),
    userId: Number(row.user_id),
    type: row.type,
    title: row.title,
    message: row.message,
    entityType: row.entity_type,
    entityId: row.entity_id !== null ? Number(row.entity_id) : null,
    isRead: Number(row.is_read) === 1,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString(),
  };
}

export async function insertNotification(
  input: {
    userId: number;
    type: string;
    title: string;
    message: string;
    entityType?: string;
    entityId?: number;
  },
  executor: PoolConnection | typeof pool = pool,
): Promise<NotificationDTO> {
  const [result] = await executor.query<ResultSetHeader>(
    `INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.userId,
      input.type,
      input.title,
      input.message,
      input.entityType ?? null,
      input.entityId ?? null,
    ],
  );

  return {
    id: Number(result.insertId),
    userId: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
}

export async function listUserNotifications(
  userId: number,
  page: number,
  limit: number,
): Promise<{
  items: NotificationDTO[];
  unreadCount: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore: boolean;
  };
}> {
  const offset = (page - 1) * limit;

  const [[countRows], [unreadRows], [rows]] = await Promise.all([
    pool.query<CountRow[]>(
      'SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ?',
      [userId],
    ),
    pool.query<CountRow[]>(
      'SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0',
      [userId],
    ),
    pool.query<NotificationRow[]>(
      `SELECT id, user_id, type, title, message, entity_type, entity_id, is_read, created_at
       FROM notifications
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
      [userId, limit, offset],
    ),
  ]);

  const total = Number(countRows[0]?.cnt ?? 0);
  const unreadCount = Number(unreadRows[0]?.cnt ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    items: rows.map(mapNotification),
    unreadCount,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasMore: page < totalPages,
    },
  };
}

export async function markNotificationRead(
  userId: number,
  notificationId: number,
): Promise<boolean> {
  const [res] = await pool.query<ResultSetHeader>(
    `UPDATE notifications
     SET is_read = 1
     WHERE id = ? AND user_id = ?`,
    [notificationId, userId],
  );
  return res.affectedRows > 0;
}

export async function markAllNotificationsRead(userId: number): Promise<number> {
  const [res] = await pool.query<ResultSetHeader>(
    `UPDATE notifications
     SET is_read = 1
     WHERE user_id = ? AND is_read = 0`,
    [userId],
  );
  return res.affectedRows;
}
