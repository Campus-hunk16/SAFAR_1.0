import 'dotenv/config';
import { z } from 'zod';

/**
 * Validates environment variables once at startup.
 * DATABASE_URL, JWT secrets and GEMINI_API_KEY are optional in Phase 1 so the
 * server can boot and report what is missing via /api/health. Features that
 * need them fail safely with a clear error instead of crashing.
 */
const schema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1).optional(),
  JWT_ACCESS_SECRET: z.string().min(32).optional(),
  JWT_REFRESH_SECRET: z.string().min(32).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash'),
  GEMINI_FALLBACK_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

// Treat the placeholder from .env.example as "not configured".
const placeholder = (v?: string) =>
  !v || v.startsWith('replace_with') || v === 'your_gemini_api_key' ? undefined : v;

export const env = {
  ...parsed.data,
  GEMINI_API_KEY: placeholder(parsed.data.GEMINI_API_KEY),
  isProduction: parsed.data.NODE_ENV === 'production',
};
