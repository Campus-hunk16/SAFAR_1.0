import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { Client, type Pool } from 'pg';

// npm scripts and tests always run from the server/ folder.
export const MIGRATIONS_DIR = path.resolve(process.cwd(), 'migrations');

/**
 * Applies pending migrations in filename order, each in its own transaction,
 * recording them in schema_migrations with a checksum. Refuses to run if an
 * applied migration file was edited afterwards.
 */
export async function runMigrations(
  pool: Pool,
  opts: { statusOnly?: boolean; log?: (msg: string) => void } = {},
): Promise<number> {
  const log = opts.log ?? (() => {});
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   VARCHAR(255) PRIMARY KEY,
      checksum   CHAR(64)     NOT NULL,
      applied_at TIMESTAMPTZ  NOT NULL DEFAULT now()
    )`);

  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
  const applied = new Map<string, string>(
    (await pool.query<{ filename: string; checksum: string }>('SELECT filename, checksum FROM schema_migrations')).rows.map(
      (r) => [r.filename, r.checksum],
    ),
  );

  let ran = 0;
  for (const file of files) {
    const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');

    if (applied.has(file)) {
      if (applied.get(file) !== checksum) {
        throw new Error(`${file} was modified after being applied. Create a new migration instead of editing it.`);
      }
      if (opts.statusOnly) log(`  applied  ${file}`);
      continue;
    }
    if (opts.statusOnly) {
      log(`  pending  ${file}`);
      continue;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)', [file, checksum]);
      await client.query('COMMIT');
      log(`  ✓ applied ${file}`);
      ran++;
    } catch (err) {
      await client.query('ROLLBACK');
      throw new Error(`Migration ${file} failed and was rolled back: ${(err as Error).message}`);
    } finally {
      client.release();
    }
  }
  return ran;
}

/** Creates the database named in `connectionString` if missing. Never drops anything. */
export async function ensureDatabase(connectionString: string): Promise<'created' | 'exists'> {
  const url = new URL(connectionString);
  const dbName = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(dbName)) {
    throw new Error(`Refusing to create database with unsafe name: "${dbName}"`);
  }
  url.pathname = '/postgres';
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  try {
    const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (exists.rowCount) return 'exists';
    // Identifiers cannot be parameterized; the name is validated above.
    await client.query(`CREATE DATABASE "${dbName}"`);
    return 'created';
  } finally {
    await client.end();
  }
}
