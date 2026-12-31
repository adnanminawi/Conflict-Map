// Import map: one KML/KMZ file with bases, frontlines and strikes (POST /api/map-import).

// Where a folder's items go
export type FolderAction = 'bases' | 'layer' | 'events' | 'skip'

// One folder of the file, with the backend's guesses (POST /api/map-import/preview)
export interface PreviewFolder {
  index: number
  name: string
  points: number
  areas: number
  lines: number
  action: FolderAction
  baseTypes: Record<string, number> // pins per base type, e.g. { airport: 6 }
  unclear: number // pins with no type: they get typeCode
  fileIcons: number // pins whose icon is a picture inside the KMZ
  typeCode: string
  // Air defence / radar pins: found in Weapons (their range shows), and the systems missing from it, e.g. { 'SA-2': 28 }
  systems: { linked: number; missing: Record<string, number> }
  countries: Record<string, number> // pins per country, e.g. { YE: 40, SA: 1 }
  layerName: string // every folder is a layer without a side
  groupName: string // bases: their group in the map key (the folder's own name)
  civilian: boolean // the folder (or a parent) says civilian: every pin gets typeCode (Civilian site), whatever its name or icon
}

export interface MapImportPreview {
  found: number
  folders: PreviewFolder[]
}

// What the admin chose for one folder
export interface FolderChoice {
  index: number
  action: FolderAction
  typeCode?: string
  fileCountry?: boolean
  layerName?: string
  groupName?: string // bases: their group in the map key ("" = none: they show under their type)
  eventTypeId?: number | null
}

export interface MapImportResult {
  bases: { saved: number; duplicates: number; regrouped: number; linked: number; missing: Record<string, number>; byType: Record<string, number> }
  layers: { name: string; replaced: boolean; areas: number; lines: number; icons: number }[]
  events: { saved: number; duplicates: number }
  skipped: number
  invalid: number
  fileIcons: number // bases and frontline pins that got their icon from the KMZ
}