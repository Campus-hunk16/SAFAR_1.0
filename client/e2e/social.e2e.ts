import { expect, test } from '@playwright/test';
import { api, createTraveller, login, ymd } from './fixtures';

test('journal entries are private to their writer', async ({ page, request }) => {
  const writer = await createTraveller(request, 'Tara Iyer');
  const other = await createTraveller(request, 'Omar Khan');
  await login(page, writer.email, writer.password);
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto('/journal/new');
  await page.getByLabel('Title').fill('Chai at the ghats');
  await page.getByLabel('Place (optional)').fill('Varanasi');
  await page.getByLabel('What happened?').fill('Watched the evening aarti from a boat. Calm and loud at once.');
  await page.getByRole('button', { name: /save|add entry|create/i }).last().click();

  await expect(page).toHaveURL(/\/journal\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Chai at the ghats' })).toBeVisible();
  const entryId = page.url().split('/').pop()!;

  // Another traveller can't read it, not even by id.
  const peek = await api(request, other, 'get', `/journal/${entryId}`);
  expect(peek.status()).toBe(404);
  expect(((await (await api(request, other, 'get', '/journal')).json()).data as unknown[]).length).toBe(0);
});

test('community: post, like, comment, report and block', async ({ browser, request }) => {
  test.slow(); // two signed-in browsers and many steps
  const author = await createTraveller(request, 'Meera Sen');
  const reader = await createTraveller(request, 'Arjun Patel');

  // Author writes a post in the UI.
  const a = await browser.newPage();
  await login(a, author.email, author.password);
  await expect(a).toHaveURL(/\/dashboard$/);
  await a.goto('/community');
  await a.getByRole('button', { name: /write a post|new post/i }).first().click();
  await a.getByLabel('Title').fill('Best sunrise spot in Hampi?');
  await a.getByLabel('Your post').fill('Matanga Hill or Hemakuta? Going solo next week.');
  await a.getByRole('button', { name: 'Publish' }).click();
  await expect(a.getByText('Best sunrise spot in Hampi?').first()).toBeVisible();

  // Reader sees it with a privacy-safe name (first name + last initial, no email).
  const r = await browser.newPage();
  await login(r, reader.email, reader.password);
  await expect(r).toHaveURL(/\/dashboard$/);
  await r.goto('/community');
  await expect(r.getByText('Meera S.').first()).toBeVisible();
  await expect(r.getByText(author.email)).toHaveCount(0);
  await r.getByRole('link', { name: /Best sunrise spot in Hampi\?/ }).first().click();
  await expect(r).toHaveURL(/\/community\/posts\//);

  await r.getByRole('button', { name: /like/i }).first().click();
  await expect(r.getByRole('button', { name: /unlike|liked/i }).or(r.getByRole('button', { name: /like/i, pressed: true })).first()).toBeVisible();

  await r.getByLabel('Add a comment').fill('Matanga, 5:30 am, carry a torch.');
  await r.getByRole('button', { name: 'Comment' }).click();
  await expect(r.getByText('Matanga, 5:30 am, carry a torch.')).toBeVisible();

  // Report the post.
  await r.getByRole('button', { name: 'Report', exact: true }).first().click();
  const dialog = r.getByRole('dialog');
  await dialog.getByRole('radio').first().check().catch(async () => dialog.getByRole('combobox').first().selectOption({ index: 1 }));
  await dialog.getByRole('button', { name: /report|send/i }).last().click();
  await expect(r.getByText(/thanks|report(ed)? sent|we.ll review/i).first()).toBeVisible();

  // Block the author → their post disappears for the reader.
  await r.getByRole('button', { name: /Block Meera S\./ }).click();
  await r.getByRole('dialog').getByRole('button', { name: /^block/i }).click();
  await r.goto('/community');
  await expect(r.getByText('Best sunrise spot in Hampi?')).toHaveCount(0);

  // The author's own view is unaffected.
  await a.reload();
  await expect(a.getByText('Best sunrise spot in Hampi?').first()).toBeVisible();
  await a.close();
  await r.close();
});

test('travel circle: meeting point is shown only after joining', async ({ browser, request }) => {
  const host = await createTraveller(request, 'Zoya Ali');
  const joiner = await createTraveller(request, 'Vikram Joshi');

  const h = await browser.newPage();
  await login(h, host.email, host.password);
  await expect(h).toHaveURL(/\/dashboard$/);
  await h.goto('/community/circles/new');
  await h.getByLabel("What's the plan?").fill('Sunrise photo walk');
  await h.getByLabel('Details').fill('Easy walk up Hemakuta Hill to shoot the sunrise. Back by 8.');
  await h.getByLabel('Activity type').selectOption('photography');
  await h.getByLabel('Date').fill(ymd(7));
  await h.getByLabel('City or town').fill('Hampi');
  await h.getByLabel('Public meeting point (optional)').fill('Virupaksha Temple main gate');
  await h.getByRole('button', { name: /create|start|save/i }).last().click();
  await expect(h).toHaveURL(/\/community\/circles\/[0-9a-f-]{36}$/);
  await expect(h.getByText('Virupaksha Temple main gate')).toBeVisible();
  const circleUrl = new URL(h.url()).pathname;

  const j = await browser.newPage();
  await login(j, joiner.email, joiner.password);
  await expect(j).toHaveURL(/\/dashboard$/);
  await j.goto(circleUrl);
  await expect(j.getByText('Shown to members after joining')).toBeVisible();
  await expect(j.getByText('Virupaksha Temple main gate')).toHaveCount(0);
  await expect(j.getByText('Join to see who else is going.')).toBeVisible();

  await j.getByRole('button', { name: 'Join circle' }).click();
  await j.getByRole('dialog').getByRole('button', { name: 'Join circle' }).click();
  await expect(j.getByText('Virupaksha Temple main gate')).toBeVisible();
  await expect(j.getByText('Zoya A.').first()).toBeVisible();
  await h.close();
  await j.close();
});
