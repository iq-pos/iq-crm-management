import { runMigrations } from './ensureSchema.js';

runMigrations()
  .then((appliedCount) => {
    if (appliedCount === 0) {
      console.log('[Migrate] Schema is already up to date.');
    } else {
      console.log(`[Migrate] Completed (${appliedCount} migration(s) applied).`);
    }
  })
  .catch((err) => {
    console.error('[Migrate] Failed:', err);
    process.exit(1);
  });
