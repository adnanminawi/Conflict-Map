// What the visitor can show / hide on the map, and the country tabs.
import type { Feature, Geometry, Position } from 'geojson'
import type { AlertType, MapEvent, MapLayer, MapLocation } from '../types'

// ---------- Show / hide ----------
export const ALWAYS_LISTED = ['US', 'RU', 'TR', 'UA']

export type Category =
  | 'rockets'
  | 'drones'
  | 'events'
  | 'fires' // fire hotspots seen by satellite (NASA FIRMS): at sea (events with icon 'fire') and on land (their own layer)
  | 'frontlines'
  | 'fighting'
  | 'explosion'
  | 'airport'
  | 'military_base'
  | 'naval_base'
  | 'air_defence'
  | 'radar'
  | 'missile_base'
  | 'units' // military units (ORBAT symbols)

export type Visible = Record<Category, boolean>

// Everything is shown when the page opens
export const ALL_VISIBLE: Visible = {
  rockets: true,
  drones: true,
  events: true,
  fires: true,
  frontlines: true,
  fighting: true,
  explosion: true,
  airport: true,
  military_base: true,
  naval_base: true,
  air_defence: true,
  radar: true,
  missile_base: true,
  units: true,
}

// Which siren types each switch controls ('other' goes with rockets)
export function visibleAlertTypes(visible: Visible): AlertType[] {
  const types: AlertType[] = []
  if (visible.rockets) types.push('rockets', 'other')
  if (visible.drones) types.push('drone')
  return types
}

// True if this shape's switch is on.
// Fighting / explosion icons have their own switch. Everything else (areas, lines, arrows, text) is "frontlines".
export function keepShape(feature: Feature, visible: Visible): boolean {
  const icon = feature.properties?.icon
  if (icon === 'fighting') return visible.fighting
  if (icon === 'explosion') return visible.explosion
  return visible.frontlines
}

// ---------- Base groups (the map key's rows for bases) ----------

// The usual row name of each base type, for bases with no group
export const BASE_TYPE_LABELS: Record<string, string> = {
  military_base: 'Military bases',
  airport: 'Airports',
  naval_base: 'Naval bases',
  air_defence: 'Air defence',
  radar: 'Radars',
  missile_base: 'Missile bases',
  civilian_site: 'Civilian sites',
}

// One row of bases in the map key: an imported folder ("IRGC missile bases"), or a type for bases with no group
export interface LegendGroup {
  key: string // the name in lower case: "Air Bases" and "air bases" are one row
  name: string
  count: number
  icons: { iconId: number; typeCode: string }[] // its pictures, most used first (iconId 0 = the type's usual icon)
}

// A base's row in the map key: its group, else its type ("Airports")
export function baseGroupName(l: MapLocation): string {
  return l.group_name?.trim() || BASE_TYPE_LABELS[l.type_code] || l.type_name
}

export const groupKey = (name: string) => name.toLowerCase()

// The rows of the selected country's bases, in the order of the imported file: an import saves the bases
// folder by folder, so the row whose first base was saved first comes first (its smallest id)
export function baseGroups(locations: MapLocation[], country: string, maxIcons: number): LegendGroup[] {
  const groups = new Map<string, { name: string; count: number; firstId: number; icons: Map<string, number> }>()
  for (const l of locations) {
    if (!inCountry(l.country_code, country)) continue
    const name = baseGroupName(l)
    const group = groups.get(groupKey(name)) ?? { name, count: 0, firstId: l.id, icons: new Map() }
    group.count++
    group.firstId = Math.min(group.firstId, l.id)
    const icon = `${l.icon_id ?? 0}|${l.type_code}` // a picture of its own, or its type's icon
    group.icons.set(icon, (group.icons.get(icon) ?? 0) + 1)
    groups.set(groupKey(name), group)
  }
  return [...groups.entries()]
    .sort((a, b) => a[1].firstId - b[1].firstId)
    .map(([key, g]) => ({
      key,
      name: g.name,
      count: g.count,
      icons: [...g.icons.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, maxIcons)
        .map(([icon]) => ({ iconId: Number(icon.split('|')[0]), typeCode: icon.split('|')[1] })),
    }))
}

