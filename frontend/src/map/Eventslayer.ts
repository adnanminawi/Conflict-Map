// Confirmed events (strikes, attacks…), drawn by the map itself, like the bases.
// Every event shows on its own (no grouping).
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource } from 'maplibre-gl'
import type { MapEvent } from '../types'
import { imageUrl } from '../api/images'
import { arePopupsEnabled } from './shapesLayer'
import { getPickHandler } from './pickMode'

const DEFAULT_COLOR = '#E53935' // events without a type color

// The events on the map now, by id, so a click can find the full event for its popup
let shown = new Map<number, MapEvent>()

// "https://www.navy.mil/news/123" → "navy.mil". Not a web link → null.
function siteName(source: string): string | null {
  if (!/^https?:\/\//.test(source)) return null
  try {
    return new URL(source).hostname.replace(/^www\./, '')
  } catch {
    return null // "https://" with nothing after it: shown as plain text
  }
}

// ---------- The card (popup) of one event ----------
// Photo on top (with "Checked by our team"), or for a satellite fire nobody checked a banner that says so.
// Then: the type and "2 h ago", the title, the target and the time, the text, and the source + Zoom at the bottom.

const FIRE_COLOR = '#e0561b' // the type dot of fires (fires have no type color)

// A small piece of the card: <tag class="…">text</tag>
function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

// The card's small icons (outline style, drawn with lines)
const ICONS = {
  pin: 'M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2',
  check: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M8.5 12.5l2.5 2.5 4.5-5',
  flame: 'M12 21c-3.9 0-7-2.8-7-6.6 0-3.3 2.3-5.6 4-7.4 0 2.4 1.5 3.6 2.6 3.6C12.3 8 11.5 5.5 13.5 3c1.2 2.9 5.5 5.6 5.5 11.4 0 3.8-3.1 6.6-7 6.6z',
  link: 'M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  zoom: 'M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z M21 21l-5.2-5.2 M10.5 7.5v6 M7.5 10.5h6',
}

function icon(name: keyof typeof ICONS): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'event-card-icon')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', ICONS[name])
  svg.appendChild(path)
  return svg
}

// "40 min ago", "2 h ago", "3 days ago"
function timeAgo(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (minutes < 60) return `${Math.max(minutes, 1)} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.round(hours / 24)} days ago`
}

function eventPopup(map: maplibregl.Map, event: MapEvent): HTMLElement {
  const hasPhoto = typeof event.image_id === 'number' // not just "!== null": an old backend doesn't send it at all
  const satellite = !event.checked && event.icon === 'fire' // a fire at sea nobody checked yet
  const card = el('div', 'event-card')

  // Top: the photo with "Checked", or the satellite banner
  if (hasPhoto) {
    const top = el('div', 'event-card-photo')
    const img = el('img', '')
    img.src = imageUrl(event.image_id as number)
    img.alt = ''
    top.appendChild(img)
    if (event.checked) {
      const chip = el('span', 'event-card-chip checked')
      chip.append(icon('check'), ' Checked by our team')
      top.appendChild(chip)
    }
    card.appendChild(top)
  } else if (satellite) {
    const banner = el('div', 'event-card-banner')
    const box = el('span', 'event-card-banner-icon')
    box.appendChild(icon('flame'))
    const words = el('div', '')
    words.append(el('strong', '', 'Seen by satellite'), el('span', '', 'Not checked by our team yet'))
    banner.append(box, words)
    card.appendChild(banner)
  }

  const body = el('div', 'event-card-body')

  // The type with its color, and how long ago
  const typeLine = el('div', 'event-card-type')
  const type = el('span', 'event-card-type-name')
  const dot = el('span', 'event-card-dot')
  dot.style.background = event.icon === 'fire' ? FIRE_COLOR : (event.color ?? DEFAULT_COLOR)
  type.append(dot, event.type_name)
  typeLine.append(type, el('span', '', timeAgo(event.occurred_at)))
  body.appendChild(typeLine)

  const title = el('h3', 'event-card-title', event.title)
  title.dir = 'auto'
  body.appendChild(title)

  // Where and when
  const meta = el('div', 'event-card-meta')
  // The target (a base, a port…), when the event has one
  if (event.location_name) {
    const line = el('span', '')
    line.append(icon('pin'), event.location_name)
    meta.appendChild(line)
  }
  const when = el('span', '')
  const date = new Date(event.occurred_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  when.append(icon('clock'), `${date} (your time)`)
  meta.appendChild(when)
  body.appendChild(meta)

  if (event.description) {
    const text = el('p', 'event-card-text', event.description)
    text.dir = 'auto'
    body.appendChild(text)
  }
  card.appendChild(body)

  // Bottom: the source, and Zoom
  const footer = el('div', 'event-card-footer')
  const source = el('span', 'event-card-source')
  const from = event.source ?? (satellite ? 'NASA FIRMS' : null)
  if (from) {
    const site = siteName(from)
    if (site) {
      // A link: show only the site's name ("navy.mil"), open it in a new tab
      const link = el('a', '')
      link.href = from
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.append(site, ' ', icon('link'))
      source.append('Source: ', link)
    } else {
      source.textContent = `Source: ${from}` // a name, e.g. "US Navy"
    }
  }
  const zoom = el('button', 'event-card-zoom')
  zoom.type = 'button'
  zoom.append(icon('zoom'), ' Zoom')
  zoom.onclick = () => map.flyTo({ center: [event.lng, event.lat], zoom: Math.max(map.getZoom(), 10) })
  footer.append(source, zoom)
  card.appendChild(footer)

  return card
}

// ---------- The ring around events with a card (a photo) ----------
// A gold ring that slowly grows and shrinks, so visitors notice there is more to see.
// Pins: around the pin's round head (28 px above the spot). Fire dots: around the dot, bigger when zoomed in.

const PULSE_MS = 2000 // one grow-and-shrink
const PULSE_GROW = 6 // px the ring grows
const PIN_RING = 15 // px, around the pin's head
const FIRE_RING: [zoom: number, px: number][] = [[3, 7], [6, 9], [9, 12]] // follows the dot's size (icon-size below)

let pulseFrame = 0 // requestAnimationFrame id (0 = not running)
let lastPaint = 0

// The fire ring's size at each zoom, plus `grow` px
function fireRadius(grow: number): maplibregl.ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], ...FIRE_RING.flatMap(([z, px]) => [z, px + grow])] as maplibregl.ExpressionSpecification
}

