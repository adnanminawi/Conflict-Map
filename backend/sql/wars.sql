-- War Room: a special page for one war (e.g. "Israel & USA vs Iran"), at /war/<slug>.
-- A war has a situation summary, key developments written by the team, and the events that belong to it.
-- Reusable: a new war is a new row (Admin → War Room → New war), no new code.
-- Run once, BEFORE restarting the backend:  psql ... -f sql/wars.sql   (safe to run twice)

CREATE TABLE IF NOT EXISTS wars (
  id                   serial PRIMARY KEY,
  slug                 varchar(60)  NOT NULL UNIQUE,     -- in the address: /war/iran
  title                varchar(150) NOT NULL,            -- "Israel & USA vs Iran"
  title_ar             varchar(150),                     -- optional: shown when the page is in Arabic
  started_on           date         NOT NULL,            -- day 1
  ended_on             date,                             -- empty = still going (the War Room button shows on the site)
  country_codes        char(2)[]    NOT NULL DEFAULT '{}', -- the countries in it: their bases show on its map
  center_lng           double precision,                 -- where its map opens (empty = the site's start view)
  center_lat           double precision,
  zoom                 real,
  situation            text,                             -- the short summary at the top of the page
  situation_ar         text,
  situation_updated_at timestamptz,
  situation_updated_by integer REFERENCES admins (id) ON DELETE SET NULL,
  created_by           integer REFERENCES admins (id) ON DELETE SET NULL,
  created_at           timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT chk_wars_slug CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT chk_wars_dates CHECK (ended_on IS NULL OR ended_on >= started_on),
  CONSTRAINT chk_wars_center CHECK ((center_lng IS NULL) = (center_lat IS NULL))
);

-- Key developments: one line each, written by the team, Major or normal. A Major one pops up on the maps.
CREATE TABLE IF NOT EXISTS war_developments (
  id          serial PRIMARY KEY,
  war_id      integer      NOT NULL REFERENCES wars (id) ON DELETE CASCADE,
  happened_at timestamptz  NOT NULL,
  headline    varchar(160) NOT NULL,
  headline_ar varchar(160),
  details     text,                                      -- optional, shown when a visitor opens it
  details_ar  text,
  major       boolean      NOT NULL DEFAULT false,
  event_id    integer REFERENCES events (id) ON DELETE SET NULL, -- optional: "Show on map" flies to this event
  created_by  integer REFERENCES admins (id) ON DELETE SET NULL,
  created_at  timestamptz  NOT NULL DEFAULT now(),
  updated_at  timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_war_developments_war_time ON war_developments (war_id, happened_at DESC);

-- How long a Major development pops up on the maps after it happened, in minutes (0 = no popup). Chosen in the admin.
ALTER TABLE war_developments ADD COLUMN IF NOT EXISTS popup_minutes integer NOT NULL DEFAULT 120
  CONSTRAINT chk_war_developments_popup CHECK (popup_minutes BETWEEN 0 AND 1440);

-- The war an event belongs to (empty = none). The event still shows on the main map as before.
ALTER TABLE events ADD COLUMN IF NOT EXISTS war_id integer REFERENCES wars (id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_events_war_time ON events (war_id, occurred_at) WHERE war_id IS NOT NULL;