// ---------- Sides ----------

export interface LegendSide {
  id: number
  name: string
  color: string
  layers: string[] // this side's layer names in the country, e.g. ["Taiz front", "Mocha front"]
}

// The sides that have layers in this country (each once, sorted by name). Empty for the "All" tab.
export function sidesInCountry(layers: MapLayer[], country: string): LegendSide[] {
  if (country === ALL) return []
  const found = new Map<number, LegendSide>()
  for (const l of layers) {
    if (l.country_code !== country || l.side_id === null) continue // a layer without a side has no row in the key
    const side = found.get(l.side_id) ?? { id: l.side_id, name: l.side_name ?? '', color: l.side_color, layers: [] }
    side.layers.push(l.name)
    found.set(l.side_id, side)
  }
  for (const side of found.values()) side.layers.sort((a, b) => a.localeCompare(b))
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name))
}

// ---------- Countries ----------

export const ALL = 'ALL' // the "All" tab

// Siren alerts come from the Israeli list, so they belong to this tab
export const ALERTS_COUNTRY = 'IL'

// "YE" → "Yemen" (built into the browser, no list to maintain)
const names = new Intl.DisplayNames(['en'], { type: 'region' })
export function countryName(code: string): string {
  try {
    return names.of(code) ?? code
  } catch {
    return code // not a real country code
  }
}

// The tabs: every country that has bases, events or frontlines, plus Israel for the alerts. Sorted by name.
export function findCountries(locations: MapLocation[], events: MapEvent[], layers: MapLayer[]): string[] {
  const codes = new Set<string>([ALERTS_COUNTRY, ...ALWAYS_LISTED])
  for (const item of [...locations, ...events, ...layers]) {
    if (item.country_code) codes.add(item.country_code)
  }
  return [...codes].sort((a, b) => countryName(a).localeCompare(countryName(b)))
}

// True if this item belongs to the selected tab
export function inCountry(itemCountry: string | null, selected: string): boolean {
  return selected === ALL || itemCountry === selected
}

// ---------- Zoom to a country ----------

// Calls fn for every [lng, lat] of a shape
function eachPosition(geometry: Geometry, fn: (p: Position) => void) {
  if (geometry.type === 'Point') fn(geometry.coordinates)
  else if (geometry.type === 'LineString') geometry.coordinates.forEach(fn)
  else if (geometry.type === 'MultiLineString' || geometry.type === 'Polygon') geometry.coordinates.flat().forEach(fn)
  else if (geometry.type === 'MultiPolygon') geometry.coordinates.flat(2).forEach(fn)
}

// Israel's box, for when there is no other data there (the alerts can come and go)
const ISRAEL_BOX: [number, number, number, number] = [34.2, 29.45, 35.9, 33.35]

// The box [west, south, east, north] around everything of this country. null = nothing to zoom to.
export function countryBox(
  country: string,
  locations: MapLocation[],
  events: MapEvent[],
  layers: MapLayer[],
): [number, number, number, number] | null {
  let box: [number, number, number, number] | null = country === ALERTS_COUNTRY ? [...ISRAEL_BOX] : null
  const add = ([lng, lat]: Position) => {
    if (!box) box = [lng, lat, lng, lat]
    else box = [Math.min(box[0], lng), Math.min(box[1], lat), Math.max(box[2], lng), Math.max(box[3], lat)]
  }

  locations.filter((l) => l.country_code === country).forEach((l) => add([l.lng, l.lat]))
  events.filter((e) => e.country_code === country).forEach((e) => add([e.lng, e.lat]))
  layers
    .filter((l) => l.country_code === country)
    .forEach((l) => l.geojson.features.forEach((f) => eachPosition(f.geometry, add)))

  return box
}