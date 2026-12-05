import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/database/pool.js';
import { closePool, resetTestData } from './helpers/db.js';
import { createUser } from './helpers/auth.js';

const app = createApp();
const db = pool!;
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const ids: Record<string, string> = {};

interface Fixture {
  slug: string;
  name: string;
  city: string;
  state: string;
  country: string;
  budget: string;
  min: number;
  max: number;
  personalities: string[];
  interests: string[];
  styles: string[];
  categories: string[];
  published?: boolean;
}

const fixtures: Fixture[] = [
  { slug: 'udaipur', name: 'Udaipur', city: 'Udaipur', state: 'Rajasthan', country: 'India', budget: 'moderate', min: 1800, max: 4500, personalities: ['peaceful_explorer'], interests: ['cafes', 'history'], styles: ['peaceful', 'cultural'], categories: ['historical', 'cafes'] },
  { slug: 'jaipur', name: 'Jaipur', city: 'Jaipur', state: 'Rajasthan', country: 'India', budget: 'moderate', min: 1500, max: 5000, personalities: ['luxury_flyer'], interests: ['history', 'shopping'], styles: ['city'], categories: ['historical', 'city'] },
  { slug: 'manali', name: 'Manali', city: 'Manali', state: 'Himachal Pradesh', country: 'India', budget: 'budget', min: 1200, max: 3500, personalities: ['adventure_seeker'], interests: ['trekking'], styles: ['adventure'], categories: ['mountains', 'adventure'] },
  { slug: 'lisbon', name: 'Lisbon', city: 'Lisbon', state: 'Lisbon District', country: 'Portugal', budget: 'premium', min: 6000, max: 9000, personalities: ['social_traveler'], interests: ['cafes'], styles: ['city'], categories: ['city', 'cafes'] },
  { slug: 'secret', name: 'Secret Draft', city: 'Nowhere', state: 'Hidden', country: 'India', budget: 'budget', min: 1, max: 2, personalities: ['peaceful_explorer'], interests: ['cafes'], styles: ['peaceful'], categories: ['cafes'], published: false },
];

