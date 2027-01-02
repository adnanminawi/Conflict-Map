-- The few rows the backend looks up by their code: event, base, weapon and alert types.
-- Without them a new database can't save an event or a base. Run after baseline.sql, only on a NEW database
-- (setup.sql does it). It holds no real data: no events, places, news or accounts.
--
--   GUESS = the code is used by the backend or the site, but the text (name, icon or colour) is not in the repository.
--
-- The countries table stays empty: its names are only in the live database. README.md says what to do.

BEGIN;

-- The first 6 are from the old MySQL dump
INSERT INTO event_types (code, name, icon, color) VALUES
  ('missile_strike', 'Missile strike',          'missile',   '#E53935'),
  ('drone_strike',   'Drone strike',            'drone',     '#FB8C00'),
  ('airstrike',      'Airstrike',               'jet',       '#8E24AA'),
  ('interception',   'Interception',            'shield',    '#1E88E5'),
  ('naval_incident', 'Naval incident',          'ship',      '#00897B'),
  ('explosion',      'Explosion',               'explosion', '#6D4C41'),
  ('sea_fire',       'Fire at sea (satellite)', 'fire',      '#FF6D00'); -- GUESS: the colour. land-fires.sql renames it

-- The first 3 are from the old MySQL dump. civilian-sites.sql adds civilian_site.
INSERT INTO location_types (code, name, icon) VALUES
  ('military_base', 'Military base', 'base'),
  ('airport',       'Airport',       'airport'),
  ('naval_base',    'Naval base',    'anchor'),
  ('air_defence',   'Air defence',   'air_defence'),   -- GUESS: the icon
  ('radar',         'Radar',         'radar'),         -- GUESS: the icon
  ('missile_base',  'Missile base',  'missile_base');  -- GUESS: the name and icon

-- The live database may have more weapon types
INSERT INTO weapon_types (code, name) VALUES
  ('launcher',    'Missile launcher'),
  ('air_defence', 'Air defence'), -- GUESS: the name
  ('radar',       'Radar'),       -- GUESS: the name
  ('drone',       'Drone'),       -- GUESS: the name
  ('fighter',     'Fighter jet'); -- GUESS: the name

INSERT INTO alert_types (code, name) VALUES
  ('rockets', 'Rocket alert'), -- GUESS: the name
  ('drone',   'Drone alert'),  -- GUESS: the name
  ('other',   'Other alert');  -- GUESS: the name

COMMIT;
