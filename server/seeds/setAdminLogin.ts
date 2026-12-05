/**
 * Sets the username + password used on the admin login page (/admin/login).
 * Creates the admin account if the email does not exist yet. Values come from env vars, never source code:
 *
 *   ADMIN_EMAIL=...  ADMIN_NAME=...  ADMIN_USERNAME=...  ADMIN_PASSWORD=...  npx tsx seeds/setAdminLogin.ts
 *
 * The admin chooses this password, so only a minimum length of 8 is enforced here.
 */
import { z } from 'zod';
import { pool } from '../src/database/pool.js';
import { emailSchema } from '../src/validators/common.js';
import { USERNAME_RE } from '../src/validators/auth.validators.js';
import { hashPassword } from '../src/utils/password.js';

const input = z
  .object({
    ADMIN_EMAIL: emailSchema,
    ADMIN_NAME: z.string().trim().min(2).max(120),
    ADMIN_USERNAME: z.string().trim().toLowerCase().regex(USERNAME_RE),
    ADMIN_PASSWORD: z.string().min(8).max(200),
  })
  .safeParse(process.env);

async function main() {
  if (!pool) throw new Error('DATABASE_URL is not set');
  if (!input.success) {
    console.error('Set ADMIN_EMAIL, ADMIN_NAME, ADMIN_USERNAME and ADMIN_PASSWORD:', z.flattenError(input.error).fieldErrors);
    process.exitCode = 1;
    return;
  }
  const { ADMIN_EMAIL: email, ADMIN_NAME: name, ADMIN_USERNAME: username, ADMIN_PASSWORD: password } = input.data;
  const hash = await hashPassword(password);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const taken = await client.query('SELECT 1 FROM users WHERE lower(username) = $1 AND email <> $2', [username, email]);
    if (taken.rowCount) throw new Error(`Username "${username}" already belongs to another account`);
    const existing = await client.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
    let userId: string;
    if (existing.rowCount) {
      userId = existing.rows[0].id;
      await client.query(
        `UPDATE users SET role = 'admin', username = $2, password_hash = $3, onboarding_completed = true, updated_at = now() WHERE id = $1`,
        [userId, username, hash],
      );
    } else {
      const res = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, full_name, role, onboarding_completed, username)
         VALUES ($1, $2, $3, 'admin', true, $4) RETURNING id`,
        [email, hash, name, username],
      );
      userId = res.rows[0].id;
      await client.query('INSERT INTO user_profiles (user_id) VALUES ($1)', [userId]);
      await client.query('INSERT INTO preferences (user_id) VALUES ($1)', [userId]);
    }
    await client.query(
      `INSERT INTO admin_activity_logs (admin_id, action, entity_type, entity_id, details)
       VALUES ($1, 'seed.set_admin_login', 'user', $1, $2)`,
      [userId, JSON.stringify({ via: 'seeds/setAdminLogin.ts', username })],
    );
    await client.query('COMMIT');
    console.log(`Admin login ready: username "${username}" (${email}).`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

main()
  .catch((err: Error) => {
    console.error('Setting the admin login failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool?.end());
