import { createServer } from 'node:http';
import app from './app.js';
import { closeDatabase, pingDatabase } from './config/database.js';
import { env } from './config/env.js';
import { ensureSchema } from './db/ensureSchema.js';
import {
  startFollowUpReminderJob,
  stopFollowUpReminderJob,
} from './jobs/followupReminder.js';
import { initSocketServer } from './sockets/notificationSocket.js';

const server = createServer(app);
initSocketServer(server);

async function start(): Promise<void> {
  try {
    await ensureSchema();
    await pingDatabase();
    console.log(`[DB] Connected to ${env.DB_NAME} at ${env.DB_HOST}:${env.DB_PORT}`);
  } catch (err) {
    console.error('[DB] Automatic schema/connection setup failed:', err);
    console.error(
      '[DB] Server will still start, but API calls requiring MySQL/MariaDB will fail until the database is running and reachable.',
    );
  }

  if (env.NODE_ENV !== 'test') {
    startFollowUpReminderJob();
  }

  server.listen(env.PORT, () => {
    console.log(`[Server] Listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });
}

let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[Server] Received ${signal}, shutting down gracefully...`);
  stopFollowUpReminderJob();

  server.close(async () => {
    try {
      await closeDatabase();
      console.log('[DB] Pool closed');
      process.exit(0);
    } catch (err) {
      console.error('[DB] Error closing pool:', err);
      process.exit(1);
    }
  });

  setTimeout(() => {
    console.error('[Server] Forced exit after timeout');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

void start();
