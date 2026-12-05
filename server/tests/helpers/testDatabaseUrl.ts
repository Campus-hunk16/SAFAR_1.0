import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'dotenv';

/**
 * Tests ALWAYS run against a separate database so they can never touch real
 * data. Uses TEST_DATABASE_URL if set, otherwise DATABASE_URL from .env with
 * the database name suffixed by "_test" (safar_db → safar_db_test).
 */
export function getTestDatabaseUrl(): string {
  const envFile = path.resolve(process.cwd(), '.env');
  const fileVars = existsSync(envFile) ? parse(readFileSync(envFile)) : {};
  const explicit = process.env.TEST_DATABASE_URL ?? fileVars.TEST_DATABASE_URL;
  const base = explicit ?? process.env.DATABASE_URL ?? fileVars.DATABASE_URL;
  if (!base) throw new Error('Set DATABASE_URL (or TEST_DATABASE_URL) in server/.env to run tests.');

  const url = new URL(base);
  if (!explicit) url.pathname = `${url.pathname}_test`;
  const name = url.pathname.slice(1);
  if (!name.endsWith('_test')) {
    throw new Error(`Refusing to run tests against "${name}" — test database name must end with "_test".`);
  }
  return url.toString();
}
