// Fills the land_areas table: the real coastline and islands around the seas we watch for fires (config/seaFires.ts).
// The sea fire check uses it to drop heat on land. country_borders alone isn't enough: its shapes are simple,
// so they miss islands (Kharg, Kish, Abu Musa…) and areas like Somaliland and Northern Cyprus.
// Only land vs sea: no countries here, so nothing political.
//   npm run import:land
// Run it once per database, and again after adding a sea to SEA_AREAS. Safe to run again: it starts from empty.
import 'dotenv/config';
import { db } from '../src/config/db';
import { SEA_AREAS } from '../src/config/seaFires';

// Natural Earth (free, public domain), most detailed version: the land, and the small islands it keeps apart
const FILES = [
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson',
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_minor_islands.geojson',
];

// Each sea's box, 1 degree bigger on every side, so land just outside a box still counts
const BOXES = SEA_AREAS.map(({ box: [w, s, e, n] }) => `ST_MakeEnvelope(${w - 1}, ${s - 1}, ${e + 1}, ${n + 1}, 4326)`);

async function main() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS land_areas (
      id   serial PRIMARY KEY,
      geom geometry(Polygon, 4326) NOT NULL
    )`);
  await db.query('CREATE INDEX IF NOT EXISTS idx_land_areas_geom ON land_areas USING gist (geom)');
  await db.query('TRUNCATE land_areas');

  let pieces = 0;
  for (const url of FILES) {
    console.log(`Downloading ${url.split('/').pop()}…`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
    const geojson = await res.json();

    for (const feature of geojson.features) {
      // For each sea box this land touches (&& = the boxes overlap, a fast check):
      // ST_Intersection keeps only the part inside the box, ST_CollectionExtract(…, 3) keeps the polygons,
      // ST_Subdivide cuts it into small pieces (max 256 points), so the map index finds the nearby piece fast,
      // ST_Dump turns each piece into one row (one polygon).
      const { rowCount } = await db.query(
        `INSERT INTO land_areas (geom)
         SELECT (ST_Dump(ST_Subdivide(ST_CollectionExtract(ST_Intersection(ST_MakeValid(f.geom), b.box), 3), 256))).geom
           FROM (SELECT ST_SetSRID(ST_GeomFromGeoJSON($1), 4326) AS geom) f
           JOIN (VALUES ${BOXES.map((box) => `(${box})`).join(', ')}) AS b(box) ON f.geom && b.box`,
        [JSON.stringify(feature.geometry)],
      );
      pieces += rowCount ?? 0;
    }
  }

  console.log(`Land saved: ${pieces} pieces around ${SEA_AREAS.length} seas.`);
}

main()
  .catch((err) => {
    console.error('Land import failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => db.end());