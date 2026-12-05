import { expect, test } from '@playwright/test';
import { E2E, PASSWORD_LABEL, createTraveller, login, testEmail } from './fixtures';

test.describe('sign up, onboarding and sessions', () => {
  test('a new traveller signs up, finishes onboarding and lands on their dashboard', async ({ page }) => {
    const email = testEmail('nia');
    await page.goto('/signup');
    await page.getByLabel('Full name').fill('Nia Kapoor');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel(PASSWORD_LABEL).fill(E2E.password);
    await page.getByLabel('Confirm password').fill(E2E.password);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL(/\/onboarding$/);
    await expect(page.getByText('Welcome, Nia')).toBeVisible();

    // Personality is required.
    await page.getByRole('button', { name: /continue/i }).click();
    await expect(page.getByRole('alert')).toContainText('Choose the personality');
    await page.getByRole('radio', { name: /Peaceful Explorer/ }).click();
    await page.getByRole('button', { name: /continue/i }).click();

    await page.getByRole('button', { name: 'Photography' }).click();
    await page.getByRole('button', { name: /continue/i }).click();
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.getByLabel('Home city').fill('Ahmedabad');
    await page.getByRole('button', { name: 'Finish setup' }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Nia');

    // Profile shows what was chosen (real data, not hard-coded).
    await page.goto('/profile');
    await expect(page.getByLabel('Home city')).toHaveValue('Ahmedabad');
  });

  test('signup validates passwords and duplicate emails', async ({ page, request }) => {
    const existing = await createTraveller(request, 'Dev Shah');
    await page.goto('/signup');
    await page.getByLabel('Full name').fill('Dev Again');
    await page.getByLabel('Email').fill(existing.email);
    await page.getByLabel(PASSWORD_LABEL).fill('short');
    await page.getByLabel('Confirm password').fill('different');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Password does not meet the requirements')).toBeVisible();
    await expect(page.getByText('Passwords do not match')).toBeVisible();

    await page.getByLabel(PASSWORD_LABEL).fill(E2E.password);
    await page.getByLabel('Confirm password').fill(E2E.password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('An account with this email already exists.')).toBeVisible();
    await expect(page).toHaveURL(/\/signup$/);
  });

  test('login, session survives reload, tokens are not readable by page scripts, logout ends it', async ({ page, request }) => {
    const t = await createTraveller(request, 'Ira Menon');

    await login(page, t.email, 'WrongPass123');
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);

    await login(page, t.email, t.password);
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ira');

    // Access token lives in memory only; the refresh cookie is HttpOnly.
    const storage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }) + document.cookie);
    expect(storage).not.toMatch(/eyJ[\w-]+\.[\w-]+/); // no JWT anywhere scripts can read
    expect(storage).not.toContain('safar_rt');
    const cookies = await page.context().cookies();
    const rt = cookies.find((c) => c.name === 'safar_rt');
    expect(rt?.httpOnly).toBe(true);
    expect(rt?.sameSite).toBe('Strict');

    // Reload → silent refresh keeps the user signed in.
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ira');

    await page.getByRole('button', { name: 'Account menu' }).click();
    await page.getByRole('menuitem', { name: /log out/i }).or(page.getByRole('button', { name: /log out/i })).first().click();
    await expect(page).toHaveURL(/\/login|\/$/);

    await page.goto('/trips');
    await expect(page).toHaveURL(/\/login/);
  });

  test('protected and admin pages are guarded', async ({ page, request }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);

    const t = await createTraveller(request, 'Kabir Rao');
    await login(page, t.email, t.password);
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto('/admin');
    await expect(page.getByText(/don.t have access|not allowed|forbidden|403/i).first()).toBeVisible();
    await page.getByRole('button', { name: 'Account menu' }).click();
    await expect(page.getByText('Admin panel')).toHaveCount(0);
  });
});
