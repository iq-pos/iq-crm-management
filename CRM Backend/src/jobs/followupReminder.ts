import type { RowDataPacket } from 'mysql2/promise';
import cron, { type ScheduledTask } from 'node-cron';
import { pool } from '../config/database.js';
import {
  insertNotification,
  type NotificationDTO,
} from '../repositories/notificationRepository.js';
import { sendFollowUpReminderEmail } from '../services/emailService.js';
import { emitNotification } from '../sockets/notificationSocket.js';

interface DueFollowUpRow extends RowDataPacket {
  id: number;
  type: string;
  due_at: Date | string;
  notes: string | null;
  assigned_to: number | null;
  assignee_email: string | null;
  assignee_name: string | null;
  lead_name: string | null;
  customer_name: string | null;
}

/**
 * Atomically selects due pending follow-ups (`reminder_sent = 0`), flips
 * `reminder_sent = 1` inside a transaction (`FOR UPDATE`) to prevent duplicate
 * reminders across overlapping ticks, creates `notifications`, and emits over
 * Socket.IO strictly after commit.
 */
export async function processDueFollowUpReminders(): Promise<number> {
  const conn = await pool.getConnection();
  const pendingEmits: Array<{
    userId: number;
    payload: NotificationDTO;
    email?: { to: string; fullName: string; targetName: string; channel: string; notes: string | null };
  }> = [];

  try {
    await conn.beginTransaction();

    const [rows] = await conn.query<DueFollowUpRow[]>(
      `SELECT f.id, f.type, f.due_at, f.notes, f.assigned_to,
              u.email AS assignee_email,
              u.full_name AS assignee_name,
              l.business_name AS lead_name,
              c.business_name AS customer_name
       FROM follow_ups f
       LEFT JOIN users u ON u.id = f.assigned_to
       LEFT JOIN leads l ON l.id = f.lead_id
       LEFT JOIN customers c ON c.id = f.customer_id
       WHERE f.status = 'pending'
         AND f.reminder_sent = 0
         AND f.due_at <= UTC_TIMESTAMP()
         AND f.assigned_to IS NOT NULL
       ORDER BY f.due_at ASC
       LIMIT 100
       FOR UPDATE`,
    );

    if (rows.length === 0) {
      await conn.commit();
      return 0;
    }

    for (const row of rows) {
      const followUpId = Number(row.id);
      const assigneeId = Number(row.assigned_to);
      const targetName = row.lead_name ?? row.customer_name ?? 'your task';

      await conn.query(
        'UPDATE follow_ups SET reminder_sent = 1 WHERE id = ?',
        [followUpId],
      );

      const notif = await insertNotification(
        {
          userId: assigneeId,
          type: 'follow_up_due',
          title: 'Follow-up Reminder Due',
          message: `Your ${row.type} follow-up for "${targetName}" is due now.`,
          entityType: 'follow_up',
          entityId: followUpId,
        },
        conn,
      );

      pendingEmits.push({
        userId: assigneeId,
        payload: notif,
        ...(row.assignee_email && row.assignee_name
          ? {
              email: {
                to: row.assignee_email,
                fullName: row.assignee_name,
                targetName,
                channel: row.type,
                notes: row.notes,
              },
            }
          : {}),
      });
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  for (const item of pendingEmits) {
    emitNotification(item.userId, item.payload);
    if (item.email) {
      void sendFollowUpReminderEmail(item.email).catch((err) => {
        console.error('[Email] Follow-up reminder email failed:', err);
      });
    }
  }

  return pendingEmits.length;
}

let reminderTask: ScheduledTask | null = null;

export function startFollowUpReminderJob(): void {
  if (reminderTask) return;

  reminderTask = cron.schedule('*/5 * * * *', () => {
    void processDueFollowUpReminders()
      .then((count) => {
        if (count > 0) {
          console.log(`[Cron] Dispatched ${count} follow-up reminder notification(s).`);
        }
      })
      .catch((err) => {
        console.error('[Cron] Follow-up reminder job error:', err);
      });
  });

  console.log('[Cron] Follow-up reminder job scheduled (every 5 minutes).');
}

export function stopFollowUpReminderJob(): void {
  if (reminderTask) {
    reminderTask.stop();
    reminderTask = null;
  }
}