// Draws the rings `grow` px bigger and a little lighter
function paintRings(map: maplibregl.Map, grow: number) {
  const opacity = 1 - (grow / PULSE_GROW) * 0.6 // 1 → 0.4
  map.setPaintProperty('events-ring-pin', 'circle-radius', PIN_RING + grow)
  map.setPaintProperty('events-ring-pin', 'circle-stroke-opacity', opacity)
  map.setPaintProperty('events-ring-fire', 'circle-radius', fireRadius(grow))
  map.setPaintProperty('events-ring-fire', 'circle-stroke-opacity', opacity)
}

function startPulse(map: maplibregl.Map) {
  // Visitors who turned animations off in their settings get a still ring
  if (pulseFrame || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const step = (now: number) => {
    // About 25 frames a second is smooth enough for a slow ring, and lighter for phones than 60
    if (now - lastPaint > 40) {
      lastPaint = now
      const wave = (1 - Math.cos((now / PULSE_MS) * 2 * Math.PI)) / 2 // 0 → 1 → 0, smoothly
      paintRings(map, wave * PULSE_GROW)
    }
    pulseFrame = requestAnimationFrame(step)
  }
  pulseFrame = requestAnimationFrame(step)
}

function stopPulse(map: maplibregl.Map) {
  if (!pulseFrame) return
  cancelAnimationFrame(pulseFrame)
  pulseFrame = 0
  paintRings(map, 0)
}

// Draws a map pin in one color (same shape as before: a drop with a white dot).
// Drawn at double size (pixelRatio 2) so it stays sharp on phones and retina screens.
// Used by fileIcons.ts, which draws every picture the map asks for ("pin-#E53935" → a red pin).
export function drawPin(color: string) {
  const w = 54
  const h = 82
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const cx = 27
  const cy = 26
  const r = 23
  const rad = (deg: number) => (deg * Math.PI) / 180

  // The drop: round top, pointed bottom (the two straight sides touch the circle at 25° and 155°)
  ctx.beginPath()
  ctx.arc(cx, cy, r, rad(155), rad(25))
  ctx.lineTo(cx, h - 2)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)'
  ctx.stroke()

  // The white dot
  ctx.beginPath()
  ctx.arc(cx, cy, 8, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()

  return ctx.getImageData(0, 0, w, h)
}

// Fires at sea (satellite): a small red dot with a soft glow, like the fire dots on NASA's FIRMS map.
// Always red, whatever the event type's color: it reads as "a satellite saw heat here", not as a confirmed strike.
// Centered on the spot. Drawn at double size like the pins. Used by fileIcons.ts ("fire-dot").
export function drawFireDot() {
  const size = 40
  const c = size / 2 // the center
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  // The glow: red in the middle, fading to nothing at the edge
  const glow = ctx.createRadialGradient(c, c, 4, c, c, c)
  glow.addColorStop(0, 'rgba(255, 40, 20, 0.55)')
  glow.addColorStop(1, 'rgba(255, 40, 20, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, size, size)

  // The dot: bright red with a darker rim, so it shows on the light map and on the blue sea
  ctx.beginPath()
  ctx.arc(c, c, 8, 0, Math.PI * 2)
  ctx.fillStyle = '#ff2a14'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#a30d00'
  ctx.stroke()

  return ctx.getImageData(0, 0, size, size)
}

// Which picture each event gets: the red dot for icon 'fire' (fires at sea), a pin for everything else
const IS_FIRE: maplibregl.ExpressionSpecification = ['==', ['get', 'icon'], 'fire']

export function setupEventLayers(map: maplibregl.Map) {
  // 1. Pins are drawn when first needed, one per color ("pin-#E53935"): see enableFileIcons in fileIcons.ts

  // 2. The data
  map.addSource('events', {
    type: 'geojson',
    data: { type: 'FeatureCollection', features: [] },
  })

  // 4. The gold ring around events with a card (under the pins and dots, see "The ring" above)
  const ring = {
    'circle-color': 'rgba(0, 0, 0, 0)',
    'circle-stroke-color': '#d4a017',
    'circle-stroke-width': 2.5,
  }
  map.addLayer({
    id: 'events-ring-pin',
    type: 'circle',
    source: 'events',
    filter: ['all', ['get', 'card'], ['!', IS_FIRE]],
    paint: { ...ring, 'circle-radius': PIN_RING, 'circle-translate': [0, -28] }, // around the pin's head
  })
  map.addLayer({
    id: 'events-ring-fire',
    type: 'circle',
    source: 'events',
    filter: ['all', ['get', 'card'], IS_FIRE],
    paint: { ...ring, 'circle-radius': fireRadius(0) },
  })

  // 5. Single events: a pin in the event type's color, its tip on the spot.
  //    Fires at sea: the red dot instead, its center on the spot.
  map.addLayer({
    id: 'events-pins',
    type: 'symbol',
    source: 'events',
    layout: {
      'icon-image': ['case', IS_FIRE, 'fire-dot', ['concat', 'pin-', ['get', 'color']]],
      'icon-anchor': ['case', IS_FIRE, 'center', 'bottom'],
      // The red dot grows with the zoom: small when looking at the whole region, bigger close up.
      // (MapLibre wants ['zoom'] at the top of 'interpolate': the dot/pin choice goes in each step.)
      'icon-size': [
        'interpolate', ['linear'], ['zoom'],
        3, ['case', IS_FIRE, 0.55, 1],
        6, ['case', IS_FIRE, 0.8, 1],
        9, ['case', IS_FIRE, 1.1, 1],
      ],
      'icon-allow-overlap': true, // show every event, even when they overlap
    },
  })

  // 7. Click a pin → the event's card
  map.on('click', 'events-pins', (e) => {
    const event = shown.get(e.features?.[0]?.properties.id)
    if (!event) return
    // The admin is editing on the map: pick this event instead of opening its popup
    const pick = getPickHandler()
    if (pick) return pick('event', event.id)
    if (!arePopupsEnabled()) return
    // Pins: the card opens above the pin's head; fire dots: just above the dot
    const offset = event.icon === 'fire' ? 12 : 30
    const popup = new maplibregl.Popup({ offset, maxWidth: '300px', className: 'event-popup' })
      .setLngLat([event.lng, event.lat])
      .setDOMContent(eventPopup(map, event))
      .addTo(map)
    // A tall card (with a photo) near the top of the screen would be cut: slide the map down just enough.
    // Checked again when the photo has loaded, because the card grows then.
    const fit = () => {
      const card = popup.getElement().getBoundingClientRect()
      const area = map.getContainer().getBoundingClientRect()
      const hidden = area.top + 10 - card.top // px of the card above the map's top edge
      if (hidden > 0) map.panBy([0, -hidden])
    }
    requestAnimationFrame(fit)
    popup.getElement().querySelector('img')?.addEventListener('load', fit)
  })

  // 8. Hand cursor over pins
  for (const id of ['events-pins']) {
    map.on('mouseenter', id, () => (arePopupsEnabled() || getPickHandler()) && (map.getCanvas().style.cursor = 'pointer'))
    map.on('mouseleave', id, () => (arePopupsEnabled() || getPickHandler()) && (map.getCanvas().style.cursor = ''))
  }
}

// Shows these events (already filtered by country; empty list = events switched off)
export function showEvents(map: maplibregl.Map, events: MapEvent[]) {
  const source = map.getSource('events') as GeoJSONSource | undefined
  if (!source) return
  shown = new Map(events.map((e) => [e.id, e]))
  source.setData({
    type: 'FeatureCollection',
    features: events.map((e) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [e.lng, e.lat] },
      properties: { id: e.id, color: e.color ?? DEFAULT_COLOR, icon: e.icon, card: typeof e.image_id === 'number' },
    })),
  })
  // The ring moves only while some event on the map has a card
  if (events.some((e) => typeof e.image_id === 'number')) startPulse(map)
  else stopPulse(map)
}