-- =====================================================================
-- SAFAR — 001 initial schema
-- PostgreSQL 13+ (gen_random_uuid() is built in).
-- Conventions: UUID PKs, TIMESTAMPTZ timestamps, DATE trip dates,
-- NUMERIC(12,2) money (INR), CHECK constraints instead of PG enums
-- (easier to extend in later migrations).
-- =====================================================================

-- Keeps updated_at current on every UPDATE.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------
-- Users & authentication
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email                VARCHAR(255) NOT NULL,
  password_hash        VARCHAR(255) NOT NULL,
  full_name            VARCHAR(120) NOT NULL,
  role                 VARCHAR(20)  NOT NULL DEFAULT 'user'   CHECK (role IN ('user', 'admin')),
  status               VARCHAR(20)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  onboarding_completed BOOLEAN      NOT NULL DEFAULT false,
  last_login_at        TIMESTAMPTZ,
  created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT users_email_lowercase CHECK (email = lower(email))
);
CREATE UNIQUE INDEX users_email_key ON users (email);
CREATE INDEX users_role_idx ON users (role);
CREATE INDEX users_created_at_idx ON users (created_at DESC);

CREATE TABLE user_profiles (
  user_id            UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  avatar_url         VARCHAR(500),
  home_city          VARCHAR(120),
  bio                TEXT,
  travel_personality VARCHAR(30) CHECK (travel_personality IN
                       ('peaceful_explorer', 'social_traveler', 'adventure_seeker', 'luxury_flyer')),
  dream_destination  VARCHAR(150),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE preferences (
  user_id          UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  interests        TEXT[]      NOT NULL DEFAULT '{}',
  preferred_budget VARCHAR(20) CHECK (preferred_budget IN ('budget', 'moderate', 'premium', 'luxury')),
  travel_mood      VARCHAR(30),
  travel_pace      VARCHAR(20) CHECK (travel_pace IN ('slow', 'balanced', 'fast')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Only SHA-256 hashes of tokens are stored, never the raw token.
CREATE TABLE refresh_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash  CHAR(64)    NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  replaced_by UUID REFERENCES refresh_tokens (id) ON DELETE SET NULL,
  user_agent  VARCHAR(300),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX refresh_tokens_user_idx ON refresh_tokens (user_id);

CREATE TABLE password_reset_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash CHAR(64)    NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX password_reset_tokens_user_idx ON password_reset_tokens (user_id);

-- ---------------------------------------------------------------------
-- Destinations
-- ---------------------------------------------------------------------
CREATE TABLE destination_categories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(60) NOT NULL UNIQUE,
  slug        VARCHAR(60) NOT NULL UNIQUE,
  description TEXT,
  icon        VARCHAR(40),
  sort_order  SMALLINT    NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE destinations (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                   VARCHAR(120) NOT NULL,
  slug                   VARCHAR(140) NOT NULL UNIQUE,
  city                   VARCHAR(100),
  state                  VARCHAR(100),
  country                VARCHAR(100) NOT NULL,
  short_description      VARCHAR(300) NOT NULL,
  description            TEXT         NOT NULL,
  budget_level           VARCHAR(20)  NOT NULL CHECK (budget_level IN ('budget', 'moderate', 'premium', 'luxury')),
  est_daily_budget_min   NUMERIC(12,2) CHECK (est_daily_budget_min >= 0),
  est_daily_budget_max   NUMERIC(12,2) CHECK (est_daily_budget_max >= 0),
  best_time_to_visit     VARCHAR(200),
  attractions            TEXT[] NOT NULL DEFAULT '{}',
  activities             TEXT[] NOT NULL DEFAULT '{}',
  food_recommendations   TEXT[] NOT NULL DEFAULT '{}',
  travel_tips            TEXT[] NOT NULL DEFAULT '{}',
  personalities          TEXT[] NOT NULL DEFAULT '{}',  -- travel personalities this suits
  interests              TEXT[] NOT NULL DEFAULT '{}',
  travel_styles          TEXT[] NOT NULL DEFAULT '{}',
  is_published           BOOLEAN NOT NULL DEFAULT true,
  created_by             UUID REFERENCES users (id) ON DELETE SET NULL,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT destinations_budget_range CHECK (
    est_daily_budget_min IS NULL OR est_daily_budget_max IS NULL OR est_daily_budget_max >= est_daily_budget_min)
);
CREATE INDEX destinations_name_idx ON destinations (lower(name));
CREATE INDEX destinations_city_idx ON destinations (lower(city));
CREATE INDEX destinations_state_idx ON destinations (lower(state));
CREATE INDEX destinations_country_idx ON destinations (lower(country));
CREATE INDEX destinations_budget_idx ON destinations (budget_level);
CREATE INDEX destinations_personalities_gin ON destinations USING GIN (personalities);
CREATE INDEX destinations_interests_gin ON destinations USING GIN (interests);
CREATE INDEX destinations_styles_gin ON destinations USING GIN (travel_styles);

-- Many-to-many: a destination can be both "Mountains" and "Peaceful".
CREATE TABLE destination_category_map (
  destination_id UUID NOT NULL REFERENCES destinations (id) ON DELETE CASCADE,
  category_id    UUID NOT NULL REFERENCES destination_categories (id) ON DELETE CASCADE,
  PRIMARY KEY (destination_id, category_id)
);
CREATE INDEX destination_category_map_cat_idx ON destination_category_map (category_id);

CREATE TABLE destination_images (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id UUID         NOT NULL REFERENCES destinations (id) ON DELETE CASCADE,
  url            VARCHAR(1000) NOT NULL,
  alt_text       VARCHAR(200) NOT NULL,
  credit         VARCHAR(200),
  sort_order     SMALLINT     NOT NULL DEFAULT 0,
  is_primary     BOOLEAN      NOT NULL DEFAULT false,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX destination_images_dest_idx ON destination_images (destination_id, sort_order);
CREATE UNIQUE INDEX destination_images_one_primary ON destination_images (destination_id) WHERE is_primary;

CREATE TABLE favorite_destinations (
  user_id        UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  destination_id UUID NOT NULL REFERENCES destinations (id) ON DELETE CASCADE,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, destination_id)
);
CREATE INDEX favorite_destinations_dest_idx ON favorite_destinations (destination_id);

-- Admin-curated recommendations shown on dashboards (optionally targeted).
CREATE TABLE recommendations (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_id UUID         NOT NULL REFERENCES destinations (id) ON DELETE CASCADE,
  title          VARCHAR(150) NOT NULL,
  reason         TEXT,
  personality    VARCHAR(30) CHECK (personality IN
                   ('peaceful_explorer', 'social_traveler', 'adventure_seeker', 'luxury_flyer')),
  interest       VARCHAR(60),
  priority       SMALLINT     NOT NULL DEFAULT 0,
  is_active      BOOLEAN      NOT NULL DEFAULT true,
  created_by     UUID REFERENCES users (id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX recommendations_active_idx ON recommendations (is_active, priority DESC);

-- ---------------------------------------------------------------------
-- Trips, itineraries, budgets, packing
-- ---------------------------------------------------------------------
-- Trip status (upcoming / ongoing / completed) is derived from dates in
-- queries, so it can never go stale.
CREATE TABLE trips (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                   UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  destination_id            UUID REFERENCES destinations (id) ON DELETE SET NULL,
  destination_name          VARCHAR(150) NOT NULL,
  title                     VARCHAR(150),
  starting_city             VARCHAR(120),
  total_budget              NUMERIC(12,2) NOT NULL CHECK (total_budget >= 0),
  duration_days             SMALLINT     NOT NULL CHECK (duration_days BETWEEN 1 AND 60),
  start_date                DATE,
  end_date                  DATE,
  travellers                SMALLINT     NOT NULL DEFAULT 1 CHECK (travellers BETWEEN 1 AND 20),
  travel_style              VARCHAR(40),
  interests                 TEXT[]       NOT NULL DEFAULT '{}',
  mood                      VARCHAR(40),
  accommodation_preference  VARCHAR(40),
  transportation_preference VARCHAR(40),
  notes                     TEXT,
  created_at                TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT trips_dates_order CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date)
);
CREATE INDEX trips_user_idx ON trips (user_id, start_date);
CREATE INDEX trips_destination_idx ON trips (destination_id);

-- Bookmarked trips ("Saved Trips").
CREATE TABLE saved_trips (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  trip_id    UUID NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, trip_id)
);

-- One current itinerary per trip; regeneration replaces its days.
CREATE TABLE itineraries (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id              UUID NOT NULL UNIQUE REFERENCES trips (id) ON DELETE CASCADE,
  summary              TEXT,
  total_estimated_cost NUMERIC(12,2) CHECK (total_estimated_cost >= 0),
  model                VARCHAR(60),
  raw_response         JSONB,          -- validated AI output snapshot, for audit/debug
  generated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE itinerary_days (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  itinerary_id   UUID     NOT NULL REFERENCES itineraries (id) ON DELETE CASCADE,
  day_number     SMALLINT NOT NULL CHECK (day_number >= 1),
  day_date       DATE,
  title          VARCHAR(150),
  estimated_cost NUMERIC(12,2) CHECK (estimated_cost >= 0),
  travel_tips    TEXT[] NOT NULL DEFAULT '{}',
  alternatives   TEXT[] NOT NULL DEFAULT '{}',
  UNIQUE (itinerary_id, day_number)
);

CREATE TABLE itinerary_activities (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_id         UUID        NOT NULL REFERENCES itinerary_days (id) ON DELETE CASCADE,
  time_of_day    VARCHAR(20) NOT NULL CHECK (time_of_day IN ('morning', 'afternoon', 'evening')),
  title          VARCHAR(200) NOT NULL,
  description    TEXT,
  place_name     VARCHAR(200),
  category       VARCHAR(30) NOT NULL DEFAULT 'activity'
                   CHECK (category IN ('activity', 'sightseeing', 'food', 'transport', 'rest', 'other')),
  estimated_cost NUMERIC(12,2) CHECK (estimated_cost >= 0),
  sort_order     SMALLINT    NOT NULL DEFAULT 0
);
CREATE INDEX itinerary_activities_day_idx ON itinerary_activities (day_id, sort_order);

-- Planned allocation per category; the total lives on trips.total_budget.
CREATE TABLE budgets (
  trip_id        UUID PRIMARY KEY REFERENCES trips (id) ON DELETE CASCADE,
  transportation NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (transportation >= 0),
  accommodation  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (accommodation >= 0),
  food           NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (food >= 0),
  activities     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (activities >= 0),
  shopping       NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (shopping >= 0),
  miscellaneous  NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (miscellaneous >= 0),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE expenses (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id      UUID          NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
  user_id      UUID          NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  category     VARCHAR(20)   NOT NULL CHECK (category IN
                 ('transportation', 'accommodation', 'food', 'activities', 'shopping', 'miscellaneous')),
  amount       NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  description  VARCHAR(200),
  expense_date DATE          NOT NULL DEFAULT CURRENT_DATE,
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX expenses_trip_idx ON expenses (trip_id, expense_date DESC);

CREATE TABLE packing_items (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id    UUID         NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
  category   VARCHAR(30)  NOT NULL CHECK (category IN
               ('clothing', 'toiletries', 'documents', 'electronics', 'health', 'accessories', 'other')),
  name       VARCHAR(150) NOT NULL,
  quantity   SMALLINT     NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 99),
  is_packed  BOOLEAN      NOT NULL DEFAULT false,
  source     VARCHAR(10)  NOT NULL DEFAULT 'user' CHECK (source IN ('ai', 'user')),
  sort_order SMALLINT     NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX packing_items_trip_idx ON packing_items (trip_id, category, sort_order);

-- ---------------------------------------------------------------------
-- Shivi AI chat
-- ---------------------------------------------------------------------
CREATE TABLE chat_sessions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  trip_id    UUID REFERENCES trips (id) ON DELETE SET NULL,
  title      VARCHAR(150) NOT NULL DEFAULT 'New conversation',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX chat_sessions_user_idx ON chat_sessions (user_id, updated_at DESC);

CREATE TABLE chat_messages (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID        NOT NULL REFERENCES chat_sessions (id) ON DELETE CASCADE,
  role       VARCHAR(10) NOT NULL CHECK (role IN ('user', 'model')),
  content    TEXT        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX chat_messages_session_idx ON chat_messages (session_id, created_at);

-- ---------------------------------------------------------------------
-- Feedback & admin
-- ---------------------------------------------------------------------
CREATE TABLE feedback (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES users (id) ON DELETE SET NULL,
  type       VARCHAR(20)  NOT NULL CHECK (type IN ('feedback', 'bug', 'suggestion')),
  rating     SMALLINT CHECK (rating BETWEEN 1 AND 5),
  subject    VARCHAR(150) NOT NULL,
  message    TEXT         NOT NULL,
  status     VARCHAR(20)  NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_review', 'resolved', 'dismissed')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX feedback_status_idx ON feedback (status, created_at DESC);

CREATE TABLE admin_activity_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id    UUID REFERENCES users (id) ON DELETE SET NULL,
  action      VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id   UUID,
  details     JSONB,
  ip_address  VARCHAR(45),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX admin_activity_logs_created_idx ON admin_activity_logs (created_at DESC);
CREATE INDEX admin_activity_logs_admin_idx ON admin_activity_logs (admin_id);

-- ---------------------------------------------------------------------
-- Journal
-- ---------------------------------------------------------------------
CREATE TABLE journal_entries (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  trip_id          UUID REFERENCES trips (id) ON DELETE SET NULL,
  destination_id   UUID REFERENCES destinations (id) ON DELETE SET NULL,
  destination_name VARCHAR(150),
  title            VARCHAR(150) NOT NULL,
  content          TEXT         NOT NULL,
  entry_date       DATE         NOT NULL DEFAULT CURRENT_DATE,
  mood             VARCHAR(30),
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX journal_entries_user_idx ON journal_entries (user_id, entry_date DESC);

CREATE TABLE journal_images (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id   UUID         NOT NULL REFERENCES journal_entries (id) ON DELETE CASCADE,
  url        VARCHAR(500) NOT NULL,
  sort_order SMALLINT     NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX journal_images_entry_idx ON journal_images (entry_id);

-- ---------------------------------------------------------------------
-- Community
-- ---------------------------------------------------------------------
CREATE TABLE community_posts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  destination_id UUID REFERENCES destinations (id) ON DELETE SET NULL,
  title          VARCHAR(150) NOT NULL,
  content        TEXT         NOT NULL,
  tags           TEXT[]       NOT NULL DEFAULT '{}',
  status         VARCHAR(20)  NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden', 'removed')),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX community_posts_feed_idx ON community_posts (status, created_at DESC);
CREATE INDEX community_posts_user_idx ON community_posts (user_id);

CREATE TABLE community_post_likes (
  post_id    UUID NOT NULL REFERENCES community_posts (id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE TABLE community_comments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    UUID        NOT NULL REFERENCES community_posts (id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  content    TEXT        NOT NULL,
  status     VARCHAR(20) NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden', 'removed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX community_comments_post_idx ON community_comments (post_id, created_at);

-- ---------------------------------------------------------------------
-- Temporary travel circles
-- ---------------------------------------------------------------------
CREATE TABLE travel_circles (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id     UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  title          VARCHAR(150) NOT NULL,
  description    TEXT         NOT NULL,
  interest       VARCHAR(60)  NOT NULL,
  destination_id UUID REFERENCES destinations (id) ON DELETE SET NULL,
  city           VARCHAR(120) NOT NULL,
  activity_date  DATE         NOT NULL,       -- circles are temporary: tied to one date
  meeting_point  VARCHAR(200),                -- public place only; no personal addresses
  max_members    SMALLINT     NOT NULL DEFAULT 6 CHECK (max_members BETWEEN 2 AND 20),
  status         VARCHAR(20)  NOT NULL DEFAULT 'open'
                   CHECK (status IN ('open', 'closed', 'cancelled', 'removed')),
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX travel_circles_discover_idx ON travel_circles (status, activity_date);
CREATE INDEX travel_circles_city_idx ON travel_circles (lower(city));

CREATE TABLE circle_members (
  circle_id UUID        NOT NULL REFERENCES travel_circles (id) ON DELETE CASCADE,
  user_id   UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role      VARCHAR(10) NOT NULL DEFAULT 'member' CHECK (role IN ('host', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (circle_id, user_id)
);
CREATE INDEX circle_members_user_idx ON circle_members (user_id);

-- ---------------------------------------------------------------------
-- Moderation
-- ---------------------------------------------------------------------
CREATE TABLE user_blocks (
  blocker_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

-- content_id is polymorphic (post / comment / circle / user), so no FK.
CREATE TABLE content_reports (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id  UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  content_type VARCHAR(20) NOT NULL CHECK (content_type IN ('post', 'comment', 'circle', 'user')),
  content_id   UUID        NOT NULL,
  reason       VARCHAR(30) NOT NULL CHECK (reason IN
                 ('spam', 'harassment', 'inappropriate', 'unsafe', 'misinformation', 'other')),
  details      TEXT,
  status       VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'actioned', 'dismissed')),
  reviewed_by  UUID REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (reporter_id, content_type, content_id)
);
CREATE INDEX content_reports_status_idx ON content_reports (status, created_at DESC);
CREATE INDEX content_reports_target_idx ON content_reports (content_type, content_id);

-- ---------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'user_profiles', 'preferences', 'destination_categories', 'destinations',
    'recommendations', 'trips', 'itineraries', 'budgets', 'expenses', 'packing_items',
    'chat_sessions', 'feedback', 'journal_entries', 'community_posts', 'community_comments',
    'travel_circles'
  ] LOOP
    EXECUTE format('CREATE TRIGGER %I_set_updated_at BEFORE UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP;
END;
$$;
