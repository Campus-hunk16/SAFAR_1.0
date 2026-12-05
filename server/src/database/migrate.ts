/**
 * CLI for the SQL migration runner (logic lives in migrator.ts).
 *
 *   npm run db:migrate   apply pending migrations
 *   npm run db:status    list applied / pending
 */
import { pool } from './pool.js';
import { runMigrations } from './migrator.js';

async function main() {
  if (!pool) {
    console.error('DATABASE_URL is not set in server/.env');
    process.exit(1);
  }
  const statusOnly = process.argv.includes('--status');
  const ran = await runMigrations(pool, { statusOnly, log: console.log });
  if (!statusOnly) console.log(ran ? `Done — ${ran} migration(s) applied.` : 'Database is up to date.');
}

main()
  .catch((err: Error) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => pool?.end());
