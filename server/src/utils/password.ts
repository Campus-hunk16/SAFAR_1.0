import bcrypt from 'bcrypt';
import { env } from '../config/env.js';

// Lower cost only in automated tests, to keep the suite fast.
const ROUNDS = env.NODE_ENV === 'test' ? 4 : 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Comparing against a dummy hash when the email doesn't exist makes login take
 * the same time either way, so attackers can't discover registered emails.
 */
let dummyHash: Promise<string> | null = null;
export async function burnPasswordCheck(plain: string): Promise<void> {
  dummyHash ??= bcrypt.hash('safar-dummy-password', ROUNDS);
  await bcrypt.compare(plain, await dummyHash);
}
