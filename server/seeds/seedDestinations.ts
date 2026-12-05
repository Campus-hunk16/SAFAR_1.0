/**
 * Seeds destination categories and the starter destination catalogue.
 * Idempotent and non-destructive: existing rows (matched by slug) are left
 * untouched so admin edits are never overwritten.
 *
 *   npm run db:seed
 */
import { pool } from '../src/database/pool.js';
import { categories, destinations } from './data/destinations.js';
import { destinationImages } from './data/destinationImages.js';

async function main() {
  if (!pool) throw new Error('DATABASE_URL is not set in server/.env');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let newCats = 0;
    for (const [i, c] of categories.entries()) {
      const r = await client.query(
        `INSERT INTO destination_categories (name, slug, description, icon, sort_order)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (slug) DO NOTHING`,
        [c.name, c.slug, c.description, c.icon, i],
      );
      newCats += r.rowCount ?? 0;
    }

    let newDests = 0;
    for (const d of destinations) {
      const r = await client.query<{ id: string }>(
        `INSERT INTO destinations (
           name, slug, city, state, country, short_description, description, budget_level,
           est_daily_budget_min, est_daily_budget_max, best_time_to_visit, attractions, activities,
           food_recommendations, travel_tips, personalities, interests, travel_styles)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
         ON CONFLICT (slug) DO NOTHING
         RETURNING id`,
        [
          d.name, d.slug, d.city, d.state, d.country, d.short_description, d.description, d.budget_level,
          d.est_daily_budget_min, d.est_daily_budget_max, d.best_time_to_visit, d.attractions, d.activities,
          d.food_recommendations, d.travel_tips, d.personalities, d.interests, d.travel_styles,
        ],
      );
      if (!r.rowCount) continue; // already present — leave as is
      newDests++;
      await client.query(
        `INSERT INTO destination_category_map (destination_id, category_id)
         SELECT $1, id FROM destination_categories WHERE slug = ANY($2::text[])
         ON CONFLICT DO NOTHING`,
        [r.rows[0].id, d.categories],
      );
    }

    // Primary images: only for destinations that have no images yet (admin uploads are never touched).
    let newImages = 0;
    for (const img of destinationImages) {
      const r = await client.query(
        `INSERT INTO destination_images (destination_id, url, alt_text, credit, sort_order, is_primary)
         SELECT d.id, $2, $3, $4, 0, true FROM destinations d
          WHERE d.slug = $1 AND NOT EXISTS (SELECT 1 FROM destination_images i WHERE i.destination_id = d.id)`,
        [img.slug, img.url, img.alt, img.credit],
      );
      newImages += r.rowCount ?? 0;
    }

    await client.query('COMMIT');
    console.log(`Categories: ${newCats} added (${categories.length - newCats} already present).`);
    console.log(`Destinations: ${newDests} added (${destinations.length - newDests} already present).`);
    console.log(`Images: ${newImages} added (destinations that already had images were skipped).`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

main()
  .catch((err: Error) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool?.end());
