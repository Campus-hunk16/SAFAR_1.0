/**
 * Creates the database named in DATABASE_URL (e.g. safar_db) if it does not exist.
 * Safe to run repeatedly — it never drops or modifies an existing database.
 *
 *   npm run db:create
 */
import { env } from '../config/env.js';
import { ensureDatabase } from './migrator.js';

async function main() {
  if (!env.DATABASE_URL) {
    console.error('DATABASE_URL is not set in server/.env');
    process.exit(1);
  }
  const name = new URL(env.DATABASE_URL).pathname.slice(1);
  const result = await ensureDatabase(env.DATABASE_URL);
  console.log(result === 'created' ? `Created database "${name}".` : `Database "${name}" already exists — nothing to do.`);
}

main().catch((err: Error) => {
  console.error('Could not create database:', err.message);
  process.exit(1);
});
