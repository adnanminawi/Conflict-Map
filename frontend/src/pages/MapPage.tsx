import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { fetchEvents } from '../api/events'
import { fetchLocations } from '../api/locations'
import { fetchLayers, fetchLayersAt, fetchTimelineDates } from '../api/layers'
import { fetchAlerts } from '../api/alerts'
import { canEditMap } from '../api/client'
import { setBaseClickHandler, setupLocationLayers, showLocations } from '../map/locationsLayer'
import { setupEventLayers, showEvents } from '../map/Eventslayer'
import { arePopupsEnabled, enableShapePopups, setupShapeLayers, showShapes } from '../map/shapesLayer'
import { setupAlertLayers, showAlerts, ALERT_MINUTES } from '../map/alertsLayer'
import { computeReach, highlightReach, reachBounds, setupReachLayers, showReach } from '../map/reachLayer'
import {
  ALL,
  ALL_VISIBLE,
  ALERTS_COUNTRY,
  baseGroupName,
  baseGroups,
  countryBox,
  countryName,
  findCountries,
  groupKey,
  inCountry,
  keepShape,
  sidesInCountry,
  visibleAlertTypes,
  type Category,
  type Visible,
} from '../map/filters'
import MapLegend from '../components/MapLegend'
import TimelineBar from '../components/TimelineBar'
import WarPopup from '../components/WarPopup'
import { useActiveWars } from '../hooks/useActiveWars'
import Sidebar, { type View } from '../components/Sidebar'
import EventsFeed from '../components/EventsFeed'
import TopBar, { type SearchHit } from '../components/TopBar'
import NowPanel from '../components/NowPanel'
import { agoText } from '../utils/ago'
import EventDetail from '../components/EventDetail'
import { AdBox } from '../components/Ads'
import { useNews, type NewsLang } from '../hooks/useNews'
import { MeasureControl } from '../map/Measuretool'
import { ClusterControl } from '../map/clusterControl'
import { enableFileIcons } from '../map/fileIcons'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { MAPTILER_KEY, MAP_STYLE, START_CENTER, START_ZOOM } from '../map/config'
import { fetchWeapons } from '../api/weapons'
import { rangeBounds, setupWeaponLayers, showWeapons, type PlacedWeapon } from '../map/weaponsLayer'
import WeaponsPanel from '../components/WeaponsPanel'
import DefencePanel from '../components/Defencepanel'
import { computeCoverage, coverageBounds, defenceColor as shadeOf, DEFENCE_TYPES, setupDefenceLayers, showCoverages, startRadarSweep } from '../map/Defencelayer'
import NewsPanel from '../components/Newspanel'
import ArticlesPanel from '../components/ArticlesPanel'
import HistoryPanel from '../components/HistoryPanel'
import HistoryStory from '../components/HistoryStory'
import HistoryTimeline from '../components/HistoryTimeline'
import { fetchStories, fetchStory } from '../api/history'
import { fetchUnits } from '../api/orbat'
import { openUnitPopup, setupOrbatLayers, showUnits } from '../map/orbatLayer'
import type { LandFires } from '../api/fires'
import { followLandFires, setupLandFireLayers, showLandFires } from '../map/landFiresLayer'
import ForcesPanel from '../components/ForcesPanel'
import { setupHistoryLayers, showHistory } from '../map/historyLayer'
import type { AlertsResponse, HistoryEvent, HistoryStep, HistorySummary, MapEvent, MapLayer, MapLocation, OrbatUnit, TimelineDate, Weapon } from '../types'

// The editor is only downloaded when an admin is logged in. Visitors never load it.
const MapEditor = lazy(() => import('../components/MapEditor'))
const MapItemEditor = lazy(() => import('../components/MapItemEditor'))
const MapTools = lazy(() => import('../components/MapTools'))
maplibregl.setWorkerUrl(workerUrl)
const EVENTS_REFRESH_MS = 60_000
const ALERTS_REFRESH_MS = 10_000 // siren alerts change fast

// What the address asks for when the map opens (links from the admin and from articles):
//   /?focus=51.39,35.69 → start zoomed on that place (lng,lat): the Bases admin's "Show on map"
//   /?country=IR        → start on that country (an article's "Back to the map")
//   /?tab=articles  or  /articles → open the Articles page of the side panel
//   /?tab=history       → the list of history stories
//   /?story=12          → open that history story
//   /?date=2025-03-12   → the map on that date (the timeline)
const START = (() => {
  const params = new URLSearchParams(window.location.search)
  const focus = params.get('focus')?.split(',').map(Number)
  const country = params.get('country')?.toUpperCase() ?? ''
  const story = Number(params.get('story'))
  const date = params.get('date') ?? ''
  return {
    focus: focus?.length === 2 && focus.every(Number.isFinite) ? (focus as [number, number]) : null,
    country: /^[A-Z]{2}$/.test(country) ? country : null,
    articles: params.get('tab') === 'articles' || window.location.pathname === '/articles',
    history: params.get('tab') === 'history', // the list of history stories (links from the other pages)
    story: Number.isInteger(story) && story > 0 ? story : null,
    // A past date only (today = the live map); the backend checks it is a real date
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) && date < new Date().toISOString().slice(0, 10) ? date : null,
  }
})()

