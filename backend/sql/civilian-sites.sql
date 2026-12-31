-- A new base type: "Civilian site" (civil airports and ports, factories, government buildings, oil and gas…).
-- The Import map tab gives it to every pin of a folder whose name (or a parent folder's name) says civilian
-- ("مدنية", "civil"), so civilian places are never saved as military bases.
-- Run once, BEFORE restarting the backend:  psql ... -f sql/civilian-sites.sql   (safe to run twice)

INSERT INTO location_types (code, name, icon)
SELECT 'civilian_site', 'Civilian site', 'civilian_site'
 WHERE NOT EXISTS (SELECT 1 FROM location_types WHERE code = 'civilian_site');
