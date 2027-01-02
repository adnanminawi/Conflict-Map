// Bases, airports and naval bases, drawn by the map itself (not as HTML images).
// Every base shows on its own, with its icon (from its KMZ file, else its type's icon) at every zoom.
// Drawn on the map's canvas, so thousands of them stay smooth.
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource } from 'maplibre-gl'
import type { MapLocation } from '../types'
import { buildPopup } from './popup'
import { arePopupsEnabled } from './shapesLayer'
import { getPickHandler } from './pickMode'
import airportIcon from '../assets/icons/airport.png'
import militaryBaseIcon from '../assets/icons/military_base.png'
import navalBaseIcon from '../assets/icons/naval_base.png'
import airDefenceIcon from '../assets/icons/air_defence.png'
import radarIcon from '../assets/icons/radar.png'
import missileBaseIcon from '../assets/icons/missile_base.png'
import civilianSiteIcon from '../assets/icons/civilian_site.png'

// Which picture to use for each location type (the map knows them by these names)
const ICONS: Record<string, string> = {
  airport: airportIcon,
  military_base: militaryBaseIcon,
  naval_base: navalBaseIcon,
  air_defence: airDefenceIcon,
  radar: radarIcon,
  missile_base: missileBaseIcon,
  civilian_site: civilianSiteIcon, // grey building: civil airports and ports, factories, government buildings…
}

// Called after a visitor clicks a base and its popup opens. MapPage uses it to show an air defence site's range,
// and listens to the popup's 'close' to hide it again.
let baseClickHandler: ((id: number, popup: maplibregl.Popup) => void) | null = null
export function setBaseClickHandler(handler: typeof baseClickHandler) {
  baseClickHandler = handler
}

// Clickable layers. shapesLayer.ts and alertsLayer.ts skip clicks on these, so a click on a base doesn't also open a frontline's popup.
const LOCATION_LAYERS = ['locations-icons']



export async function setupLocationLayers(map: maplibregl.Map) {
  // 1. The 3 icons (128 px pictures, shown smaller by icon-size below)
  for (const [type, url] of Object.entries(ICONS)) {
    const image = await map.loadImage(url)
    if (!map.hasImage(`loc-${type}`)) map.addImage(`loc-${type}`, image.data)
  }

  // 2. The data
  map.addSource('locations', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  })

  // 3. Each base: its icon, at every zoom (small when zoomed out, bigger when zoomed in)
  map.addLayer({
    id: 'locations-icons',
    type: 'symbol',
    source: 'locations',
    layout: {
      // A base with its own icon from a KMZ → that picture (fileIcons.ts). Otherwise the icon of its type.
      'icon-image': [
        'case',
        ['>', ['get', 'icon_id'], 0],
        ['concat', 'file-icon-128-', ['to-string', ['get', 'icon_id']]],
        ['concat', 'loc-', ['get', 'type']],
      ],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 3, 0.09, 5, 0.12, 7, 0.16, 9, 0.22, 12, 0.27],
      'icon-allow-overlap': true, // show every base, even when they overlap
    },
  })

  // Events are drawn on top of bases: if the click is on an event, only the event reacts
  const onEvent = (point: maplibregl.PointLike) =>
    map.getLayer('events-pins') !== undefined && map.queryRenderedFeatures(point, { layers: ['events-pins'] }).length > 0

  // 4. Click a base → its popup
  const onBaseClick = (e: maplibregl.MapLayerMouseEvent) => {
    if (onEvent(e.point)) return
    const base = e.features?.[0]
    if (!base) return
    const p = base.properties
    // The admin is editing on the map: pick this base instead of opening its popup
    const pick = getPickHandler()
    if (pick) return pick('location', p.id)
    if (!arePopupsEnabled()) return
    const popup = new maplibregl.Popup({ offset: 14 })
      .setLngLat((base.geometry as GeoJSON.Point).coordinates as [number, number])
      .setDOMContent(buildPopup(p.name, p.type_name, [p.system || null, p.country_code, p.description]))
      .addTo(map)
    baseClickHandler?.(p.id, popup)
  }
  map.on('click', 'locations-icons', onBaseClick)

  // 5. Hand cursor over bases
  for (const id of LOCATION_LAYERS) {
    map.on('mouseenter', id, () => (arePopupsEnabled() || getPickHandler()) && (map.getCanvas().style.cursor = 'pointer'))
    map.on('mouseleave', id, () => (arePopupsEnabled() || getPickHandler()) && (map.getCanvas().style.cursor = ''))
  }
}

// Shows these bases (already filtered by type and country).
// systems: air defence sites' system label by weapon id, e.g. 21 → "Iron Dome · 70 km" (shown in the popup)
export function showLocations(map: maplibregl.Map, locations: MapLocation[], systems: Map<number, string> = new Map()) {
  const source = map.getSource('locations') as GeoJSONSource | undefined
  if (!source) return
  source.setData({
    type: 'FeatureCollection',
    features: locations.map((l) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [l.lng, l.lat] },
      properties: {
        id: l.id,
        name: l.name,
        type: ICONS[l.type_code] ? l.type_code : 'military_base', // unknown type → the base icon
        type_name: l.type_name,
        country_code: l.country_code,
        description: l.description ?? '',
        system: l.weapon_id ? systems.get(l.weapon_id) ?? '' : '',
        icon_id: l.icon_id ?? 0, // 0 = no icon of its own
      },
    })),
  })
}