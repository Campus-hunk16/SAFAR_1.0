/**
 * API server for Playwright end-to-end tests (started by client/playwright.config.ts).
 *
 * - ALWAYS uses the `_test` database (getTestDatabaseUrl refuses anything else).
 * - Wipes and re-seeds it on every start: migrations → empty user data →
 *   destination catalogue → one E2E admin (credentials from the E2E_ADMIN_* env
 *   vars set by the Playwright config, never the owner's real admin).
 * - Gemini is switched OFF (placeholder key), so E2E runs never call Google.
 * - Listens on its own port (default 5100) so the normal dev API keeps running.
 */
import { execFileSync } from 'node:child_process';
import { getTestDatabaseUrl } from '../helpers/testDatabaseUrl.js';

async function main() {
  const testUrl = getTestDatabaseUrl();
  Object.assign(process.env, {
    DATABASE_URL: testUrl,
    NODE_ENV: 'test',
    PORT: process.env.E2E_API_PORT ?? '5100',
    CLIENT_URL: process.env.E2E_CLIENT_URL ?? 'http://localhost:5174',
    GEMINI_API_KEY: 'replace_with_your_gemini_api_key',
  });
  for (const k of ['E2E_ADMIN_EMAIL', 'E2E_ADMIN_NAME', 'E2E_ADMIN_PASSWORD']) {
    if (!process.env[k]) throw new Error(`${k} must be set (see client/e2e/fixtures.ts)`);
  }

  // Imported only after DATABASE_URL points at the test database.
  const { Pool } = await import('pg');
  const { ensureDatabase, runMigrations } = await import('../../src/database/migrator.js');
  await ensureDatabase(testUrl);
  const setupPool = new Pool({ connectionString: testUrl });
  try {
    await runMigrations(setupPool);
  } finally {
    await setupPool.end();
  }
  const { resetTestData } = await import('../helpers/db.js');
  await resetTestData(); // refuses unless connected to a *_test database

  const child = { cwd: process.cwd(), stdio: 'inherit' as const, env: process.env, shell: true };
  execFileSync('npx', ['tsx', 'seeds/seedDestinations.ts'], child);
  execFileSync('npx', ['tsx', 'seeds/createAdmin.ts'], {
    ...child,
    env: {
      ...process.env,
      SEED_ADMIN_EMAIL: process.env.E2E_ADMIN_EMAIL,
      SEED_ADMIN_NAME: process.env.E2E_ADMIN_NAME,
      SEED_ADMIN_PASSWORD: process.env.E2E_ADMIN_PASSWORD,
    },
  });

  await import('../../src/server.js');
}

main().catch((err: Error) => {
  console.error('E2E server failed to start:', err.message);
  process.exit(1);
});
