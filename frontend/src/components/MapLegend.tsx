import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { Category, LegendGroup, LegendSide, Visible } from '../map/filters'
import { iconUrl } from '../map/fileIcons'
import militaryBaseIcon from '../assets/icons/military_base.png'
import airportIcon from '../assets/icons/airport.png'
import navalBaseIcon from '../assets/icons/naval_base.png'
import airDefenceIcon from '../assets/icons/air_defence.png'
import radarIcon from '../assets/icons/radar.png'
import missileBaseIcon from '../assets/icons/missile_base.png'
import civilianSiteIcon from '../assets/icons/civilian_site.png'
import fightingIcon from '../assets/icons/fighting.png'
import explosionIcon from '../assets/icons/explosion.png'

interface Props {
  sides: LegendSide[] // the selected country's sides (empty in "All countries")
  allCountries: boolean // "All countries" is chosen: no sides to show yet
  hiddenSides: number[]
  onToggleSide: (sideId: number) => void
  hiddenLayers: string[] // layer names the visitor switched off
  onToggleLayer: (name: string) => void
  showSirens: boolean // Israel or All countries: the siren areas are on the map, so they need a key
  visible: Visible
  onToggle: (category: Category) => void
  counts: Partial<Record<Category, number>> // how many of each the selected country has (0 or missing = no row)
  groups: LegendGroup[] // the country's bases, one row per imported folder (bases with no group: per type)
  hiddenGroups: string[] // the rows switched off (their key)
  onToggleGroup: (key: string) => void
  onShowAll: () => void // switch every row back on
}

// The usual icon of each base type (a base with no picture of its own shows it on the map)
const BASE_ICONS: Record<string, string> = {
  military_base: militaryBaseIcon,
  airport: airportIcon,
  naval_base: navalBaseIcon,
  air_defence: airDefenceIcon,
  radar: radarIcon,
  missile_base: missileBaseIcon,
  civilian_site: civilianSiteIcon,
}

// The other things the visitor can show / hide (bases are in rows of their own, above), with the same picture as on the map.
// Units, strikes and fire hotspots have no picture file: LegendMark draws theirs.
const TYPES: { category: Category; label: string; icon?: string }[] = [
  { category: 'units', label: 'Military units' },
  { category: 'events', label: 'Strikes' },
  { category: 'fires', label: 'Fire hotspots (satellite)' },
  { category: 'fighting', label: 'Fighting', icon: fightingIcon },
  { category: 'explosion', label: 'Explosions', icon: explosionIcon },
]

// A folder name often ends with its count, e.g. "Radars (32)": the row shows the count already, so it's dropped here
const shortName = (name: string) => name.replace(/\s*[(（]\s*[0-9٠-٩]+\s*[)）]\s*$/, '') || name

// Where the visitor moved the key and how big they made it, in px inside the map (kept in this browser).
// height null = as tall as its rows. No box saved = the usual place, bottom left.
interface Box {
  left: number
  top: number
  width: number
  height: number | null
}
type DragMode = 'move' | 'top' | 'bottom' | 'corner'
const BOX_KEY = 'mapKey.box'
const MIN_WIDTH = 200
const MIN_HEIGHT = 120

function loadBox(): Box | null {
  try {
    const box = JSON.parse(localStorage.getItem(BOX_KEY) ?? 'null')
    return box && typeof box.left === 'number' && typeof box.top === 'number' && typeof box.width === 'number' ? box : null
  } catch {
    return null // storage blocked or broken: the usual place
  }
}

function saveBox(box: Box | null) {
  try {
    if (box) localStorage.setItem(BOX_KEY, JSON.stringify(box))
    else localStorage.removeItem(BOX_KEY)
  } catch {
    // storage blocked: the box just isn't remembered
  }
}