beforeEach(async () => {
  await resetTestData();
  await db.query('TRUNCATE destinations, destination_categories CASCADE');
  const cats = ['historical', 'cafes', 'city', 'mountains', 'adventure'];
  for (const [i, c] of cats.entries()) {
    await db.query('INSERT INTO destination_categories (name, slug, sort_order) VALUES ($1, $1, $2)', [c, i]);
  }
  for (const f of fixtures) {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO destinations (name, slug, city, state, country, short_description, description, budget_level,
         est_daily_budget_min, est_daily_budget_max, personalities, interests, travel_styles, attractions, is_published)
       VALUES ($1,$2,$3,$4,$5,'Short','Long description',$6,$7,$8,$9,$10,$11,ARRAY['Sight A','Sight B'],$12) RETURNING id`,
      [f.name, f.slug, f.city, f.state, f.country, f.budget, f.min, f.max, f.personalities, f.interests, f.styles, f.published ?? true],
    );
    ids[f.slug] = rows[0].id;
    await db.query(
      `INSERT INTO destination_category_map (destination_id, category_id) SELECT $1, id FROM destination_categories WHERE slug = ANY($2)`,
      [rows[0].id, f.categories],
    );
  }
  await db.query(
    `INSERT INTO destination_images (destination_id, url, alt_text, credit, is_primary, sort_order)
     VALUES ($1, 'https://example.com/main.jpg', 'Main', 'Credit A', true, 0),
            ($1, 'https://example.com/second.jpg', 'Second', 'Credit B', false, 1)`,
    [ids.udaipur],
  );
});
afterAll(closePool);

const names = (res: request.Response) => res.body.data.map((d: { name: string }) => d.name);
const search = (qs: string) => request(app).get(`/api/destinations${qs}`);

describe('GET /api/destinations — search and filters', () => {
  it('lists published destinations only', async () => {
    const res = await search('?sort=name');
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(['Jaipur', 'Lisbon', 'Manali', 'Udaipur']);
    expect(res.body.meta.total).toBe(4);
  });

  it.each([
    ['name', '?q=udai', ['Udaipur']],
    ['state (case-insensitive)', '?q=RAJASTHAN&sort=name', ['Jaipur', 'Udaipur']],
    ['country', '?q=portugal', ['Lisbon']],
    ['exact state filter', '?state=himachal pradesh', ['Manali']],
    ['country filter', '?country=India&sort=name', ['Jaipur', 'Manali', 'Udaipur']],
    ['city filter', '?city=Lisbon', ['Lisbon']],
    ['one category', '?category=mountains', ['Manali']],
    ['several categories (any)', '?category=mountains,cafes&sort=name', ['Lisbon', 'Manali', 'Udaipur']],
    ['budget', '?budget=budget', ['Manali']],
    ['several budgets', '?budget=budget,premium&sort=name', ['Lisbon', 'Manali']],
    ['personality', '?personality=luxury_flyer', ['Jaipur']],
    ['interests (any overlap)', '?interests=trekking,shopping&sort=name', ['Jaipur', 'Manali']],
    ['travel style', '?style=adventure', ['Manali']],
    ['combined filters', '?country=India&category=historical&personality=peaceful_explorer', ['Udaipur']],
    ['no matches', '?q=atlantis', []],
  ])('filters by %s', async (_label, qs, expected) => {
    const res = await search(qs);
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(expected);
  });

  it('treats LIKE wildcards in the search text literally', async () => {
    expect(names(await search('?q=%25'))).toEqual([]);
    expect(names(await search('?q=_'))).toEqual([]);
  });

  it('sorts by estimated budget', async () => {
    expect(names(await search('?sort=budget_low'))).toEqual(['Manali', 'Jaipur', 'Udaipur', 'Lisbon']);
    expect(names(await search('?sort=budget_high'))).toEqual(['Lisbon', 'Jaipur', 'Udaipur', 'Manali']);
  });

  it('paginates with accurate totals', async () => {
    const res = await search('?sort=name&limit=3&page=2');
    expect(names(res)).toEqual(['Udaipur']);
    expect(res.body.meta).toMatchObject({ page: 2, limit: 3, total: 4, totalPages: 2 });
  });

  it.each([
    ['unknown budget', '?budget=free'],
    ['unknown personality', '?personality=pirate'],
    ['unknown interest', '?interests=hacking'],
    ['bad category slug', '?category=DROP TABLE'],
    ['bad sort', '?sort=random'],
    ['too-long search', `?q=${'x'.repeat(101)}`],
    ['page 0', '?page=0'],
  ])('rejects invalid query: %s', async (_label, qs) => {
    const res = await search(qs);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/destinations/:idOrSlug', () => {
  it('returns full details by slug, with images in order and related destinations', async () => {
    const res = await request(app).get('/api/destinations/udaipur');
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d).toMatchObject({ name: 'Udaipur', description: 'Long description', attractions: ['Sight A', 'Sight B'], isFavorite: false });
    expect(d.images.map((i: { alt: string }) => i.alt)).toEqual(['Main', 'Second']);
    expect(d.image.alt).toBe('Main');
    // Jaipur shares "historical", Lisbon shares "cafes"; Jaipur also shares the country.
    expect(d.related.map((r: { name: string }) => r.name)).toEqual(['Jaipur', 'Lisbon', 'Manali']);
    expect(d.related.find((r: { name: string }) => r.name === 'Secret Draft')).toBeUndefined();
  });

  it('works by UUID', async () => {
    const res = await request(app).get(`/api/destinations/${ids.manali}`);
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Manali');
  });

  it('hides unpublished destinations (404)', async () => {
    expect((await request(app).get('/api/destinations/secret')).status).toBe(404);
    expect((await request(app).get(`/api/destinations/${ids.secret}`)).status).toBe(404);
  });

  it('returns 404 for unknown and 400 for malformed identifiers', async () => {
    expect((await request(app).get('/api/destinations/atlantis')).status).toBe(404);
    expect((await request(app).get('/api/destinations/Not%20A%20Slug!')).status).toBe(400);
  });
});

describe('favourites', () => {
  it('adds, lists and removes a favourite (idempotently)', async () => {
    const { token } = await createUser(app);
    const add = await request(app).post(`/api/destinations/favorites/${ids.udaipur}`).set(auth(token));
    expect(add.status).toBe(201);
    expect((await request(app).post(`/api/destinations/favorites/${ids.udaipur}`).set(auth(token))).status).toBe(201);

    const list = await request(app).get('/api/destinations/favorites').set(auth(token));
    expect(names(list)).toEqual(['Udaipur']);
    expect(list.body.data[0].isFavorite).toBe(true);

    const detail = await request(app).get('/api/destinations/udaipur').set(auth(token));
    expect(detail.body.data.isFavorite).toBe(true);
    expect(detail.body.data.favoriteCount).toBe(1);

    const searchRes = await request(app).get('/api/destinations?sort=name').set(auth(token));
    expect(searchRes.body.data.map((d: { name: string; isFavorite: boolean }) => [d.name, d.isFavorite])).toEqual([
      ['Jaipur', false],
      ['Lisbon', false],
      ['Manali', false],
      ['Udaipur', true],
    ]);

    expect((await request(app).delete(`/api/destinations/favorites/${ids.udaipur}`).set(auth(token))).status).toBe(200);
    expect((await request(app).delete(`/api/destinations/favorites/${ids.udaipur}`).set(auth(token))).status).toBe(200);
    expect(names(await request(app).get('/api/destinations/favorites').set(auth(token)))).toEqual([]);
  });

  it("keeps each user's favourites private", async () => {
    const a = await createUser(app);
    const b = await createUser(app);
    await request(app).post(`/api/destinations/favorites/${ids.jaipur}`).set(auth(a.token));
    expect(names(await request(app).get('/api/destinations/favorites').set(auth(b.token)))).toEqual([]);
    // B deleting A's favourite only targets B's own (non-existent) row.
    await request(app).delete(`/api/destinations/favorites/${ids.jaipur}`).set(auth(b.token));
    expect(names(await request(app).get('/api/destinations/favorites').set(auth(a.token)))).toEqual(['Jaipur']);
  });

  it('requires authentication', async () => {
    expect((await request(app).get('/api/destinations/favorites')).status).toBe(401);
    expect((await request(app).post(`/api/destinations/favorites/${ids.udaipur}`)).status).toBe(401);
    expect((await request(app).delete(`/api/destinations/favorites/${ids.udaipur}`)).status).toBe(401);
  });

  it('rejects unknown, unpublished and malformed destination ids', async () => {
    const { token } = await createUser(app);
    expect((await request(app).post(`/api/destinations/favorites/${ids.secret}`).set(auth(token))).status).toBe(404);
    expect((await request(app).post('/api/destinations/favorites/00000000-0000-4000-8000-000000000000').set(auth(token))).status).toBe(404);
    expect((await request(app).post('/api/destinations/favorites/not-a-uuid').set(auth(token))).status).toBe(400);
  });

  it('public browsing with an invalid token returns 401 (so the client can refresh) instead of silently going anonymous', async () => {
    const res = await request(app).get('/api/destinations').set('Authorization', 'Bearer broken');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/destinations/facets', () => {
  it('lists distinct countries, states and travel styles from published destinations', async () => {
    const res = await request(app).get('/api/destinations/facets');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      countries: ['India', 'Portugal'],
      states: ['Himachal Pradesh', 'Lisbon District', 'Rajasthan'],
      travelStyles: ['adventure', 'city', 'cultural', 'peaceful'],
    });
  });
});
