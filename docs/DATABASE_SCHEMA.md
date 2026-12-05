# SAFAR — Database Schema

Database: **PostgreSQL 13+**, name `safar_db`. Source of truth: `server/migrations/001_initial_schema.sql`.

**Status (2026-11-08):** `001_initial_schema.sql` applied to local PostgreSQL 18.6; seeds loaded; first admin created.

## Conventions
- UUID primary keys via `gen_random_uuid()` (built into PostgreSQL 13+, no extension needed).
- `TIMESTAMPTZ` for timestamps; `DATE` for date-only values (trip dates, expense dates, journal dates).
- `NUMERIC(12,2)` for all money (INR) — exact decimal arithmetic, no floating-point errors.
- `VARCHAR(n)` for bounded text, `TEXT` for long content, `TEXT[]` for short tag lists, `JSONB` only for the raw AI itinerary snapshot and admin log details.
- Fixed value sets use `CHECK (... IN (...))` rather than PostgreSQL enums, so new values can be added with a simple migration.
- Every table with `updated_at` has a `BEFORE UPDATE` trigger (`set_updated_at()`).
- Emails are stored lowercase (enforced by a CHECK) with a unique index.
- **Delete behaviour:** user-owned data `ON DELETE CASCADE` from `users`/`trips`; references to shared data (destinations, optional trip links, authors of admin records) `ON DELETE SET NULL`.
- Trip status (upcoming / ongoing / completed) is **derived from dates** in queries, never stored, so it cannot go stale.

## Migration workflow
| Command (in `server/`) | Effect |
|---|---|
| `npm run db:create` | Creates `safar_db` if missing (never drops anything) |
| `npm run db:migrate` | Applies pending `migrations/NNN_*.sql`, each in its own transaction |
| `npm run db:status` | Lists applied / pending migrations |
| `npm run db:seed` | Adds categories + starter destinations (skips existing slugs) |
| `npm run seed:admin` | Creates/promotes the admin from `SEED_ADMIN_*` env vars |

Applied migrations are recorded in `schema_migrations (filename, checksum, applied_at)`. Editing an applied migration is refused — add a new numbered migration instead.

## Tables (32 from the migration + `schema_migrations` = 33)

### Users & auth
| Table | Key columns | Notes |
|---|---|---|
| `users` | id, email (unique, lowercase), password_hash, full_name, role `user/admin`, status `active/suspended`, onboarding_completed, last_login_at | bcrypt hash only; never returned by API |
| `user_profiles` | user_id PK→users, avatar_url, home_city, bio, travel_personality, dream_destination | 1:1 with users |
| `preferences` | user_id PK→users, interests TEXT[], preferred_budget, travel_mood, travel_pace `slow/balanced/fast` | 1:1 with users |
| `refresh_tokens` | id, user_id, token_hash CHAR(64) unique, expires_at, revoked_at, replaced_by, user_agent | SHA-256 hash only; rotation chain |
| `password_reset_tokens` | id, user_id, token_hash unique, expires_at, used_at | single use |

Travel personalities: `peaceful_explorer`, `social_traveler`, `adventure_seeker`, `luxury_flyer`.
Budget levels: `budget`, `moderate`, `premium`, `luxury`.

### Destinations
| Table | Key columns | Notes |
|---|---|---|
| `destination_categories` | id, name/slug unique, description, icon, sort_order | Mountains, Beaches, Nature, Adventure, Cafes, Historical, Cultural, Peaceful, City |
| `destinations` | id, name, slug unique, city, state, country, short_description, description, budget_level, est_daily_budget_min/max, best_time_to_visit, attractions[], activities[], food_recommendations[], travel_tips[], personalities[], interests[], travel_styles[], is_published, created_by | GIN indexes on array filters; lower() indexes on name/city/state/country |
| `destination_category_map` | (destination_id, category_id) PK | many-to-many |
| `destination_images` | id, destination_id, url, alt_text, credit, sort_order, is_primary | max one primary per destination (partial unique index) |
| `favorite_destinations` | (user_id, destination_id) PK | |
| `recommendations` | id, destination_id, title, reason, personality?, interest?, priority, is_active, created_by | admin-curated |

### Trips
| Table | Key columns | Notes |
|---|---|---|
| `trips` | id, user_id, destination_id?, destination_name, title, starting_city, total_budget, duration_days 1–60, start_date, end_date (≥ start), travellers 1–20, travel_style, interests[], mood, accommodation_preference, transportation_preference, notes | |
| `saved_trips` | id, user_id, trip_id, unique(user_id, trip_id) | bookmarks |
| `itineraries` | id, trip_id unique, summary, total_estimated_cost, model, raw_response JSONB, generated_at | one current itinerary per trip |
| `itinerary_days` | id, itinerary_id, day_number unique per itinerary, day_date, title, estimated_cost, travel_tips[], alternatives[] | |
| `itinerary_activities` | id, day_id, time_of_day `morning/afternoon/evening`, title, description, place_name, category, estimated_cost, sort_order | |
| `budgets` | trip_id PK, transportation, accommodation, food, activities, shopping, miscellaneous | planned allocation; total on `trips.total_budget` |
| `expenses` | id, trip_id, user_id, category (same 6), amount > 0, description, expense_date | |
| `packing_items` | id, trip_id, category `clothing/toiletries/documents/electronics/health/accessories/other`, name, quantity, is_packed, source `ai/user`, sort_order | |

### Shivi AI
| Table | Key columns |
|---|---|
| `chat_sessions` | id, user_id, trip_id? (context), title, updated_at = last activity |
| `chat_messages` | id, session_id, role `user/model`, content, created_at |

### Feedback & admin
| Table | Key columns |
|---|---|
| `feedback` | id, user_id?, type `feedback/bug/suggestion`, rating 1–5, subject, message, status `new/in_review/resolved/dismissed`, admin_note |
| `admin_activity_logs` | id, admin_id?, action, entity_type, entity_id, details JSONB, ip_address, created_at |

### Journal, community, circles, moderation
| Table | Key columns |
|---|---|
| `journal_entries` | id, user_id, trip_id?, destination_id?, destination_name, title, content, entry_date, mood |
| `journal_images` | id, entry_id, url, sort_order |
| `community_posts` | id, user_id, destination_id?, title, content, tags[], status `published/hidden/removed` |
| `community_post_likes` | (post_id, user_id) PK |
| `community_comments` | id, post_id, user_id, content, status |
| `travel_circles` | id, creator_id, title, description, interest, destination_id?, city, activity_date (temporary), meeting_point (public place), max_members 2–20, status `open/closed/cancelled/removed` |
| `circle_members` | (circle_id, user_id) PK, role `host/member` |
| `user_blocks` | (blocker_id, blocked_id) PK, cannot block self |
| `content_reports` | id, reporter_id, content_type `post/comment/circle/user`, content_id, reason, details, status, reviewed_by, one report per user per item |

## Seed data
- 9 categories, 12 Indian destinations (Udaipur, Rishikesh, Pondicherry, Gokarna, Hampi, Manali, McLeod Ganj, Varanasi, Jaipur, Munnar, Coorg, Goa) with descriptions, attractions, activities, food, tips and **estimated** daily budgets. No live prices, hours or availability.
- One verified, freely licensed Wikimedia Commons image per destination (`destination_images`, hot-linked from `upload.wikimedia.org`, with author + licence credit shown in the UI). Destinations that already have images are skipped on re-seed.
- No users are seeded; the first admin comes from `npm run seed:admin`.