// The mark for a type with no picture: strikes are pins on the map (a small red pin here),
// fire hotspots are the glowing red dot.
function LegendMark({ category }: { category: Category }) {
  if (category === 'fires') return <span className="map-key-dot fire" aria-hidden="true" />
  if (category === 'units')
    return (
      <svg className="map-key-pin" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="6" width="18" height="12" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M3 6l18 12M21 6L3 18" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    )
  return (
    <svg className="map-key-pin" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7z" />
      <circle cx="12" cy="9" r="2.5" />
    </svg>
  )
}

// The map key: a small see-through box in the bottom-left corner of the map.
// It explains the frontline colors and the icons, and each checkbox shows or hides that side, layer or type.
export default function MapLegend({
  sides,
  allCountries,
  hiddenSides,
  onToggleSide,
  hiddenLayers,
  onToggleLayer,
  visible,
  onToggle,
  counts,
  groups,
  hiddenGroups,
  onToggleGroup,
  onShowAll,
}: Props) {
  // Open on computers, closed on phones (it would cover the map)
  const [open, setOpen] = useState(() => window.innerWidth > 600)

  // ---------- Move (drag the title bar) and resize (drag the top edge, the bottom edge or the corner) ----------
  const [box, setBox] = useState<Box | null>(loadBox)
  const keyRef = useRef<HTMLDivElement>(null)
  // What the pointer is doing, and where the box was when it started
  const drag = useRef<{ mode: DragMode; x: number; y: number; start: Box; fullHeight: number; last: Box } | null>(null)

  function startDrag(e: PointerEvent<HTMLElement>, mode: DragMode) {
    if (mode === 'move' && (e.target as HTMLElement).closest('button')) return // the fold button stays a button
    const el = keyRef.current
    const parent = el?.parentElement
    if (!el || !parent) return
    e.preventDefault() // no text selection while dragging
    e.currentTarget.setPointerCapture(e.pointerId) // keeps getting the moves, even outside the box
    const rect = el.getBoundingClientRect()
    const area = parent.getBoundingClientRect()
    const start = { left: rect.left - area.left, top: rect.top - area.top, width: rect.width, height: box?.height ?? null }
    drag.current = { mode, x: e.clientX, y: e.clientY, start, fullHeight: rect.height, last: start }
  }

  function onDrag(e: PointerEvent<HTMLElement>) {
    const d = drag.current
    const parent = keyRef.current?.parentElement
    if (!d || !parent) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    const areaWidth = parent.clientWidth
    const areaHeight = parent.clientHeight
    const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), Math.max(min, max))
    const bottom = d.start.top + d.fullHeight // where its bottom edge was
    if (d.mode === 'move') {
      // The whole box stays inside the map (it isn't squeezed against the bottom edge)
      d.last = {
        ...d.start,
        left: clamp(d.start.left + dx, 0, areaWidth - d.start.width),
        top: clamp(d.start.top + dy, 0, areaHeight - Math.min(d.fullHeight, areaHeight)),
      }
    } else if (d.mode === 'top') {
      // The top edge moves, the bottom edge stays where it was
      const top = clamp(d.start.top + dy, 0, bottom - MIN_HEIGHT)
      d.last = { ...d.start, top, height: bottom - top }
    } else {
      // Bottom edge (and the corner: the width too). The top stays.
      d.last = {
        ...d.start,
        width: d.mode === 'corner' ? clamp(d.start.width + dx, MIN_WIDTH, areaWidth - d.start.left) : d.start.width,
        height: clamp(d.fullHeight + dy, MIN_HEIGHT, areaHeight - d.start.top),
      }
    }
    setBox(d.last)
  }

  function endDrag() {
    if (!drag.current) return
    saveBox(drag.current.last)
    drag.current = null
  }

  // The same for the title bar and every resize handle: follow the pointer, then save
  const dragMoves = { onPointerMove: onDrag, onPointerUp: endDrag, onPointerCancel: endDrag }

  // Double-click the title bar: back to the usual place and size
  function resetBox() {
    setBox(null)
    saveBox(null)
  }

  // A saved box from a bigger screen still fits: CSS min() keeps it inside the map
  const boxStyle: CSSProperties | undefined = box
    ? {
        left: `min(${box.left}px, calc(100% - ${box.width}px))`,
        top: `min(${box.top}px, calc(100% - 40px))`,
        bottom: 'auto',
        width: `min(${box.width}px, 100%)`,
        height: open && box.height !== null ? box.height : undefined,
        maxHeight: `calc(100% - min(${box.top}px, calc(100% - 40px)))`,
      }
    : undefined

  // Only the types this country has: no empty "Naval bases (0)" rows
  const types = TYPES.filter((t) => (counts[t.category] ?? 0) > 0)
  const someHidden = types.some((t) => !visible[t.category]) || groups.some((g) => hiddenGroups.includes(g.key))

  return (
    <div className={box ? 'map-key moved' : 'map-key'} aria-label="Map key" ref={keyRef} style={boxStyle}>
      <div
        className="map-key-head"
        title="Drag to move. Double-click to put it back."
        onPointerDown={(e) => startDrag(e, 'move')}
        onPointerMove={onDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={resetBox}
      >
        <h2 className="side-title">Map key</h2>
        <button type="button" className="map-key-fold" aria-expanded={open} aria-label={open ? 'Hide the key' : 'Show the key'} onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={open ? 'm6 9 6 6 6-6' : 'm6 15 6-6 6 6'} />
          </svg>
        </button>
      </div>

      {/* The rows scroll; the title bar and the resize corner stay put */}
      {open && (
        <div className="map-key-body">
          {/* Frontlines: only when the country has some (an empty "no frontlines" line only took space) */}
          {sides.length > 0 && <h3 className="map-key-sub">Frontlines</h3>}
          {sides.length === 0 && allCountries && <p className="side-note">Choose a country to see who holds which areas.</p>}

          {sides.map((side) => {
            const on = !hiddenSides.includes(side.id)
            return (
              <div key={side.id} className="map-key-group">
                <label className="map-key-row">
                  <input type="checkbox" checked={on} onChange={() => onToggleSide(side.id)} />
                  {/* The side's color, see-through like its areas on the map */}
                  <span className="map-key-area" style={{ background: `${side.color}73`, borderColor: side.color }} />
                  {side.name}
                </label>
                {/* Its layers, one step in. A hidden side hides them all. */}
                {side.layers.length > 1 &&
                  side.layers.map((name) => (
                    <label key={name} className={on ? 'map-key-row map-key-layer' : 'map-key-row map-key-layer off'}>
                      <input type="checkbox" checked={!hiddenLayers.includes(name)} disabled={!on} onChange={() => onToggleLayer(name)} />
                      <bdi>{name}</bdi>
                    </label>
                  ))}
              </div>
            )
          })}

          {/* Bases, airports, air defence, strikes…: one checkbox per type the country has */}
          {groups.length + types.length > 0 && (
            <div className={sides.length > 0 ? 'map-key-section' : 'map-key-section first'}>
              <div className="map-key-section-head">
                {/* Only needed to set it apart from the frontlines above */}
                {sides.length > 0 && <h3 className="map-key-sub">On the map</h3>}
                {someHidden && (
                  <button type="button" className="map-key-link" onClick={onShowAll}>
                    Show all
                  </button>
                )}
              </div>
              <div className="map-key-group">
                {/* Bases: one row per folder of the imported map, with that folder's own icons */}
                {groups.map((g) => {
                  const on = !hiddenGroups.includes(g.key)
                  return (
                    <label key={g.key} className={on ? 'map-key-row' : 'map-key-row off'}>
                      <input type="checkbox" checked={on} onChange={() => onToggleGroup(g.key)} />
                      <span className="map-key-icons">
                        {g.icons.map((icon) => (
                          <img
                            key={`${icon.iconId}-${icon.typeCode}`}
                            className="map-key-icon"
                            src={icon.iconId > 0 ? iconUrl(icon.iconId) : (BASE_ICONS[icon.typeCode] ?? militaryBaseIcon)}
                            alt=""
                          />
                        ))}
                      </span>
                      {/* dir="auto": Arabic names read right to left, but line up with the others on the left */}
                      <span className="map-key-label" dir="auto" title={g.name}>
                        {shortName(g.name)}
                      </span>
                      <span className="map-key-count">{g.count}</span>
                    </label>
                  )
                })}
                {types.map((t) => (
                  <label key={t.category} className={visible[t.category] ? 'map-key-row' : 'map-key-row off'}>
                    <input type="checkbox" checked={visible[t.category]} onChange={() => onToggle(t.category)} />
                    {t.icon ? (
                      <img className="map-key-icon" src={t.icon} alt="" />
                    ) : (
                      <LegendMark category={t.category} />
                    )}
                    <span className="map-key-label">{t.label}</span>
                    <span className="map-key-count">{counts[t.category]}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {/* Resize handles: the top edge, the bottom edge and the bottom-right corner
          (only while open: a folded key is just its title bar) */}
      {open && (
        <>
          <div className="map-key-resize top" aria-hidden="true" title="Drag to resize" onPointerDown={(e) => startDrag(e, 'top')} {...dragMoves} />
          <div className="map-key-resize bottom" aria-hidden="true" title="Drag to resize" onPointerDown={(e) => startDrag(e, 'bottom')} {...dragMoves} />
          <div className="map-key-resize corner" aria-hidden="true" title="Drag to resize" onPointerDown={(e) => startDrag(e, 'corner')} {...dragMoves} />
        </>
      )}
    </div>
  )
}