// Bases, airports and naval bases, drawn by the map itself (not as HTML images).
// Every base shows on its own. With the Group button on (clusterControl.ts), nearby ones merge into a circle
// with a number when zoomed out; click it to zoom in.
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
const LOCATION_LAYERS = ['locations-clusters', 'locations-dots', 'locations-icons']

// Zoomed out, a base is a small coloured dot (thousands of icons on top of each other look like a mess).
// From this zoom on, the dot becomes its icon.
const ICONS_FROM_ZOOM = 7



export async function setupLocationLayers(map: maplibregl.Map) {
  // 1. The 3 icons (128 px pictures, shown smaller by icon-size below)
  for (const [type, url] of Object.entries(ICONS)) {
    const image = await map.loadImage(url)
    if (!map.hasImage(`loc-${type}`)) map.addImage(`loc-${type}`, image.data)
  }

  // 2. The data. Grouping starts off: the Group button turns it on (clusterControl.ts).
  map.addSource('locations', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
    cluster: false,
  })

  // 3. Clusters: a circle, bigger when it holds more bases
  map.addLayer({
    id: 'locations-clusters',
    type: 'circle',
    source: 'locations',
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': 'rgba(14, 18, 23, 0.9)',
      'circle-stroke-color': '#e6e9ee',
      'circle-stroke-width': 1.5,
      'circle-radius': ['step', ['get', 'point_count'], 14, 10, 17, 50, 21, 200, 26],
    },
  })

  // 4. The number inside each cluster ("48", "1.2k")
  map.addLayer({
    id: 'locations-count',
    type: 'symbol',
    source: 'locations',
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-font': ['Noto Sans Regular'], // the map's own fonts (MapTiler)
      'text-size': 12,
      'text-allow-overlap': true,
    },
    paint: { 'text-color': '#ffffff' },
  })

  // 5a. Single bases zoomed out: a small dot in the colour of their type, with a thin white edge
  map.addLayer({
    id: 'locations-dots',
    type: 'circle',
    source: 'locations',
    filter: ['!', ['has', 'point_count']],
    maxzoom: ICONS_FROM_ZOOM,
    paint: {
      // Each type gets the main colour of its icon, so a dot and its icon match
      'circle-color': [
        'match', ['get', 'type'],
        'airport', '#1060c0',
        'naval_base', '#008088',
        'air_defence', '#a81050',
        'radar', '#405860',
        'missile_base', '#d84010',
        'civilian_site', '#5b6670',
        '#287830', // military_base (and anything else)
      ],
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 2.5, 6, 3.5, 8, 4.5],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 1,
    },
  })

  // 5b. Single bases zoomed in: their icon (from zoom 8 on)
  map.addLayer({
    id: 'locations-icons',
    type: 'symbol',
    source: 'locations',
    filter: ['!', ['has', 'point_count']],
    minzoom: ICONS_FROM_ZOOM,
    layout: {
      // A base with its own icon from a KMZ → that picture (fileIcons.ts). Otherwise the icon of its type.
      'icon-image': [
        'case',
        ['>', ['get', 'icon_id'], 0],
        ['concat', 'file-icon-128-', ['to-string', ['get', 'icon_id']]],
        ['concat', 'loc-', ['get', 'type']],
      ],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 6, 0.13, 7, 0.16, 9, 0.22, 12, 0.27],
      'icon-allow-overlap': true, // show every base, even when they overlap
    },
  })

  // Events are drawn on top of bases: if the click is on an event, only the event reacts
  const onEvent = (point: maplibregl.PointLike) =>
    map.getLayer('events-pins') !== undefined && map.queryRenderedFeatures(point, { layers: ['events-clusters', 'events-pins'] }).length > 0

  // 6. Click a cluster → zoom in until it splits
  map.on('click', 'locations-clusters', async (e) => {
    // Measuring, placing a weapon or drawing frontlines: the click is for that. Editing bases: clusters still zoom.
    if ((!arePopupsEnabled() && !getPickHandler()) || onEvent(e.point)) return
    const cluster = e.features?.[0]
    if (!cluster) return
    const source = map.getSource('locations') as GeoJSONSource
    const zoom = await source.getClusterExpansionZoom(cluster.properties.cluster_id)
    map.easeTo({ center: (cluster.geometry as GeoJSON.Point).coordinates as [number, number], zoom })
  })

  // 7. Click a base (dot or icon) → its popup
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
  map.on('click', 'locations-dots', onBaseClick)
  map.on('click', 'locations-icons', onBaseClick)

  // 8. Hand cursor over clusters and bases
  for (const id of LOCATION_LAYERS) {
    map.on('mouseenter', id, () => (arePopupsEnabled() || getPickHandler()) && (map.getCanvas().style.cursor = 'pointer'))
    map.on('mouseleave', id, () => (arePopupsEnabled() || getPickHandler()) && (map.getCanvas().style.cursor = ''))
  }
}

// Shows these bases (already filtered by type and country). They are grouped only when the Group button is on.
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