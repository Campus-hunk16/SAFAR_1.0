import type { Pool, PoolClient } from 'pg';
import { pool } from './pool.js';
import { AppError } from '../utils/AppError.js';

/** Returns the pool, or a safe 503 error if DATABASE_URL is not configured. */
export function db(): Pool {
  if (!pool) throw AppError.serviceUnavailable('The database is not configured on the server.');
  return pool;
}

/** Runs `fn` inside a transaction; rolls back on any error. */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await db().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
