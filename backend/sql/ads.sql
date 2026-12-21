-- Ad units: the codes of an ad network (Adsterra, …) and where each one shows on the site.
-- The backend creates this table by itself when it starts (src/config/migrations.ts).
-- Running this file by hand does the same:  psql ... -f sql/ads.sql

CREATE TABLE IF NOT EXISTS ad_units (
  id          serial PRIMARY KEY,
  name        varchar(100) NOT NULL,              -- for the admin: "Banner 728x90"
  format      varchar(20)  NOT NULL,              -- banner, native, social_bar, popunder, smartlink, custom
  zone        varchar(40)  NOT NULL,              -- where on the site: site_global, sidebar, map_bottom, article_top, article_bottom
  device      varchar(10)  NOT NULL DEFAULT 'all',-- all, desktop, mobile
  code        text         NOT NULL,              -- the network's HTML/JS code; for a smartlink: its URL
  link_text   varchar(100),                       -- smartlink only: the text of the link visitors see
  width       integer,                            -- banner size in pixels (empty = fits its content)
  height      integer,
  network_id  varchar(40),                        -- the unit's id in the network's dashboard, e.g. 32996884
  enabled     boolean      NOT NULL DEFAULT true,
  sort_order  integer      NOT NULL DEFAULT 0,    -- several units in one zone: smaller first
  created_by  integer REFERENCES admins(id) ON DELETE SET NULL,
  created_at  timestamptz  NOT NULL DEFAULT now(),
  updated_at  timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT chk_ad_units_format CHECK (format IN ('banner', 'native', 'social_bar', 'popunder', 'smartlink', 'custom')),
  CONSTRAINT chk_ad_units_device CHECK (device IN ('all', 'desktop', 'mobile')),
  CONSTRAINT chk_ad_units_code CHECK (char_length(code) <= 20000),
  CONSTRAINT chk_ad_units_size CHECK ((width IS NULL OR width BETWEEN 1 AND 2000) AND (height IS NULL OR height BETWEEN 1 AND 2000))
);

CREATE INDEX IF NOT EXISTS idx_ad_units_zone ON ad_units (zone, sort_order, id);
