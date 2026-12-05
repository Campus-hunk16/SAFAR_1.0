/**
 * Development admin seed — the ONLY way to create the first admin.
 * (There is no public admin registration.)
 *
 * Reads credentials from server/.env (never hard-coded):
 *   SEED_ADMIN_EMAIL=you@example.com
 *   SEED_ADMIN_NAME=Your Name
 *   SEED_ADMIN_PASSWORD=<strong password>
 *
 *   npm run seed:admin
 *
 * If the email already exists, the account is promoted to admin and its
 * password is NOT changed. Remove SEED_ADMIN_PASSWORD from .env afterwards.
 */
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { pool } from '../src/database/pool.js';
import { emailSchema, passwordSchema } from '../src/validators/common.js';

const input = z
  .object({
    SEED_ADMIN_EMAIL: emailSchema,
    SEED_ADMIN_NAME: z.string().trim().min(2).max(120),
    SEED_ADMIN_PASSWORD: passwordSchema,
  })
  .safeParse(process.env);

async function main() {
  if (!pool) throw new Error('DATABASE_URL is not set in server/.env');
  if (!input.success) {
    console.error('Set SEED_ADMIN_EMAIL, SEED_ADMIN_NAME and SEED_ADMIN_PASSWORD in server/.env:');
    console.error(z.flattenError(input.error).fieldErrors);
    process.exitCode = 1;
    return;
  }
  const { SEED_ADMIN_EMAIL: email, SEED_ADMIN_NAME: name, SEED_ADMIN_PASSWORD: password } = input.data;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query<{ id: string; role: string }>(
      'SELECT id, role FROM users WHERE email = $1',
      [email],
    );

    let userId: string;
    let action: string;
    if (existing.rowCount) {
      userId = existing.rows[0].id;
      if (existing.rows[0].role === 'admin') {
        console.log(`${email} is already an admin — nothing to do.`);
        await client.query('ROLLBACK');
        return;
      }
      await client.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [userId]);
      action = 'seed.promote_admin';
      console.log(`Promoted existing user ${email} to admin (password unchanged).`);
    } else {
      const hash = await bcrypt.hash(password, 12);
      const res = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, full_name, role, onboarding_completed)
         VALUES ($1, $2, $3, 'admin', true) RETURNING id`,
        [email, hash, name],
      );
      userId = res.rows[0].id;
      await client.query('INSERT INTO user_profiles (user_id) VALUES ($1)', [userId]);
      await client.query('INSERT INTO preferences (user_id) VALUES ($1)', [userId]);
      action = 'seed.create_admin';
      console.log(`Created admin account ${email}.`);
    }

    await client.query(
      `INSERT INTO admin_activity_logs (admin_id, action, entity_type, entity_id, details)
       VALUES ($1, $2, 'user', $1, $3)`,
      [userId, action, JSON.stringify({ via: 'seeds/createAdmin.ts' })],
    );
    await client.query('COMMIT');
    console.log('Tip: remove SEED_ADMIN_PASSWORD from server/.env now.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

main()
  .catch((err: Error) => {
    console.error('Admin seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool?.end());
