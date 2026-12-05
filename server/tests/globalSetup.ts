import { Pool } from 'pg';
import { ensureDatabase, runMigrations } from '../src/database/migrator.js';
import { getTestDatabaseUrl } from './helpers/testDatabaseUrl.js';

/** Runs once before all tests: create the _test database and migrate it. */
export default async function setup() {
  const url = getTestDatabaseUrl();
  await ensureDatabase(url);
  const pool = new Pool({ connectionString: url });
  try {
    await runMigrations(pool);
  } finally {
    await pool.end();
  }
}
