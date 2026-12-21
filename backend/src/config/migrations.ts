import { db } from './db';

// Tables the backend creates by itself when it starts, so a new feature works after a deploy
// without running a .sql file by hand. Every statement is "IF NOT EXISTS": running it on every start does nothing
// once the table is there. (sql/ads.sql holds the same statements, to run by hand if you prefer.)
const MIGRATIONS: { name: string; sql: string }[] = [
  {
    name: 'ad_units',
    sql: `
      CREATE TABLE IF NOT EXISTS ad_units (
        id          serial PRIMARY KEY,
        name        varchar(100) NOT NULL,
        format      varchar(20)  NOT NULL,
        zone        varchar(40)  NOT NULL,
        device      varchar(10)  NOT NULL DEFAULT 'all',
        code        text         NOT NULL,
        link_text   varchar(100),
        width       integer,
        height      integer,
        network_id  varchar(40),
        enabled     boolean      NOT NULL DEFAULT true,
        sort_order  integer      NOT NULL DEFAULT 0,
        created_by  integer REFERENCES admins(id) ON DELETE SET NULL,
        created_at  timestamptz  NOT NULL DEFAULT now(),
        updated_at  timestamptz  NOT NULL DEFAULT now(),
        CONSTRAINT chk_ad_units_format CHECK (format IN ('banner', 'native', 'social_bar', 'popunder', 'smartlink', 'custom')),
        CONSTRAINT chk_ad_units_device CHECK (device IN ('all', 'desktop', 'mobile')),
        CONSTRAINT chk_ad_units_code CHECK (char_length(code) <= 20000),
        CONSTRAINT chk_ad_units_size CHECK ((width IS NULL OR width BETWEEN 1 AND 2000) AND (height IS NULL OR height BETWEEN 1 AND 2000))
      );
      CREATE INDEX IF NOT EXISTS idx_ad_units_zone ON ad_units (zone, sort_order, id);
    `,
  },
];

// Runs them in order. One that fails is logged and skipped: the rest of the API keeps working
// (only the feature that needs that table shows an error).
export async function runMigrations(): Promise<void> {
  for (const m of MIGRATIONS) {
    try {
      await db.query(m.sql);
    } catch (err) {
      console.error(`Could not create the table "${m.name}":`, (err as Error).message);
    }
  }
}
