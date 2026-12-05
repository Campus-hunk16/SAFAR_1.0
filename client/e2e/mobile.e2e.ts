import { expect, test } from '@playwright/test';
import { createTraveller, login } from './fixtures';

/** Runs on a phone-sized viewport (Pixel 7 project): menu works and no page scrolls sideways. */
test('phone layout: menu navigation and no horizontal overflow', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('body')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const t = await createTraveller(request, 'Pia Roy');
  await login(page, t.email, t.password);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.locator('#mobile-nav').getByRole('link', { name: 'Community' }).click();
  await expect(page).toHaveURL(/\/community$/);

  for (const path of ['/dashboard', '/discover', '/trips', '/trips/new', '/journal', '/community', '/community/circles', '/shivi', '/profile']) {
    await page.goto(path);
    await expect(page.locator('main h1').first()).toBeVisible();
    await page.waitForTimeout(300); // let images/cards settle
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `${path} overflows by ${overflow}px`).toBeLessThanOrEqual(0);
  }
});
