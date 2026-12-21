import type { FeatureCollection } from 'geojson';

// The latest version of one layer, for the public map (GET /api/layers).
export interface MapLayer {
  id: number;
  name: string; // e.g. "Taiz front"
  side_id: number;
  side_name: string; // "Houthis"
  side_color: string; // "#A52714"
  country_code: string; // "YE" — comes from the side
  snapshot_date: string; // "2026-10-24" — the date this version shows
  hidden: boolean; // the admin hid it (only the admin's list has hidden layers)
  geojson: FeatureCollection;
}

// One saved version, for the admin list (GET /api/layers/versions). No geojson: it can be big.
export interface LayerVersion {
  id: number;
  name: string;
  side_id: number;
  side_name: string;
  side_color: string;
  country_code: string;
  snapshot_date: string;
  shape_count: number;
  hidden: boolean; // the admin hid this layer from the public map
  created_by_username: string;
}

// What the map editor sends: shapes drawn on the map (POST /api/layers).
export interface SaveLayerInput {
  name: string;
  sideId: number;
  snapshotDate: string; // "YYYY-MM-DD"
  features: unknown[]; // checked and cleaned by utils/shapes.ts before saving
}

// What the admin sends to upload a KML/KMZ layer.
export interface ImportLayerInput {
  file: Buffer;
  fileName: string;
  name: string;
  sideId: number;
  snapshotDate: string; // "YYYY-MM-DD"
}

// What a save or upload did.
export interface SaveLayerResult {
  id: number;
  replaced: boolean; // true = a version with the same name + date existed and was overwritten
  areas: number;
  lines: number;
  icons: number; // icons + text labels
}
// ---------- The timeline (‹ date ›) ----------

// A date on which a layer of this country changed (GET /api/layers/dates)
export interface TimelineDate {
  date: string; // "2025-03-10"
  country_code: string; // "YE"
}

// The version of one layer showing on a date (GET /api/layers/at?date=…). Its shapes: GET /api/layers/version/:id?v=stamp
export interface TimelineVersion {
  id: number;
  name: string;
  side_id: number;
  side_name: string;
  side_color: string;
  country_code: string;
  snapshot_date: string; // the date of this version ("last update")
  stamp: number; // when its shapes last changed (seconds): changes the address when they change
}
