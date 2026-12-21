import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONStoreFeatures, TerraDraw } from 'terra-draw'
import { fetchAllLayers, saveLayer, setLayerHidden } from '../api/admin'
import { fetchSides } from '../api/sides'
import { getErrorMessage, isUnauthorized } from '../api/client'
import { cancelDrawing, createDraw, finishDrawing, fromDraw, toDrawFeatures } from '../map/drawTools'
import { DEFAULT_COLOR, enableShapePopups } from '../map/shapesLayer'
import { ALL, countryName } from '../map/filters'
import SidePicker from './SidePicker'
import IconPicker from './IconPicker'
import type { MapLayer, Side } from '../types'

interface Props {
  map: maplibregl.Map
  country: string // the country tab that is open ("YE"), or ALL
  onEditingChange: (layerName: string | null) => void // tells the map which layer to hide while editing
  onSaved: () => Promise<void> // reloads the public map's layers after a save / hide / show
}

type Tool = 'select' | 'area' | 'line' | 'arrow' | 'fighting' | 'explosion' | 'text'

// Each tool uses one Terra Draw mode. The hint explains how to use it.
const TOOLS: { tool: Tool; label: string; mode: string; hint: string }[] = [
  { tool: 'select', label: 'Select', mode: 'select', hint: 'Click a shape to change it.' },
  { tool: 'area', label: 'Area', mode: 'polygon', hint: 'Click to add corners. Double-click (or Enter) to finish. Esc cancels.' },
  { tool: 'line', label: 'Line', mode: 'linestring', hint: 'Click to add points. Double-click (or Enter) to finish. Esc cancels.' },
  { tool: 'arrow', label: 'Arrow', mode: 'linestring', hint: 'Like a line: double-click (or Enter) to finish. The arrowhead goes at the last point.' },
  { tool: 'fighting', label: 'Fighting', mode: 'point', hint: 'Click where the fighting is.' },
  { tool: 'explosion', label: 'Explosion', mode: 'point', hint: 'Click where the explosion was.' },
  { tool: 'text', label: 'Text', mode: 'point', hint: 'Click where the text goes, then type it in the panel.' },
]

// How a new shape looks, depending on the tool that drew it. color = the side's color.
function defaultProps(tool: Tool, color: string) {
  if (tool === 'area') return { fill: color, stroke: color, 'fill-opacity': 0.35, 'stroke-width': 1.5 }
  if (tool === 'line') return { stroke: color, 'stroke-width': 3, arrow: false }
  if (tool === 'arrow') return { stroke: color, 'stroke-width': 4, arrow: true }
  return { icon: tool } // fighting / explosion / text
}

// Shown while a shape is selected
const SELECTED_HINT = 'Drag a white corner to move it. Drag a small dot to add a corner. Right-click a corner to delete it.'

// Today's local date as "2026-10-29" (en-CA = year-month-day). Asked each time, never kept:
// a page left open past midnight must not save with yesterday's date.
function todayText(): string {
  return new Date().toLocaleDateString('en-CA')
}

