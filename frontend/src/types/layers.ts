// Frontline / area layers and the sides of each conflict (GET /api/sides, /api/layers).

import type { Feature, FeatureCollection } from 'geojson'

// One side of a conflict in a country, e.g. Yemen → Houthis (GET /api/sides).
export interface Side {
  id: number
  country_code: string // "YE"
  name: string // "Houthis"
  color: string // "#A52714" — legend dot + the editor's default color
}

// What the admin sends to create a side (POST /api/sides).
export interface NewSide {
  country: string // 2 letters
  name: string
  color: string // "#RRGGBB"
}

// The newest version of one layer (GET /api/layers).
export interface MapLayer {
  id: number
  name: string // e.g. "Taiz front"
  side_id: number
  side_name: string // "Houthis"
  side_color: string // "#A52714"
  country_code: string // "YE" — comes from the side
  snapshot_date: string // "2026-10-24"
  hidden?: boolean // the admin hid it from the public map (only in the admin's list)
  geojson: FeatureCollection
}

// One saved version, for the admin list (GET /api/layers/versions).
export interface LayerVersion {
  id: number
  name: string
  side_id: number
  side_name: string
  side_color: string
  country_code: string
  snapshot_date: string
  shape_count: number
  hidden: boolean // the admin hid this layer from the public map
  created_by_username: string
}

// What the admin sends to upload a layer.
export interface LayerImportInput {
  file: File
  name: string
  sideId: number
  date: string // "YYYY-MM-DD"
}

// What the map editor sends (POST /api/layers).
export interface SaveLayerInput {
  name: string
  side_id: number
  date: string // "YYYY-MM-DD"
  features: Feature[]
}

// What a save or upload did (POST /api/layers and /api/layers/import).
export interface SaveLayerResult {
  id: number
  replaced: boolean // same name + date existed → it was overwritten
  areas: number
  lines: number
  icons: number // icons + text labels
}

// ---------- The timeline (‹ date ›) ----------

// A date on which a layer of this country changed (GET /api/layers/dates)
export interface TimelineDate {
  date: string // "2025-03-10"
  country_code: string // "YE"
}

// The version of one layer showing on a date (GET /api/layers/at?date=…). Its shapes: fetchLayerVersion()
export interface TimelineVersion {
  id: number
  name: string
  side_id: number
  side_name: string
  side_color: string
  country_code: string
  snapshot_date: string // the date of this version ("last update")
  stamp: number // when its shapes last changed: part of the address, so a changed version is fetched again
}