export default function MapPage() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null) // set once the map is ready
  const nextPlacedId = useRef(1) // a number for each placed weapon
  // Data from the backend
  const [locations, setLocations] = useState<MapLocation[]>([])
  const [events, setEvents] = useState<MapEvent[]>([])
  const [layers, setLayers] = useState<MapLayer[]>([])
  // The timeline (‹ date ›): null = today (the live map). A past date shows the frontlines and events of that date.
  const [timelineDate, setTimelineDate] = useState<string | null>(START.date)
  const [timelineDates, setTimelineDates] = useState<TimelineDate[]>([]) // the dates on which a frontline changed
  const [pastLayers, setPastLayers] = useState<MapLayer[]>([])
  const [pastEvents, setPastEvents] = useState<MapEvent[]>([])
  const [timelineLoading, setTimelineLoading] = useState(START.date !== null) // a date in the address loads at once
  const [alerts, setAlerts] = useState<AlertsResponse>({ alerts: [], areas: [] })
  const [status, setStatus] = useState<string | null>('Loading events…')
  const [updatedAt, setUpdatedAt] = useState<number | null>(null) // when the events were last loaded ("Live · updated 2 min ago")
  const [openEvent, setOpenEvent] = useState<MapEvent | null>(null) // the event open in the side panel
  const [sheetUp, setSheetUp] = useState(false) // phones: the panel is pulled up over the map

  // What the visitor chose (reset on every visit)
  const [country, setCountry] = useState(START.country ?? ALL)
  const [visible, setVisible] = useState<Visible>(ALL_VISIBLE)
  // News: loaded once here, shown short on the Map page and in full on the News page.
  // Only the selected country's news ("All countries" → all of it).
  const [newsLang, setNewsLang] = useState<NewsLang>('all')
  const { news, error: newsError, loaded: newsLoaded } = useNews(newsLang, country === ALL ? undefined : country)

  // The ruler button (measure distance). Kept so placing a weapon can close it.
  const measureRef = useRef<MeasureControl | null>(null)
  const [hiddenSides, setHiddenSides] = useState<number[]>([]) // side ids switched off (reset when the country changes)
  const [hiddenLayers, setHiddenLayers] = useState<string[]>([]) // layer names switched off in the map key (reset too)
  const [hiddenGroups, setHiddenGroups] = useState<string[]>([]) // rows of bases switched off in the map key (groupKey, reset too)
  const [placed, setPlaced] = useState<PlacedWeapon[]>([]) // weapons the visitor put on the map (gone after a refresh)
  const [placing, setPlacing] = useState<Weapon | null>(null) // chosen in the panel, waiting for a click on the map
  const justPlacedId = useRef<number | undefined>(undefined) // the weapon whose ring should grow when drawn
  // Admin: the layer open in the editor is hidden from the normal display
  const [editingName, setEditingName] = useState<string | null>(null)
  // Admin: editing bases and events on the map. The open one is hidden from the normal display.
  const [itemEditorOn, setItemEditorOn] = useState(false)
  const [hiddenItem, setHiddenItem] = useState<{ location: number | null; event: number | null }>({ location: null, event: null })
  const [closeItemEditor, setCloseItemEditor] = useState(0) // goes up when the ruler or a weapon needs map clicks
  const isAdmin = canEditMap() // editors and admins get the map editor (writers don't)

  // Room to leave on the right when zooming to something: the zoom buttons.
  // Admins have the editor there too (410 = its wider column).
  const rightRoom = () => (isAdmin ? 410 : 70)

  const [weapons, setWeapons] = useState<Weapon[]>([])
  const [units, setUnits] = useState<OrbatUnit[]>([]) // military units (ORBAT)
  const [landFires, setLandFires] = useState<LandFires['features']>([]) // fire hotspots on land (last 24 h, like the ones at sea)

  // The page open in the side panel: Map, Events, News or Weapon reach
  // ("Weapon reach" shows the weapons and air defence boxes; leaving it clears what they drew)
  const [view, setView] = useState<View>(START.story || START.history ? 'history' : START.articles ? 'articles' : 'map')
  const activeWars = useActiveWars() // War Room: the wars going on (for the Major popup)

  const [newsSeenAt, setNewsSeenAt] = useState(() => Date.now()) // "new" = arrived after this time
  const [defenceId, setDefenceId] = useState<number | null>(null) // the air defence system whose coverage is shown
  const [siteRangeId, setSiteRangeId] = useState<number | null>(null) // the base clicked on the map (its range shows if it's an air defence site)
  const [coverageLoading, setCoverageLoading] = useState(false)

  const [reachOn, setReachOn] = useState(false) // "reach from the border" of the selected country
  const [reachLoading, setReachLoading] = useState(false)
  const [reachError, setReachError] = useState('')

  // History stories: the published list (for the gold labels), and the one open in the side panel
  const [stories, setStories] = useState<HistorySummary[]>([])
  const [openStory, setOpenStory] = useState<HistoryEvent | null>(null)
  // History mode: the History tab hides the side panel; the list of stories (or the open story) floats over the map
  const historyMode = view === 'history'
  const [storyLoading, setStoryLoading] = useState(false)
  const [storyError, setStoryError] = useState('')
  const [activeStepId, setActiveStepId] = useState<number | null>(null) // the step open in the panel
  const [seek, setSeek] = useState<{ at: string; n: number } | null>(null) // a clicked step: the timeline jumps to its time

  // The frontlines, and the timeline's dates with them: after an admin saves a layer, its new date must be in the list,
  // or ‹ would skip it
  async function loadLayers() {
    try {
      const [latest, dates] = await Promise.all([fetchLayers(), fetchTimelineDates()])
      setLayers(latest)
      setTimelineDates(dates)
    } catch (err) {
      console.error('Could not load frontlines', err)
    }
  }

  // ---------- 1. The map ----------

  useEffect(() => {
    if (!MAPTILER_KEY) {
      setStatus('Missing VITE_MAPTILER_KEY in frontend/.env.local')
      return
    }
    // "Show on map" in the Bases admin opens /?focus=lng,lat: start zoomed on that base
    const map = new maplibregl.Map({
      container: containerRef.current!,
      style: MAP_STYLE,
      center: START.focus ?? START_CENTER,
      zoom: START.focus ? 13 : START_ZOOM,
    })
    map.addControl(new maplibregl.NavigationControl(), 'top-right')
    // Under the zoom buttons. Starting to measure cancels placing a weapon (both use map clicks).
    const measure = new MeasureControl(() => {
      setPlacing(null)
      setCloseItemEditor((n) => n + 1)
    })
    map.addControl(measure, 'top-right')
    map.addControl(new ClusterControl(), 'top-right') // under the ruler: group nearby bases and events
    measureRef.current = measure
    mapRef.current = map

    // Frontlines and alerts need the map style to be ready, so wait for 'load'
    map.on('load', async () => {
      enableFileIcons(map) // icons from KMZ files, loaded when a pin needs one
      await setupShapeLayers(map)
      setupAlertLayers(map) // after the shapes, so alerts are drawn on top
      setupReachLayers(map)
      setupWeaponLayers(map)
      setupDefenceLayers(map) // under the bases, so the site icons stay on top of the coverage
      setupHistoryLayers(map) // the gold borders of history stories, under the frontlines
      setupLandFireLayers(map) // satellite fires on land: above the frontlines, under units, bases and events
      setupOrbatLayers(map) // military units: above the frontlines, under bases and events
      await setupLocationLayers(map) // bases and events last, so they're drawn on top
      setupEventLayers(map) // events above bases
      if (mapRef.current === map) setMap(map)
    })

    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  // ---------- 2. Load the data ----------

  function loadLocations() {
    fetchLocations()
      .then(setLocations)
      .catch((err) => console.error('Could not load bases and airports', err))
  }

  function loadUnits() {
    fetchUnits()
      .then(setUnits)
      .catch((err) => console.error('Could not load military units', err))
  }

  async function loadEvents() {
    try {
      setEvents(await fetchEvents())
      setUpdatedAt(Date.now())
      setStatus(null)
    } catch {
      setStatus('Could not load events — is the backend running?')
    }
  }

  // Bases and frontlines: once (they rarely change)
  useEffect(() => {
    loadLocations()
    loadLayers()
    fetchWeapons()
      .then(setWeapons)
      .catch((err) => console.error('Could not load weapons', err))
    loadUnits()
    fetchStories()
      .then(setStories)
      .catch((err) => console.error('Could not load history stories', err))
  }, [])

  // Fire hotspots on land, the whole world: for what the map shows, again after each move and every 10 minutes
  useEffect(() => {
    if (!map) return
    return followLandFires(map, setLandFires)
  }, [map])

  // Events: now and every minute
  useEffect(() => {
    loadEvents()
    const timer = setInterval(loadEvents, EVENTS_REFRESH_MS)
    return () => clearInterval(timer)
  }, [])

  // Siren alerts: now and every 10 seconds
  useEffect(() => {
    async function load() {
      try {
        setAlerts(await fetchAlerts(ALERT_MINUTES))
      } catch (err) {
        console.error('Could not load alerts', err)
      }
    }
    load()
    const timer = setInterval(load, ALERTS_REFRESH_MS)
    return () => clearInterval(timer)
  }, [])

  // ---------- 3. Draw what is visible ----------
  // Each part is drawn again when its data, the switches or the country tab change.
  // The "return () => ..." removes the old markers before drawing the new ones.

  // Weapons split in two: attack (Weapons box) and air defence + radars (Air defence box)
  const isDefence = (w: Weapon) => DEFENCE_TYPES.includes(w.type_code)
  const attackWeapons = weapons.filter((w) => !isDefence(w))
  const defenceWeapons = weapons.filter(isDefence)
  // Blue by range (light = short, dark = long), radars grey. The same color in the box and on the map.
  const defenceColor = (w: Weapon) => shadeOf(w, defenceWeapons)
  // How many sites on the map have each system
  const sitesOf = (w: Weapon) => locations.filter((l) => l.weapon_id === w.id).length

  // Bases and airports: only the switched-on types, only the selected country
  useEffect(() => {
    if (!map) return
    // In history mode the live map steps aside: no bases, events, frontlines or alerts
    const shown = historyMode
      ? []
      : locations.filter(
          (l) =>
            l.id !== hiddenItem.location &&
            visible[l.type_code as Category] !== false &&
            inCountry(l.country_code, country) &&
            !hiddenGroups.includes(groupKey(baseGroupName(l))),
        )
    // Air defence sites show their system in the popup, e.g. "Iron Dome · 70 km"
    const systems = new Map(defenceWeapons.map((w) => [w.id, `${w.name} · ${w.range_km.toLocaleString()} km`]))
    showLocations(map, shown, systems) // grouped only when the Group button is on
  }, [map, locations, visible, country, hiddenItem.location, weapons, historyMode, hiddenGroups])

  // Reach from the border of the selected country: one ring per distance its weapons reach
  useEffect(() => {
    if (!map || !reachOn || country === ALL) return
    const kms = attackWeapons.filter((w) => w.country_code === country).map((w) => w.range_km)
    let stop = () => { }
    let cancelled = false

    setReachLoading(true)
    setReachError('')
    computeReach(country, kms)
      .then((reach) => {
        if (cancelled) return
        if (!reach) {
          setReachError('There is no border shape for this country.')
          setReachLoading(false)
          setReachOn(false)
          return
        }
        stop = showReach(map, reach)
        const padding = window.innerWidth > 600 ? { top: 40, bottom: 40, left: 40, right: rightRoom() } : 30
        map.fitBounds(reachBounds(reach), { padding, duration: 800 })
      })
      .catch(() => !cancelled && setReachError('Could not draw the reach. Check your connection and try again.'))
      .finally(() => !cancelled && setReachLoading(false))

    return () => {
      cancelled = true // the answer may arrive after the visitor switched country: ignore it then
      stop()
      showReach(map, null)
    }
  }, [map, reachOn, country, weapons])

  // ---------- The timeline: the map on a past date ----------
  // A date chosen → its frontlines and events are loaded (versions already seen come from the cache).
  // The date also goes in the address (?date=…), so that day can be shared.
  useEffect(() => {
    const url = new URL(window.location.href)
    if (timelineDate) url.searchParams.set('date', timelineDate)
    else url.searchParams.delete('date')
    window.history.replaceState(null, '', url)

    if (!timelineDate) return
    let current = true // false once another date is chosen: an old answer must not replace a newer one
    Promise.all([fetchLayersAt(timelineDate), fetchEvents(timelineDate)])
      .then(([pastFrontlines, eventsThen]) => {
        if (!current) return
        setPastLayers(pastFrontlines)
        setPastEvents(eventsThen)
      })
      .catch((err) => console.error('Could not load the map of that date', err))
      .finally(() => current && setTimelineLoading(false))
    return () => {
      current = false
    }
  }, [timelineDate])

  // ‹ › or the calendar: "Loading…" shows until that date's frontlines and events are in
  function chooseDate(date: string | null) {
    setTimelineDate(date)
    setTimelineLoading(date !== null)
  }

  // What the map draws: today's frontlines and events, or those of the chosen date
  const shownLayers = timelineDate ? pastLayers : layers
  const shownEvents = timelineDate ? pastEvents : events

  // Events: the selected country only. Strikes and sea fires (satellite) each have their own switch.
  // Grouped only when the Group button is on.
  useEffect(() => {
    if (!map) return
    showEvents(
      map,
      historyMode
        ? []
        : shownEvents.filter(
            (e) =>
              e.id !== hiddenItem.event &&
              inCountry(e.country_code, country) &&
              (e.icon === 'fire' ? visible.fires : visible.events),
          ),
    )
  }, [map, shownEvents, visible.events, visible.fires, country, hiddenItem.event, historyMode])

  // Frontlines: right country, side switched on, not the layer being edited,
  // and inside each layer only the shapes whose switch is on (frontlines / fighting / explosion)
  useEffect(() => {
    if (!map) return
    const shown = shownLayers
      .filter(
        (l) =>
          !historyMode &&
          l.name !== editingName &&
          inCountry(l.country_code, country) &&
          (l.side_id === null || !hiddenSides.includes(l.side_id)) &&
          !hiddenLayers.includes(l.name),
      )
      .map((l) => ({
        ...l,
        geojson: { ...l.geojson, features: l.geojson.features.filter((f) => keepShape(f, visible)) },
      }))
    showShapes(map, shown)
  }, [map, shownLayers, editingName, visible, country, hiddenSides, hiddenLayers, historyMode])

  // Military units: right country, side switched on, the "Military units" switch on.
  // Not on a past date: the units have no history yet, so they would be in today's places.
  const shownUnits = units.filter((u) => inCountry(u.country_code, country) && !hiddenSides.includes(u.side_id))
  useEffect(() => {
    if (!map) return
    showUnits(map, historyMode || timelineDate || !visible.units ? [] : shownUnits, units)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, units, country, hiddenSides, visible.units, historyMode, timelineDate])

  // Fire hotspots on land: right country, the "Fire hotspots" switch on (the same switch as the ones at sea). Not on a past date (they are only the last 24 hours).
  useEffect(() => {
    if (!map) return
    const shown = historyMode || timelineDate || !visible.fires ? [] : landFires.filter((f) => inCountry(f.properties.country, country))
    showLandFires(map, shown)
  }, [map, landFires, country, visible.fires, historyMode, timelineDate])

  // Siren alerts: only in the "All" and Israel tabs, only the switched-on types
  useEffect(() => {
    if (!map) return
    // Sirens are live only: not shown on a past date
    const types = inCountry(ALERTS_COUNTRY, country) && !historyMode && !timelineDate ? visibleAlertTypes(visible) : []
    showAlerts(map, { ...alerts, alerts: alerts.alerts.filter((a) => types.includes(a.type)) })
  }, [map, alerts, visible, country, historyMode, timelineDate])

  // The air defence site the visitor clicked on the map, and its system (null = not an air defence site)
  const rangeSite = siteRangeId === null ? undefined : locations.find((l) => l.id === siteRangeId)
  const rangeSystem = rangeSite?.weapon_id ? defenceWeapons.find((w) => w.id === rangeSite.weapon_id) : undefined

  // A click on an air defence site replaces the system chosen in the Air defence box (one range at a time)
  useEffect(() => {
    if (rangeSystem) setDefenceId(null)
  }, [siteRangeId])

  // Air defence range on the map: the clicked site alone, or every site of the system chosen in the box.
  useEffect(() => {
    if (!map) return
    // Which system, and from which points
    let system: Weapon | undefined
    let sites: [number, number][] = []
    if (rangeSite && rangeSystem) {
      system = rangeSystem
      sites = [[rangeSite.lng, rangeSite.lat]]
    } else if (defenceId !== null) {
      system = defenceWeapons.find((w) => w.id === defenceId)
      sites = locations.filter((l) => l.weapon_id === defenceId).map((l) => [l.lng, l.lat])
    }
    if (!system || sites.length === 0) {
      showCoverages(map, [])
      return
    }
    const chosen = system // a const copy: TypeScript knows it's set inside the .then() below
    let cancelled = false // a late answer for an old choice is ignored
    setCoverageLoading(true)

    // Radars also get the radar look: rings and a turning beam around each site
    const color = defenceColor(chosen)
    const stopSweep = startRadarSweep(
      map,
      chosen.type_code === 'radar' ? sites.map((center) => ({ center, km: chosen.range_km, color })) : [],
    )

    computeCoverage(sites, chosen.range_km)
      .then((coverage) => {
        if (cancelled || !coverage) return
        const label = `${chosen.name} · ${chosen.range_km.toLocaleString()} km`
        showCoverages(map, [{ coverage, color, label, dashed: chosen.type_code === 'radar' }])
        // Zoom so the whole range is visible
        const padding = window.innerWidth > 600 ? { top: 40, bottom: 40, left: 40, right: rightRoom() } : 30
        map.fitBounds(coverageBounds([coverage]), { padding, duration: 800 })
      })
      .catch((err) => console.error('Could not draw the coverage', err))
      .finally(() => !cancelled && setCoverageLoading(false))
    return () => {
      cancelled = true
      stopSweep()
    }
  }, [map, defenceId, siteRangeId, country, locations, weapons])

  // Clicking a base on the map opens its popup. If it's an air defence site, its range shows (effect above)
  // until the popup closes.
  useEffect(() => {
    setBaseClickHandler((id, popup) => {
      setSiteRangeId(id)
      popup.on('close', () => setSiteRangeId((current) => (current === id ? null : current))) // another site may be open by now
    })
    return () => setBaseClickHandler(null)
  }, [])

  // History: a gold border and label for each story of the selected country
  useEffect(() => {
    if (!map) return
    // History mode shows every story; the normal map only the selected country's
    const shown = historyMode ? stories : stories.filter((s) => inCountry(s.country_code, country))
    return showHistory(map, shown, openStory?.id ?? null, openStoryById)
  }, [map, stories, country, openStory?.id, historyMode])

  // History mode with the list open: zoom out so every story's label is on screen
  const showingList = historyMode && !openStory
  useEffect(() => {
    if (!map || !showingList || stories.length === 0) return
    // Extra room on every side: a label is about 240 px wide and sits above its point, so it must not be cut
    const p = storyPadding()
    const padding = { top: p.top + 70, bottom: p.bottom, left: p.left + 130, right: p.right + 130 }
    if (stories.length === 1) {
      map.flyTo({ center: [stories[0].label_lng, stories[0].label_lat], zoom: 4, padding })
      return
    }
    const lngs = stories.map((s) => s.label_lng)
    const lats = stories.map((s) => s.label_lat)
    map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding, maxZoom: 5, duration: 800 })
  }, [map, showingList, stories])

  // /?story=12: open that story once the map is ready
  const startStoryDone = useRef(false)
  useEffect(() => {
    if (startStoryDone.current || !map || !START.story) return
    startStoryDone.current = true
    openStoryById(START.story)
  }, [map])

  // Placed weapons: the newest one's ring grows once
  useEffect(() => {
    if (!map) return
    const stop = showWeapons(map, placed, justPlacedId.current)
    justPlacedId.current = undefined // only once
    return stop
  }, [map, placed])

  // Placing a weapon: the next click on the map puts it there. Esc cancels.
  useEffect(() => {
    if (!map || !placing) return
    measureRef.current?.stop() // both use map clicks: placing wins
    setCloseItemEditor((n) => n + 1)
    const popupsBefore = arePopupsEnabled()
    enableShapePopups(false) // this click is for placing, not for opening popups
    map.getCanvas().style.cursor = 'crosshair'

    function onClick(e: maplibregl.MapMouseEvent) {
      const weapon = placing!
      const center: [number, number] = [e.lngLat.lng, e.lngLat.lat]
      const id = nextPlacedId.current++
      justPlacedId.current = id
      setPlaced((list) => [...list, { id, weapon, center }])
      setPlacing(null)
      // Show the whole reach: zoom so the circle fits (room for the box on the left and the zoom buttons on the right)
      const padding = window.innerWidth > 600 ? { top: 40, bottom: 40, left: 40, right: rightRoom() } : 30
      map!.fitBounds(rangeBounds(center, weapon.range_km), { padding, duration: 800 })
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setPlacing(null)
    }
    map.once('click', onClick)
    window.addEventListener('keydown', onKey)

    return () => {
      map.off('click', onClick)
      window.removeEventListener('keydown', onKey)
      map.getCanvas().style.cursor = ''
      // Turn popups back on a moment later, so this same click doesn't open one
      setTimeout(() => enableShapePopups(popupsBefore), 0)
    }
  }, [map, placing])

  // ---------- 4. Visitor actions ----------

  // Country tab: filter, then zoom to that country ("All" → back to the start view)
  function selectCountry(code: string) {
    setCountry(code)
    setReachOn(false) // the reach belongs to one country
    setReachError('')
    setDefenceId(null) // so does the air defence coverage
    setSiteRangeId(null)
    setHiddenSides([]) // each country starts with all its sides shown
    setHiddenLayers([]) // and all its layers
    setHiddenGroups([]) // and all its bases
    if (!map) return
    if (code === ALL) {
      map.flyTo({ center: START_CENTER, zoom: START_ZOOM })
      return
    }
    const box = countryBox(code, locations, events, layers)
    if (box) map.fitBounds(box, { padding: countryPadding(), maxZoom: 9 })
  }

  // Around a country's zoom: room for the zoom buttons (right) and the editor for admins. Phones: small margins.
  function countryPadding() {
    return window.innerWidth > 600 ? { top: 40, bottom: 40, left: 40, right: rightRoom() } : 40
  }

  // /?country=IR (an article's "Back to the map"): zoom to that country once its data has arrived.
  // Only once, and not when the link also has an exact place (/?focus=…): then the place wins.
  const startZoomDone = useRef(false)
  useEffect(() => {
    if (startZoomDone.current || !map || !START.country || START.focus) return
    const box = countryBox(START.country, locations, events, layers)
    if (!box) return // its data isn't loaded yet: try again when it is
    startZoomDone.current = true
    map.fitBounds(box, { padding: countryPadding(), maxZoom: 9 })
  }, [map, locations, events, layers])
  useEffect(() => {
    if (window.location.search || window.location.pathname !== '/') {
      window.history.replaceState(null, '', '/')
    }
  }, [])

  // Leave "Weapon reach": clear everything it drew
  function closeTestMode() {
    setPlacing(null)
    setPlaced([])
    setReachOn(false)
    setReachError('')
    setDefenceId(null)
  }

  // A page of the side panel was chosen
  function changeView(next: View) {
    setOpenEvent(null)
    if (next !== 'history') setSheetUp(true) // phones: a tab pulls the panel up
    if (view === 'reach' && next !== 'reach') closeTestMode()
    if (next !== 'history') setOpenStory(null) // leaving History closes the story: the live map comes back
    if (next === 'news') setNewsSeenAt(Date.now()) // the visitor has seen them now
    setView(next)
  }

  // Open a history story (from the list or its gold label): load it whole, show it in the side panel,
  // and move the map to its first step's camera (or to its label)
  async function openStoryById(id: number) {
    if (view === 'reach') closeTestMode()
    setView('history')
    setStoryError('')
    setStoryLoading(true)
    try {
      const story = await fetchStory(id)
      setOpenStory(story) // the side panel hides: the map gets wider
      setActiveStepId(null)
      // Move the camera a moment later, once the map has taken its new width
      setTimeout(() => {
        const first = story.steps.find((s) => s.camera_lng !== null)
        if (first) moveToStep(first)
        else map?.flyTo({ center: [story.label_lng, story.label_lat], zoom: 5, padding: storyPadding() })
      }, 60)
    } catch {
      setStoryError('Could not open this story. Try again in a moment.')
    } finally {
      setStoryLoading(false)
    }
  }

  // A step clicked in the panel: open it, jump the timeline to its time, and move the map
  function clickStep(step: HistoryStep | null) {
    setActiveStepId(step?.id ?? null)
    if (!step) return
    setSeek((old) => ({ at: step.happens_at, n: (old?.n ?? 0) + 1 }))
    moveToStep(step)
  }

  // The timeline reached another step (playing, or the slider was dragged): open it and move the map
  function timelineStep(step: HistoryStep | null) {
    setActiveStepId(step?.id ?? null)
    if (step) moveToStep(step)
  }

  // A step with a camera: the map flies there. A step without one leaves the map where it is.
  function moveToStep(step: HistoryStep) {
    if (step.camera_lng === null || step.camera_lat === null || step.camera_zoom === null) return
    map?.flyTo({ center: [step.camera_lng, step.camera_lat], zoom: step.camera_zoom, padding: storyPadding() })
  }

   // Room around a story's camera: the map must not hide things under the story card (or the list) and the time bar
  function storyPadding() {
    const box = map?.getContainer().getBoundingClientRect()
    if (!box) return { top: 40, bottom: 40, left: 40, right: 40 }
    // Measure them: they change with the screen
    const card = document.querySelector('.story-card, .story-panel')?.getBoundingClientRect()
    const bar = document.querySelector('.history-timeline')?.getBoundingClientRect()
    if (window.innerWidth > 600) {
      // Computers: the card on the left, the time bar at the bottom
      return {
        top: 40,
        bottom: (bar ? box.bottom - bar.top : 0) + 30,
        left: (card ? card.right - box.left : 0) + 40,
        right: rightRoom(),
      }
    }
    // Phones: the time bar at the top, the card at the bottom
    return {
      top: (bar ? bar.bottom - box.top : 0) + 20,
      bottom: (card ? box.bottom - card.top : 0) + 20,
      left: 20,
      right: 50,
    }
  }

  // Events page: fly to the event that was clicked
  // A unit picked in the Forces panel: fly there and open its popup
  function showUnit(u: OrbatUnit) {
    if (!map || u.lng === null || u.lat === null) return
    if (!visible.units) setVisible((v) => ({ ...v, units: true }))
    map.flyTo({ center: [u.lng, u.lat], zoom: Math.max(map.getZoom(), 9) })
    map.once('moveend', () => openUnitPopup(map, u, units))
  }

  function showEvent(e: MapEvent) {
    map?.flyTo({ center: [e.lng, e.lat], zoom: Math.max(map.getZoom(), 9) })
  }

  // An event picked in the panel or the search: open it in the panel, and fly there
  function openEventCard(e: MapEvent) {
    if (view === 'reach') closeTestMode()
    if (view === 'history') setOpenStory(null)
    setView('events')
    setOpenEvent(e)
    setSheetUp(true)
    showEvent(e)
  }

  function pickSearch(hit: SearchHit) {
    if (hit.kind === 'country') selectCountry(hit.code)
    else if (hit.kind === 'event') openEventCard(hit.event)
    else if (hit.kind === 'unit') showUnit(hit.unit)
    else map?.flyTo({ center: [hit.location.lng, hit.location.lat], zoom: Math.max(map.getZoom(), 10) })
  }

  // Events within 25 km of this one, in the 24 hours around it
  function nearbyCount(e: MapEvent) {
    const t = new Date(e.occurred_at).getTime()
    const kmPerDeg = 111
    return events.filter((o) => {
      if (o.id === e.id || Math.abs(new Date(o.occurred_at).getTime() - t) > 12 * 3600_000) return false
      const dx = (o.lng - e.lng) * kmPerDeg * Math.cos((e.lat * Math.PI) / 180)
      const dy = (o.lat - e.lat) * kmPerDeg
      return Math.hypot(dx, dy) <= 25
    }).length
  }

  function toggle(category: Category) {
    setVisible((v) => ({ ...v, [category]: !v[category] }))
  }

  function toggleSide(sideId: number) {
    setHiddenSides((hidden) => (hidden.includes(sideId) ? hidden.filter((id) => id !== sideId) : [...hidden, sideId]))
  }

  function toggleLayer(name: string) {
    setHiddenLayers((hidden) => (hidden.includes(name) ? hidden.filter((n) => n !== name) : [...hidden, name]))
  }

  // The key's sides: those with frontlines here, plus those that only have units here (so they can be hidden too)
  const legendSides = sidesInCountry(shownLayers, country)
  if (country !== ALL) {
    for (const u of units) {
      if (u.country_code === country && !legendSides.some((s) => s.id === u.side_id)) {
        legendSides.push({ id: u.side_id, name: u.side_name, color: u.side_color, layers: [] })
      }
    }
  }

  const countries = findCountries(locations, events, layers)
  // A country from a link (an article about a country with nothing on the map yet) must be in the picker too,
  // or the picker would show "All countries" while the map is filtered on it
  if (country !== ALL && !countries.includes(country)) countries.push(country)

  // The map key's "On the map" list: how many of each type the selected country has (a type with 0 gets no row)
  const typeCounts: Partial<Record<Category, number>> = {}
  const addOne = (category: Category) => (typeCounts[category] = (typeCounts[category] ?? 0) + 1)
  for (const l of locations) if (inCountry(l.country_code, country)) addOne(l.type_code as Category)
  for (const e of events) if (inCountry(e.country_code, country)) addOne(e.icon === 'fire' ? 'fires' : 'events')
  for (const u of units) if (u.lng !== null && inCountry(u.country_code, country)) addOne('units')
  // Fire hotspots on land: those loaded for the view (a dot can stand for many)
  for (const f of landFires) if (inCountry(f.properties.country, country)) typeCounts.fires = (typeCounts.fires ?? 0) + f.properties.n
  // Fighting / explosion icons drawn inside the country's frontline layers
  for (const l of layers) {
    if (!inCountry(l.country_code, country)) continue
    for (const f of l.geojson.features) {
      const icon = f.properties?.icon
      if (icon === 'fighting' || icon === 'explosion') addOne(icon)
    }
  }
  // The map key's rows of bases in the selected country: one per imported folder (bases with no group: one per type),
  // each with the picture the map uses most for it, so the key looks like the map.
  // One picture only: a KMZ often holds the same icon as several files (other sizes / colors), which looked like copies.
  const legendGroups = country === ALL ? [] : baseGroups(locations, country, 1)

  // The newest frontline date of the selected country, e.g. "21 November 2026"
  const frontlineDate = shownLayers
    .filter((l) => country !== ALL && l.country_code === country)
    .map((l) => l.snapshot_date)
    .sort()
    .pop()
  const newNews = view === 'news' ? 0 : news.filter((n) => new Date(n.published_at).getTime() > newsSeenAt).length

  // News titles follow the country: "Latest from Yemen", or "Latest news" for all countries
  const newsTitle = country === ALL ? 'Latest news' : `Latest from ${countryName(country)}`
  const newsEmpty = country === ALL ? 'No news in the last day.' : `No news about ${countryName(country)} in the last day.`

  // What the side panel shows under the country picker, for each page
  let page
  const countryEvents = events.filter((e) => inCountry(e.country_code, country))
  const frontlineNote =
    country === ALL
      ? null
      : frontlineDate
        ? `Frontlines as of ${new Date(frontlineDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. Areas are approximate and change often.`
        : 'No frontlines drawn for this country yet.'
  if (openEvent && (view === 'events' || view === 'map')) {
    page = <EventDetail key={openEvent.id} event={openEvent} nearby={nearbyCount(openEvent)} onBack={() => setOpenEvent(null)} />
  } else if (view === 'map') {
    page = (
      <NowPanel
        events={countryEvents}
        country={country}
        note={frontlineNote}
        fireCount={typeCounts.fires ?? 0}
        now={updatedAt ?? 0}
        onPickCountry={selectCountry}
        onPickEvent={openEventCard}
        onAllEvents={() => changeView('events')}
      />
    )
  } else if (view === 'events') {
    const shown = [...countryEvents].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    page = <EventsFeed events={shown} onPick={openEventCard} />
  } else if (view === 'forces') {
    page = <ForcesPanel units={units.filter((u) => inCountry(u.country_code, country))} allCountries={country === ALL} onPick={showUnit} />
  } else if (view === 'news') {
    page = (
      <NewsPanel title={newsTitle} emptyText={newsEmpty} news={news} error={newsError} loaded={newsLoaded} lang={newsLang} onLang={setNewsLang} />
    )
  } else if (view === 'history') {
    page = null // history mode: the side panel is hidden, the stories float over the map
  } else if (view === 'articles') {
    // key: a new country or language gives a fresh list, starting from the newest
    page = <ArticlesPanel key={`${country}|${newsLang}`} country={country} lang={newsLang} onLang={setNewsLang} />
  } else {
    page = (
      <>
        <WeaponsPanel
          weapons={attackWeapons.filter((w) => inCountry(w.country_code, country))}
          placed={placed.filter((p) => !isDefence(p.weapon))}
          placing={placing && !isDefence(placing) ? placing : null}
          onPlace={setPlacing}
          onCancelPlacing={() => setPlacing(null)}
          onRemove={(id) => setPlaced((list) => list.filter((p) => p.id !== id))}
          onClearAll={() => setPlaced((list) => list.filter((p) => isDefence(p.weapon)))}
          reach={country === ALL ? null : { countryName: countryName(country), on: reachOn, loading: reachLoading, error: reachError }}
          onToggleReach={() => setReachOn((on) => !on)}
          onHoverWeapon={(km) => map && reachOn && highlightReach(map, km)}
          showCountries={country === ALL}
          onSelectCountry={selectCountry}
        />
        <DefencePanel
          systems={defenceWeapons.filter((w) => inCountry(w.country_code, country))}
          colorOf={defenceColor}
          sitesOf={sitesOf}
          selectedId={defenceId}
          onSelect={(id) => {
            setSiteRangeId(null) // a system from the box replaces the site clicked on the map
            setDefenceId(id)
          }}
          loading={coverageLoading}
          placed={placed.filter((p) => isDefence(p.weapon))}
          placing={placing && isDefence(placing) ? placing : null}
          // The placed ring takes the system's color (the weapons layer colors rings by side_color)
          onPlace={(w) => setPlacing({ ...w, side_color: defenceColor(w) })}
          onCancelPlacing={() => setPlacing(null)}
          onRemove={(id) => setPlaced((list) => list.filter((p) => p.id !== id))}
          onClearAll={() => setPlaced((list) => list.filter((p) => !isDefence(p.weapon)))}
          showCountries={country === ALL}
          onSelectCountry={selectCountry}
        />
      </>
    )
  }

  const dayAgo = (updatedAt ?? 0) - 24 * 3600_000
  const todayCount = countryEvents.filter((e) => e.icon !== 'fire' && new Date(e.occurred_at).getTime() >= dayAgo).length
  const newest = [...countryEvents].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))[0]
  const summary = (
    <>
      <div className="sum-head">
        <span className="top-live-dot" aria-hidden="true" />
        <strong>
          {todayCount} {todayCount === 1 ? 'event' : 'events'} in 24 hours
        </strong>
        <button type="button" className="side-link" onClick={() => setSheetUp(true)}>
          See all
        </button>
      </div>
      {newest && (
        <button type="button" className="now-event sum-event" onClick={() => openEventCard(newest)}>
          <span className="now-dot" style={{ background: newest.color ?? '#c0262d' }} aria-hidden="true" />
          <span className="now-event-text">
            <span className="now-event-title" dir="auto">
              {newest.title}
            </span>
            <span className="now-event-meta">
              {newest.type_name}
              {newest.country_code && ` · ${countryName(newest.country_code)}`} · {agoText(newest.occurred_at)}
            </span>
          </span>
        </button>
      )}
    </>
  )

  return (
    // History mode hides the side panel (story-mode): the map and the history card get the screen
    <div className={historyMode ? 'app story-mode' : 'app'}>
      <TopBar
        countries={countries}
        country={country}
        onSelectCountry={selectCountry}
        events={events}
        locations={locations}
        units={units}
        onPick={pickSearch}
        updatedAt={updatedAt}
        onArticles={() => changeView('articles')}
        onHistory={() => changeView('history')}
      />
      <div className="app-main">
      <Sidebar view={view} onView={changeView} newCount={newNews} summary={summary} expanded={sheetUp} onExpanded={setSheetUp}>
        {page}
      </Sidebar>

      <div className="map-area">
        <div ref={containerRef} className="map" />

        {status && !historyMode && <div className="map-panel status">{status}</div>}

        {/* War Room: a Major development of a war going on pops up here once per visitor */}
        {!historyMode && <WarPopup wars={activeWars} onShow={(lng, lat) => map?.flyTo({ center: [lng, lat], zoom: 8 })} showWarLink />}

        {/* History mode: the open story, or the list of stories to choose from, over the map */}
        {historyMode &&
          (openStory ? (
            <HistoryStory
              key={`story-${openStory.id}`} // a new story starts on its first tab
              story={openStory}
              activeStepId={activeStepId}
              onStep={clickStep}
              onBack={() => setOpenStory(null)}
              onClose={() => changeView('map')}
              timeline={map && <HistoryTimeline key={`timeline-${openStory.id}`} map={map} story={openStory} seek={seek} onStepChange={timelineStep} />}
            />
          ) : (
            <HistoryPanel stories={stories} loading={storyLoading} error={storyError} onOpen={openStoryById} onClose={() => changeView('map')} />
          ))}

        {/* The map key: only once a country is chosen (it shows that country's sides and icons) */}
        {!historyMode && country !== ALL && <MapLegend
          sides={legendSides}
          allCountries={country === ALL}
          hiddenSides={hiddenSides}
          onToggleSide={toggleSide}
          hiddenLayers={hiddenLayers}
          onToggleLayer={toggleLayer}
          showSirens={inCountry(ALERTS_COUNTRY, country)}
          visible={visible}
          onToggle={toggle}
          counts={typeCounts}
          groups={legendGroups}
          hiddenGroups={hiddenGroups}
          onToggleGroup={(key) => setHiddenGroups((hidden) => (hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key]))}
          onShowAll={() => {
            setVisible(ALL_VISIBLE)
            setHiddenGroups([])
          }}
        />}

        {/* The "Bottom of the map" ads. Not in history mode: the story's time bar is there. */}
        {!historyMode && <AdBox zone="map_bottom" className="map-ad" closable />}

        {/* The timeline: ‹ date › (only once some frontline has a date) */}
        {!historyMode && timelineDates.length > 0 && (
          <TimelineBar
            dates={[...new Set(timelineDates.filter((d) => inCountry(d.country_code, country)).map((d) => d.date))]}
            date={timelineDate}
            lastUpdate={
              shownLayers
                .filter((l) => inCountry(l.country_code, country))
                .map((l) => l.snapshot_date)
                .sort()
                .pop() ?? null
            }
            loading={timelineLoading}
            onChange={chooseDate}
          />
        )}

        {/* Right side: the map editors (admins only), left of the zoom buttons */}
        {isAdmin && map && (
          <div className="map-side map-side-right with-editor">
            <Suspense fallback={null}>
              <MapTools map={map} />
              <MapItemEditor
                map={map}
                locations={locations}
                events={events}
                systems={defenceWeapons}
                defaultCountry={country === ALL ? '' : country}
                disabled={editingName !== null}
                closeSignal={closeItemEditor}
                onActiveChange={(on) => {
                  setItemEditorOn(on)
                  if (on) {
                    setPlacing(null) // map clicks are for editing now
                    measureRef.current?.stop()
                  }
                }}
                onHide={setHiddenItem}
                onSaved={(kind) => (kind === 'location' ? loadLocations() : loadEvents())}
              />
              {/* One editor at a time: the frontline editor waits while bases & events are being edited */}
              {!itemEditorOn && (
                <MapEditor
                  map={map}
                  country={country}
                  onEditingChange={setEditingName}
                  onSaved={loadLayers}
                  bases={locations.map((l) => [l.lng, l.lat])}
                  events={events.map((e) => [e.lng, e.lat])}
                />
              )}
            </Suspense>
          </div>
        )}
      </div>
      </div>
    </div>
  )
}