import { expect, test } from '@playwright/test';
import { createTraveller, login } from './fixtures';

test('plan a trip, see honest AI status, track budget and packing', async ({ page, request }) => {
  const t = await createTraveller(request, 'Rhea Das');
  await login(page, t.email, t.password);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto('/trips/new');
  await page.getByLabel('Destination').fill('Hampi');
  await page.getByLabel('Duration (days)').fill('3');
  await page.getByLabel('Total budget (₹)').fill('12000');
  await page.getByLabel('Trip name').fill('Boulders and temples');
  await page.getByRole('button', { name: 'Create trip & plan with AI' }).click();

  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]{36}/);
  await expect(page.getByRole('heading', { name: 'Boulders and temples' })).toBeVisible();

  // Gemini is switched off in E2E: the app must say so, never show a fake itinerary.
  await expect(page.getByText("We couldn't create the itinerary")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/not configured/i)).toBeVisible();
  await expect(page.getByText('AI-generated')).toHaveCount(0);

  // Budget: log an expense.
  await page.getByRole('tab', { name: 'Budget' }).click();
  const budget = page.getByRole('tabpanel', { name: 'Budget' });
  await expect(budget.getByText('Trip budget')).toBeVisible();
  await budget.getByLabel('Category').selectOption({ label: 'Food' });
  await budget.getByLabel('Amount (₹)').fill('450');
  await budget.getByLabel('What for?').fill('Mango Tree thali');
  await budget.getByRole('button', { name: /add expense|add|save/i }).last().click();
  await expect(budget.getByText('Mango Tree thali')).toBeVisible();
  await expect(budget.getByText('₹450').first()).toBeVisible();

  // Packing: add an item and tick it.
  await page.getByRole('tab', { name: 'Packing' }).click();
  const packing = page.getByRole('tabpanel', { name: 'Packing' });
  await packing.getByLabel('Item to pack').fill('Sun hat');
  await packing.getByRole('combobox', { name: 'Category', exact: true }).selectOption('accessories');
  await packing.getByRole('button', { name: /add/i }).click();
  await expect(packing.getByText('Sun hat')).toBeVisible();
  await packing.getByRole('checkbox', { name: /Sun hat/ }).check();
  await expect(packing.getByRole('checkbox', { name: /Sun hat/ })).toBeChecked();

  // Everything persisted: reload and re-check.
  await page.reload();
  await page.getByRole('tab', { name: 'Packing' }).click();
  await expect(page.getByRole('checkbox', { name: /Sun hat/ })).toBeChecked();
  await page.goto('/trips');
  await expect(page.getByText('Boulders and temples')).toBeVisible();
});
