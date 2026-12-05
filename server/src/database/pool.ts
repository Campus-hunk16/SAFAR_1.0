import { Pool, types } from 'pg';
import { env } from '../config/env.js';

// DATE columns (OID 1082) stay as 'YYYY-MM-DD' strings. The default converts
// them to JS Dates at local midnight, which can shift trip dates by a day
// when serialised to UTC JSON.
types.setTypeParser(1082, (value) => value);

/** Single shared connection pool. `null` when DATABASE_URL is not configured. */
export const pool: Pool | null = env.DATABASE_URL
  ? new Pool({ connectionString: env.DATABASE_URL, max: 10 })
  : null;

pool?.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

export type DbStatus = 'connected' | 'unavailable' | 'not_configured';

export async function checkDatabase(): Promise<DbStatus> {
  if (!pool) return 'not_configured';
  try {
    await pool.query('SELECT 1');
    return 'connected';
  } catch {
    return 'unavailable';
  }
}
