import request from 'supertest';
import type { Express } from 'express';

let counter = 0;

/** Registers a fresh test user and returns its access token and id. */
export async function createUser(app: Express, overrides: Partial<{ fullName: string; email: string; password: string }> = {}) {
  counter++;
  const body = {
    fullName: 'Test Traveller',
    email: `traveller${counter}_${Date.now()}@example.com`,
    password: 'Wander2026',
    ...overrides,
  };
  const res = await request(app).post('/api/auth/register').send(body);
  if (res.status !== 201) throw new Error(`createUser failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.data.accessToken as string, id: res.body.data.user.id as string, email: body.email };
}
