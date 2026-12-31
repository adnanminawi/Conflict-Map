// Bases, airports, air defence sites… on the map (GET /api/locations) and the admin's forms for them.

// Same shape as GET /api/locations returns.
export interface MapLocation {
  id: number
  name: string
  country_code: string
  description: string | null
  lng: number
  lat: number
  type_code: string // 'military_base' | 'airport' | 'naval_base' | 'air_defence' | 'radar' | 'missile_base' | 'civilian_site'
  type_name: string
  icon: string
  weapon_id: number | null // air defence / radar sites: the system there (null = none)
  icon_id: number | null // its icon from a KMZ file (null = the icon of its type)
  group_name: string | null // its group in the map key, e.g. "IRGC missile bases" (null = shown under its type)
}

// Location types for the KML import dropdown (GET /api/locations/types).
export interface LocationType {
  id: number
  code: string // 'military_base', 'airport', 'air_defence'…
  name: string
}

// What the admin sends to add or change one base on the map (POST / PUT /api/locations)
export interface LocationInput {
  type: string // a location type code, e.g. 'air_defence'
  name: string
  country_code: string
  description: string | null
  lat: number
  lng: number
  weapon_id: number | null // the system at this site (air defence / radar only)
  icon_id: number | null // its own icon (a saved picture), null = the icon of its type
  group_name: string | null // its row in the map key, null = under its type
}

// What the admin sends to import a KML/KMZ file of bases / airports.
export interface KmlImportInput {
  file: File
  type: string // location type code, e.g. 'military_base'
  country: string // 2-letter code, e.g. 'IR'
  dryRun: boolean // true = preview only, nothing is saved
}

// What a KML import did, or would do in a preview (POST /api/locations/import).
export interface ImportSummary {
  dryRun: boolean
  found: number
  saved: number
  duplicates: number
  notPoints: number
  invalid: number
  autoNamed: number
  byType: Record<string, number> // saved per type name, e.g. { "Air defence": 105, "Radar": 19 }
  guessed: number // got their type from their name / folder; the rest got the chosen type
  linked: number // air defence / radar sites linked to their system by name (e.g. "ID" → Iron Dome)
  noSystem: number // air defence / radar sites with no system (no name matched)
  fileIcons: number // sites that keep the icon from their KMZ file
} 