import { pool } from '../../src/database/pool.js';

/**
 * Empties user-generated tables in the TEST database. Double-checks the
 * connected database name so this can never run against real data.
 */
export async function resetTestData() {
  if (!pool) throw new Error('No database pool in tests');
  const { rows } = await pool.query<{ name: string }>('SELECT current_database() AS name');
  if (!rows[0].name.endsWith('_test')) {
    throw new Error(`resetTestData refused: connected to "${rows[0].name}", not a _test database`);
  }
  await pool.query('TRUNCATE users, admin_activity_logs, feedback RESTART IDENTITY CASCADE');
}

export async function closePool() {
  await pool?.end();
}
