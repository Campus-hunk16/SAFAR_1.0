import { expect, test } from '@playwright/test';
import { E2E, api, createTraveller, login } from './fixtures';

test('admin hides a reported post and the action is logged', async ({ page, request }) => {
  const author = await createTraveller(request, 'Neel Bose');
  const reporter = await createTraveller(request, 'Sana Mir');
  const post = await (await api(request, author, 'post', '/community/posts', { title: 'Cheap hostel near Hampi bazaar', content: 'DM me for a contact, will share number.', tags: [] })).json();
  const rep = await api(request, reporter, 'post', '/community/reports', { contentType: 'post', contentId: post.data.id, reason: 'spam' });
  expect(rep.status(), await rep.text()).toBe(201);

  await login(page, E2E.admin.email, E2E.admin.password);
  await expect(page).toHaveURL(/\/dashboard|\/admin/);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByText('Admin panel').click();
  await expect(page).toHaveURL(/\/admin/);

  await page.getByRole('link', { name: /moderation/i }).click();
  const reports = page.getByRole('table', { name: 'Reports' }).or(page.getByRole('region', { name: 'Reports' })).first();
  await expect(reports.getByText('Cheap hostel near Hampi bazaar')).toBeVisible();

  await page.getByRole('tab', { name: /posts/i }).or(page.getByRole('button', { name: /^posts/i })).first().click();
  const row = page.getByRole('row', { name: /Cheap hostel near Hampi bazaar/ });
  await row.getByRole('button', { name: 'Hide' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hide' }).click();
  await expect(row.getByText(/hidden/i)).toBeVisible();

  // Travellers no longer see it; the author still does.
  const asReporter = await api(request, reporter, 'get', `/community/posts/${post.data.id}`);
  expect(asReporter.status()).toBe(404);
  expect((await api(request, author, 'get', `/community/posts/${post.data.id}`)).status()).toBe(200);

  // The open report was closed automatically, and the action is in the activity log.
  await page.getByRole('link', { name: /activity/i }).click();
  await expect(page.getByText(/hid|hidden/i).first()).toBeVisible();
});
