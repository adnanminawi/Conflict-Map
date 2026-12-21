-- The map timeline (‹ date ›): see the frontlines as they were on any past date.
-- Run once, before restarting the backend:  psql ... -f sql/timeline.sql   (safe to run twice)

-- Fast "the newest version of this layer on or before a date" (the timeline asks it on every click)
CREATE INDEX IF NOT EXISTS idx_map_layers_name_date ON map_layers (name, snapshot_date DESC);

-- When the shapes of a version last changed. It is part of the version's address (/api/layers/version/12?v=…),
-- so when an admin uploads the same layer + date again, the address changes and browsers fetch the new shapes
-- instead of the copy they keep for a year.
ALTER TABLE map_layers ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