// The admin's editing panel on the map. Only shown when an admin is logged in.
export default function MapEditor({ map, country: tabCountry, onEditingChange, onSaved }: Props) {
  const drawRef = useRef<TerraDraw | null>(null)
  const toolRef = useRef<Tool>('select') // the 'finish' event needs the current tool
  const colorRef = useRef(DEFAULT_COLOR) // the side's color, for new shapes (the 'finish' event needs it too)
  const keptRef = useRef<GeoJSONStoreFeatures[]>([]) // shapes Terra Draw can't edit: saved unchanged
  const dblClickRef = useRef<(() => void) | null>(null) // the double-click listener, to remove it when editing stops
  const justDrawnRef = useRef(false) // true while selecting a shape that was just drawn (don't zoom then)

  const [layers, setLayers] = useState<MapLayer[]>([]) // every layer, hidden ones too (the public map has only the shown ones)
  const [editing, setEditing] = useState<string | null>(null) // name of the layer being edited
  const [creating, setCreating] = useState(false) // the "New layer" form is open
  const [pick, setPick] = useState('') // layer name typed / chosen before editing
  const [sides, setSides] = useState<Side[]>([])
  const [country, setCountry] = useState('') // e.g. YE
  const [sideId, setSideId] = useState<number | null>(null)
  const [tool, setTool] = useState<Tool>('select')
  const [selected, setSelected] = useState<{ id: string | number; props: Record<string, any> } | null>(null)
  const [pickedDate, setPickedDate] = useState<string | null>(null) // null = today (the admin picked no other day)
  const date = pickedDate ?? todayText()
  const [changed, setChanged] = useState(false)
  const [drawing, setDrawing] = useState(false) // a shape is being drawn right now (not finished yet)
  const [history, setHistory] = useState({ undo: false, redo: false }) // can undo / redo?
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  // If the page closes while editing, remove the drawing tool from the map
  useEffect(() => () => drawRef.current?.stop(), [])

  // The sides, for the country → side choice
  useEffect(() => {
    fetchSides()
      .then(setSides)
      .catch((err) => setError(getErrorMessage(err)))
    loadLayers()
  }, [])

  // The admin's list of layers (hidden ones too)
  async function loadLayers() {
    try {
      setLayers(await fetchAllLayers())
    } catch (err) {
      setError(isUnauthorized(err) ? 'Your login expired. Log in again on /admin.' : getErrorMessage(err))
    }
  }

  // After a save / hide / show: the editor's list and the public map both change
  async function reloadAll() {
    await Promise.all([loadLayers(), onSaved()])
  }

  // Hide a layer from the public map, or show it again
  async function toggleHidden(layer: MapLayer) {
    setError('')
    try {
      await setLayerHidden(layer.name, !layer.hidden)
      await reloadAll()
    } catch (err) {
      setError(isUnauthorized(err) ? 'Your login expired. Log in again on /admin.' : getErrorMessage(err))
    }
  }

  const side = sides.find((s) => s.id === sideId)


  function chooseTool(next: Tool) {
    toolRef.current = next
    setTool(next)
    setSelected(null)
    drawRef.current?.setMode(TOOLS.find((t) => t.tool === next)!.mode)
  }

  // Open a layer in the editor: an existing one (its Edit button), or a new one (the New layer form)
  function startEditing(name: string, layerSide: Side | undefined) {
    if (!name || !layerSide) return
    setCountry(layerSide.country_code)
    setSideId(layerSide.id)
    colorRef.current = layerSide.color
    const layer = layers.find((l) => l.name === name) // existing layer, or undefined = new layer

    const draw = createDraw(map)
    draw.start()

    // Put the layer's shapes into the editor. Shapes Terra Draw refuses (e.g. areas with holes) are kept aside.
    const features = toDrawFeatures(layer?.geojson.features ?? [], () => draw.getFeatureId())
    const results = draw.addFeatures(features)
    keptRef.current = features.filter((_, i) => !results[i].valid)
    draw.clearUndoRedoHistory() // loading the layer is not something to undo

    // A shape was drawn or changed
    draw.on('finish', (id, context) => {
      setChanged(true)
      if (context.action !== 'draw') return
      // New shape: give it its look, then select it so the admin can name it
      draw.updateFeatureProperties(id, defaultProps(toolRef.current, colorRef.current))
      chooseTool('select')
      justDrawnRef.current = true
      draw.selectFeature(id)
      justDrawnRef.current = false
    })
    draw.on('select', (id) => {
      setSelected({ id, props: { ...draw.getSnapshotFeature(id)?.properties } })
      if (!justDrawnRef.current) zoomToIfSmall(id, draw)
    })
    draw.on('deselect', () => setSelected(null))

    // Drawing started / stopped → show or hide the Finish and Cancel buttons
    draw.on('change', () => setDrawing(draw.getModeState() === 'drawing'))

    // Something was done, undone or redone
    draw.on('history', () => {
      setHistory({ undo: draw.canUndo(), redo: draw.canRedo() })
      setChanged(true)
      // After an undo the selected shape may have changed or be gone: read it again
      setSelected((current) => {
        const feature = current && draw.getSnapshotFeature(current.id)
        return feature ? { id: current.id, props: { ...feature.properties } } : null
      })
    })

    // Double-click finishes an area / line (instead of zooming the map)
    map.doubleClickZoom.disable()
    dblClickRef.current = () => {
      if (draw.getModeState() === 'drawing') finishDrawing(map)
    }
    map.on('dblclick', dblClickRef.current)

    drawRef.current = draw
    enableShapePopups(false) // no popups while drawing
    setEditing(name)
    setCreating(false)
    onEditingChange(name)
    setChanged(false)
    setError('')
    setMessage(keptRef.current.length > 0 ? `${keptRef.current.length} shapes can't be edited here. They will be kept as they are.` : '')
    chooseTool('select')
  }

  function stopEditing() {
    if (dblClickRef.current) map.off('dblclick', dblClickRef.current)
    dblClickRef.current = null
    map.doubleClickZoom.enable()
    drawRef.current?.stop()
    drawRef.current = null
    keptRef.current = []
    enableShapePopups(true)
    setEditing(null)
    setSelected(null)
    setDrawing(false)
    setHistory({ undo: false, redo: false })
    onEditingChange(null)
  }

  // A shape that looks tiny (zoomed out far) has its corners on top of each other: zoom in so they spread out
  function zoomToIfSmall(id: string | number, draw: TerraDraw) {
    const geometry = draw.getSnapshotFeature(id)?.geometry
    if (!geometry || geometry.type === 'Point') return
    const coords = (geometry.type === 'Polygon' ? geometry.coordinates[0] : geometry.coordinates) as [number, number][]
    const box = new maplibregl.LngLatBounds(coords[0], coords[0])
    coords.forEach((c) => box.extend(c))

    const a = map.project(box.getSouthWest())
    const b = map.project(box.getNorthEast())
    const size = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1) // in pixels
    if (size >= 100) return

    // Each zoom level doubles the size on screen: zoom in until the shape is about 300 px wide
    const zoom = Math.min(map.getZoom() + Math.log2(300 / size), 13)
    map.easeTo({ center: box.getCenter(), zoom, duration: 500 })
  }

  // Change the selected shape (name, color, arrow…)
  function updateSelected(changes: Record<string, string | number | boolean>) {
    if (!selected || !drawRef.current) return
    drawRef.current.updateFeatureProperties(selected.id, changes)
    setSelected({ ...selected, props: { ...selected.props, ...changes } })
    setChanged(true)
  }

  function deleteSelected() {
    if (!selected || !drawRef.current) return
    drawRef.current.deselectFeature(selected.id)
    drawRef.current.removeFeatures([selected.id])
    setSelected(null)
    setChanged(true)
  }

  async function save() {
    if (!drawRef.current || !editing || !sideId) return
    const features = [...fromDraw(drawRef.current.getSnapshot()), ...fromDraw(keptRef.current)]
    if (features.length === 0) {
      setError('Draw at least one shape before saving.')
      return
    }

    const saveDate = pickedDate ?? todayText() // today = the moment of the click, not when the page was drawn
    setBusy(true)
    setError('')
    try {
      const result = await saveLayer({ name: editing, side_id: sideId, date: saveDate, features })
      await reloadAll() // reload the layers, so the map shows the new version
      stopEditing()
      setMessage(`${result.replaced ? 'Replaced' : 'Saved'} "${editing}" for ${saveDate}.`)
    } catch (err) {
      // Login expired: keep the drawing, so nothing is lost
      if (isUnauthorized(err)) setError('Your login expired. Log in again on /admin in a new tab, then click Save again.')
      else setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  function cancel() {
    if (changed && !window.confirm('Leave without saving? Your changes will be lost.')) return
    stopEditing()
    setMessage('')
  }

  // ---------- Not editing: the open country's layers ----------
  if (!editing) {
    // Layer names ignore upper / lower case (like the database)
    const exists = layers.some((l) => l.name.toLowerCase() === pick.trim().toLowerCase())
    const countryLayers = layers.filter((l) => l.country_code === tabCountry)
    // Grouped by side: { "Houthis": [layer, layer], … }
    const bySide = new Map<number, MapLayer[]>()
    for (const l of countryLayers) bySide.set(l.side_id, [...(bySide.get(l.side_id) ?? []), l])

    return (
      <div className="map-panel editor">
        <div className="editor-title">Edit map</div>

        {tabCountry === ALL ? (
          <p className="editor-note">Choose a country tab at the top to see its layers.</p>
        ) : (
          <>
            <div className="editor-note">{countryName(tabCountry)}: {countryLayers.length} layers</div>
            {[...bySide.values()].map((sideLayers) => (
              <div key={sideLayers[0].side_id} className="editor-side">
                <div className="editor-side-name">
                  <span className="side-dot" style={{ background: sideLayers[0].side_color }} /> {sideLayers[0].side_name}
                </div>
                {sideLayers
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((l) => (
                    <div key={l.id} className={l.hidden ? 'editor-layer hidden' : 'editor-layer'}>
                      <span className="editor-layer-name" title={`${l.name} · ${l.snapshot_date}`}>
                        <bdi>{l.name}</bdi>
                      </span>
                      <button
                        className="btn btn-small btn-ghost"
                        title={l.hidden ? 'Hidden from visitors. Click to show it on the map.' : 'Click to hide it from visitors.'}
                        onClick={() => toggleHidden(l)}
                      >
                        {l.hidden ? 'Show' : 'Hide'}
                      </button>
                      <button
                        className="btn btn-small btn-ghost"
                        onClick={() => startEditing(l.name, sides.find((s) => s.id === l.side_id))}
                      >
                        Edit
                      </button>
                    </div>
                  ))}
              </div>
            ))}
          </>
        )}

        {/* A new layer: name + country + side */}
        {!creating ? (
          <button
            className="btn btn-small"
            onClick={() => {
              setCreating(true)
              setPick('')
              setCountry(tabCountry === ALL ? '' : tabCountry)
              setSideId(null)
            }}
          >
            + New layer
          </button>
        ) : (
          <div className="editor-section">
            <input value={pick} onChange={(e) => setPick(e.target.value)} placeholder="New layer name, e.g. Taiz front" />
            <SidePicker
              sides={sides}
              country={country}
              sideId={sideId}
              onCountryChange={setCountry}
              onSideChange={setSideId}
              onSideCreated={(s) => setSides([...sides, s])}
            />
            {exists && <p className="editor-note">A layer with this name already exists: use its Edit button.</p>}
            <div className="editor-actions">
              <button className="btn btn-small" onClick={() => startEditing(pick.trim(), side)} disabled={!pick.trim() || !side || exists}>
                Create
              </button>
              <button className="btn btn-small btn-ghost" onClick={() => setCreating(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {error && <p className="error">{error}</p>}
        {message && <p className="editor-note">{message}</p>}
      </div>
    )
  }

  // ---------- Editing ----------
  const p = selected?.props
  return (
    <div className="map-panel editor">
      <div className="editor-title">
        Editing: {editing} ({side?.name} · {country})
      </div>

      <div className="editor-tools">
        {TOOLS.map((t) => (
          <button key={t.tool} className={tool === t.tool ? 'tool active' : 'tool'} onClick={() => chooseTool(t.tool)}>
            {t.label}
          </button>
        ))}
      </div>
      {/* Undo / redo (also Ctrl+Z / Ctrl+Y on the map) */}
      <div className="editor-actions">
        <button className="btn btn-small btn-ghost" onClick={() => drawRef.current?.undo()} disabled={!history.undo} title="Ctrl+Z">
          ↶ Undo
        </button>
        <button className="btn btn-small btn-ghost" onClick={() => drawRef.current?.redo()} disabled={!history.redo} title="Ctrl+Y">
          ↷ Redo
        </button>
      </div>

      <p className="editor-note">{selected ? SELECTED_HINT : TOOLS.find((t) => t.tool === tool)!.hint}</p>
      {message && <p className="editor-note">{message}</p>}

      {/* While an area / line is being drawn */}
      {drawing && (
        <div className="editor-actions">
          <button className="btn btn-small" onClick={() => finishDrawing(map)}>
            Finish
          </button>
          <button className="btn btn-small btn-ghost" onClick={() => cancelDrawing(map)}>
            Cancel
          </button>
        </div>
      )}

      {/* The selected shape */}
      {selected && p && (
        <div className="editor-section">
          <label>
            {p.icon === 'text' ? 'Text' : 'Name'}
            <input value={p.name ?? ''} onChange={(e) => updateSelected({ name: e.target.value })} />
          </label>

          {p.mode !== 'point' && (
            <label>
              Color
              <input
                type="color"
                value={p.stroke ?? p.fill ?? DEFAULT_COLOR}
                onChange={(e) =>
                  updateSelected(p.mode === 'polygon' ? { fill: e.target.value, stroke: e.target.value } : { stroke: e.target.value })
                }
              />
            </label>
          )}

          {/* Border of an area / thickness of a line: 0.5 (thin) to 10 (thick).
              With no width saved: 1.5 for an area's border, 3 for a line (the same as on the map). */}
          {p.mode !== 'point' && (
            <label>
              {p.mode === 'polygon' ? 'Border thickness' : 'Line thickness'}: {p['stroke-width'] ?? (p.mode === 'polygon' ? 1.5 : 3)}
              <input
                type="range"
                min={p.mode === 'polygon' ? 0 : 0.5}
                max={10}
                step={0.5}
                value={p['stroke-width'] ?? (p.mode === 'polygon' ? 1.5 : 3)}
                onChange={(e) => updateSelected({ 'stroke-width': Number(e.target.value) })}
              />
            </label>
          )}

          {/* How see-through an area's color is: 0% (only the border) to 100% (solid). 35% = the usual. */}
          {p.mode === 'polygon' && (
            <label>
              Fill opacity: {Math.round((p['fill-opacity'] ?? 0.35) * 100)}%
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={p['fill-opacity'] ?? 0.35}
                onChange={(e) => updateSelected({ 'fill-opacity': Number(e.target.value) })}
              />
            </label>
          )}

          {p.mode === 'linestring' && (
            <label className="editor-check">
              <input type="checkbox" checked={p.arrow === true} onChange={(e) => updateSelected({ arrow: e.target.checked })} />
              Arrowhead at the end
            </label>
          )}

          {p.mode === 'point' && (
            <label>
              Type
              <select value={p.icon ?? 'explosion'} onChange={(e) => updateSelected({ icon: e.target.value })}>
                <option value="file">Picture</option>
                <option value="fighting">Fighting</option>
                <option value="explosion">Explosion</option>
                <option value="text">Text only</option>
              </select>
            </label>
          )}

          {/* "Picture": choose one of the saved icons, or upload one. Saved without a picture, the pin becomes an explosion. */}
          {p.mode === 'point' && p.icon === 'file' && (
            <div className="editor-field">
              <span className="editor-field-name">Picture</span>
              <IconPicker value={p.iconId ?? null} onChange={(iconId) => updateSelected({ iconId: iconId ?? '' })} />
            </div>
          )}

          <label>
            Description
            <textarea rows={2} value={p.description ?? ''} onChange={(e) => updateSelected({ description: e.target.value })} />
          </label>

          <button className="btn btn-small btn-danger" onClick={deleteSelected}>
            Delete shape
          </button>
        </div>
      )}

      {/* Save */}
      <div className="editor-section">
        <label>
          Date this map shows
          <input type="date" value={date} max={todayText()} onChange={(e) => setPickedDate(e.target.value || null)} />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="editor-actions">
          <button className="btn btn-small" onClick={save} disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button className="btn btn-small btn-ghost" onClick={cancel} disabled={busy}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}