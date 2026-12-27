-- Safe to run more than once. Only adds; never drops or rewrites existing data.
CREATE TABLE IF NOT EXISTS restaurants (
  id serial PRIMARY KEY,
  name text NOT NULL,
  cuisine text NOT NULL,
  location text NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
  id serial PRIMARY KEY,
  restaurant_id integer NOT NULL REFERENCES restaurants(id),
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  media text,
  time_stamp timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE reviews ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'published'
  CHECK (status IN ('published', 'flagged', 'removed'));
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS helpful_count integer NOT NULL DEFAULT 0;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS device_hash text;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS order_id text;
-- Makes a retried or double-clicked submission create one review.
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS submission_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS reviews_submission_idx ON reviews (submission_id);
CREATE INDEX IF NOT EXISTS reviews_newest_idx ON reviews (restaurant_id, status, time_stamp DESC, id DESC);

CREATE TABLE IF NOT EXISTS review_reports (
  id serial PRIMARY KEY,
  review_id integer NOT NULL REFERENCES reviews(id),
  reason text NOT NULL,
  device_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  UNIQUE (review_id, device_hash)
);

-- One row per visitor session, restaurant and event type, so each event counts once.
CREATE TABLE IF NOT EXISTS events (
  id bigserial PRIMARY KEY,
  restaurant_id integer NOT NULL REFERENCES restaurants(id),
  type text NOT NULL,
  session_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, type, session_id)
);

-- The first restaurant, only when there are none. No sample reviews: real diners write those.
INSERT INTO restaurants (name, cuisine, location)
SELECT 'Ludhiana Burrito', 'Indian', 'Sector 32'
WHERE NOT EXISTS (SELECT 1 FROM restaurants);
