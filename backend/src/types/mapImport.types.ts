// The "Import map" tab: one KML with bases, frontlines and strikes, sorted folder by folder.

// Where a folder's items go
export type FolderAction = 'bases' | 'layer' | 'events' | 'skip';
export const FOLDER_ACTIONS: FolderAction[] = ['bases', 'layer', 'events', 'skip'];

// Step 1 (preview): one folder of the file, with our guesses. Nothing is saved.
export interface PreviewFolder {
  index: number; // the folder's position in the file (the import refers to folders by it)
  name: string; // "القواعد العسكرية", or "(no folder)"
  points: number; // pins
  areas: number;
  lines: number;
  action: FolderAction; // our guess
  baseTypes: Record<string, number>; // pins per base type read from their name / icon, e.g. { airport: 6 }
  unclear: number; // pins with no type found: they get the folder's type (typeCode)
  fileIcons: number;
  typeCode: string; // the type for unclear pins (guessed from the folder's name, else military_base)
  // Air defence / radar pins: how many were found in the weapons table (their range shows),
  // and the ones missing from it by name, e.g. { 'SA-2': 28 } (add them in the Weapons tab first)
  systems: { linked: number; missing: Record<string, number> };
  countries: Record<string, number>; // pins per country found from the borders, e.g. { YE: 36, SA: 2 }
  layerName: string; // frontlines: the layer name (the folder's name). Every folder is a layer without a side.
  groupName: string; // bases: their group in the map key (the folder's own name, without its parent folders)
  civilian: boolean; // the folder (or a parent folder) says civilian: every pin gets typeCode, whatever its name or icon
}

export interface MapImportPreview {
  found: number; // all placemarks in the file
  folders: PreviewFolder[];
}

// Step 2 (import): what the admin chose for one folder
export interface FolderChoice {
  index: number;
  action: FolderAction;
  typeCode?: string; // bases: the type for unclear pins
  fileCountry?: boolean; // bases / events: true = every pin gets the file's country (not the one found from the borders)
  layerName?: string; // layer
  groupName?: string; // bases: their group in the map key; "" = none (they show under their type)
  eventTypeId?: number; // events
}

// What the import did
export interface MapImportResult {
  // linked = air defence / radar sites linked to their system; missing = systems not in the weapons table, e.g. { 'SA-2': 28 }
  // regrouped = bases already on the map (duplicates) that got this import's group in the map key
  bases: { saved: number; duplicates: number; regrouped: number; linked: number; missing: Record<string, number>; byType: Record<string, number> };
  layers: { name: string; replaced: boolean; areas: number; lines: number; icons: number }[];
  events: { saved: number; duplicates: number };
  skipped: number; // placemarks in "skip" folders, plus lines / areas in bases or strikes folders
  invalid: number; // pins with bad coordinates (or at 0,0)
  fileIcons: number; // bases and frontline pins that got their icon from the KMZ
}