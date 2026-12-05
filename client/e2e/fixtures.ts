/**
 * Shared settings for the Playwright end-to-end tests.
 *
 * The E2E stack runs on its OWN ports against `safar_db_test` (wiped on every
 * run), so it never touches the real database or the normal dev servers.
 * The admin below is a throwaway test account that exists only in the test DB.
 */
import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const E2E = {
  apiPort: 5100,
  clientPort: 5174,
  admin: { email: 'e2e-admin@safar.test', name: 'Esha Admin', password: 'E2eAdminPass1' },
  password: 'Wander2026e2e',
} as const;

/** "Password" field label (the visual required "*" is aria-hidden but still part of the label text). */
export const PASSWORD_LABEL = /^Password\s*\*?$/;

export const API_URL =`http://localhost:${E2E.apiPort}/api`;
export const CLIENT_URL = `http://localhost:${E2E.clientPort}`;

let counter = 0;
/** Unique, obviously-fake email for each traveller a test creates. */
export function testEmail(tag: string) {
  counter++;
  return `${tag}.${Date.now()}.${counter}@safar.test`;
}

export interface Traveller {
  name: string;
  email: string;
  password: string;
  token: string;
  id: string;
}

/** Registers a traveller through the API and (optionally) finishes onboarding, for tests that aren't about signup. */
export async function createTraveller(request: APIRequestContext, name: string, { onboard = true } = {}): Promise<Traveller> {
  const email = testEmail(name.split(' ')[0].toLowerCase());
  const reg = await request.post(`${API_URL}/auth/register`, { data: { fullName: name, email, password: E2E.password } });
  expect(reg.status(), await reg.text()).toBe(201);
  const body = await reg.json();
  const token = body.data.accessToken as string;
  if (onboard) {
    const ob = await request.post(`${API_URL}/profile/onboarding`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { travelPersonality: 'peaceful_explorer', interests: ['photography'] },
    });
    expect(ob.status(), await ob.text()).toBe(200);
  }
  return { name, email, password: E2E.password, token, id: body.data.user.id };
}

/** Calls the API as a traveller. */
export async function api(request: APIRequestContext, t: { token: string }, method: 'get' | 'post' | 'put' | 'delete', path: string, data?: unknown) {
  return request[method](`${API_URL}${path}`, { headers: { Authorization: `Bearer ${t.token}` }, data });
}

export async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel(PASSWORD_LABEL).fill(password);
  await page.getByRole('button', { name: /^log in$/i }).click();
}

/** A YYYY-MM-DD date `days` from today (local time, like the date inputs use). */
export function ymd(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
