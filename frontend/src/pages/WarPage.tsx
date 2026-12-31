// The War Room: a special page for one war, at /war/<slug> (Arabic: ?lang=ar).
// The day counter, the situation summary, a few numbers, the map of one day's events, the key developments
// the team writes, and a strip of every day of the war (click a day to see it).
import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import SiteHeader from '../components/SiteHeader'
import WarPopup from '../components/WarPopup'
import { fetchWarDay, fetchWarPage } from '../api/wars'
import { fetchLocations } from '../api/locations'
import { useActiveWars } from '../hooks/useActiveWars'
import { setupEventLayers, showEvents } from '../map/Eventslayer'
import { setupLocationLayers, showLocations } from '../map/locationsLayer'
import { MAPTILER_KEY, MAP_STYLE, START_CENTER, START_ZOOM } from '../map/config'
import type { MapLocation } from '../types'
import type { WarDay, WarDevelopment, WarPageData } from '../types/wars'

maplibregl.setWorkerUrl(workerUrl)

const REFRESH_MS = 60_000 // while the war goes on, the page asks again every minute

const TEXT = {
  en: {
    live: 'Live, updated',
    ended: (date: string, days: number) => `Ended on ${date}, after ${days} days`,
    sub: 'Every confirmed event and the key developments, day by day.',
    day: 'Day',
    sep: ', ',
    share: 'Share',
    copied: 'Link copied',
    situation: 'Situation',
    lastDayEvents: 'Events today',
    endDayEvents: 'Events on the last day',
    days7: '7 days',
    developments: 'Key developments',
    all: 'All',
    majorOnly: 'Major only',
    major: 'Major',
    showOnMap: 'Show on map',
    today: 'Today',
    yesterday: 'Yesterday',
    noDevelopments: 'No developments on this day.',
    byDay: 'Day by day',
    byDayHelp: "Each bar is one day's confirmed events. Pick a day to see it on the map.",
    showing: 'Showing',
    backToToday: 'Back to today',
    events: (n: number) => `${n} ${n === 1 ? 'event' : 'events'}`,
    loading: 'Loading…',
    notFound: 'This war does not exist.',
    error: 'Could not load the War Room. Try again in a moment.',
    noMapKey: 'The map is not set up (VITE_MAPTILER_KEY).',
    legendEvent: 'Event',
    legendBase: 'Bases in the countries at war',
    timeOf: (city: string) => `${city} time`,
  },
  ar: {
    live: 'مباشر، آخر تحديث',
    ended: (date: string, days: number) => `انتهت في ${date} بعد ${days} يومًا`,
    sub: 'كل حدث مؤكد وأهم التطورات، يومًا بيوم.',
    day: 'يوم',
    sep: '، ',
    share: 'مشاركة',
    copied: 'تم نسخ الرابط',
    situation: 'الوضع',
    lastDayEvents: 'أحداث اليوم',
    endDayEvents: 'أحداث اليوم الأخير',
    days7: '7 أيام',
    developments: 'أهم التطورات',
    all: 'الكل',
    majorOnly: 'الكبرى فقط',
    major: 'كبير',
    showOnMap: 'عرض على الخريطة',
    today: 'اليوم',
    yesterday: 'أمس',
    noDevelopments: 'لا تطورات في هذا اليوم.',
    byDay: 'يومًا بيوم',
    byDayHelp: 'كل عمود هو أحداث يوم واحد المؤكدة. اختر يومًا لتراه على الخريطة.',
    showing: 'يعرض',
    backToToday: 'العودة إلى اليوم',
    events: (n: number) => `${n} حدث`,
    loading: 'جارٍ التحميل…',
    notFound: 'هذه الحرب غير موجودة.',
    error: 'تعذر تحميل غرفة الحرب. حاول بعد قليل.',
    noMapKey: 'الخريطة غير مهيأة.',
    legendEvent: 'حدث',
    legendBase: 'القواعد في الدول المشاركة',
    timeOf: (city: string) => `بتوقيت ${city}`,
  },
}

// The time zone's city in Arabic, for "بتوقيت …"
const CITY_AR: Record<string, string> = { Beirut: 'بيروت', Jerusalem: 'القدس', Tehran: 'طهران', Baghdad: 'بغداد', Riyadh: 'الرياض', Dubai: 'دبي', Qatar: 'الدوحة' }

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`)
const dayNumber = (start: string, date: string) => Math.round((toUtc(date) - toUtc(start)) / 86_400_000) + 1
const addDays = (date: string, n: number) => new Date(toUtc(date) + n * 86_400_000).toISOString().slice(0, 10)

export default function WarPage({ slug }: { slug: string }) {
  const ar = new URLSearchParams(window.location.search).get('lang') === 'ar'
  const t = ar ? TEXT.ar : TEXT.en
  const locale = ar ? 'ar' : 'en-GB'

  const [data, setData] = useState<WarPageData | null>(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<string | null>(null) // the day chosen in the strip (null = the last day)
  const [day, setDay] = useState<WarDay | null>(null)
  const [majorOnly, setMajorOnly] = useState(false)
  const [open, setOpen] = useState<number | null>(null) // the development whose details are open
  const [locations, setLocations] = useState<MapLocation[]>([])
  const [loadedAt, setLoadedAt] = useState<Date | null>(null)
  const [copied, setCopied] = useState(false)
  const [mapReady, setMapReady] = useState(false)
  const mapError = MAPTILER_KEY ? '' : t.noMapKey
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const activeWars = useActiveWars()

  const war = data?.war
  const date = picked ?? war?.last_day ?? null
  const tz = war?.time_zone ?? 'UTC'
  const cityEn = tz.split('/').pop()!.replace(/_/g, ' ')
  const city = ar ? (CITY_AR[cityEn] ?? cityEn) : cityEn

  // ---------- Loading ----------

  // The page, again every minute while the war goes on
  useEffect(() => {
    let alive = true
    const load = () =>
      fetchWarPage(slug)
        .then((d) => {
          if (!alive) return
          setData(d)
          setLoadedAt(new Date())
          document.title = `${(ar && d.war.title_ar) || d.war.title} | W3Map War Room`
        })
        .catch((err) => alive && setError(err?.response?.status === 404 ? t.notFound : t.error))
    load()
    const timer = setInterval(load, REFRESH_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [slug]) // eslint-disable-line react-hooks/exhaustive-deps

  // The chosen day's events and developments (the last day is asked again with the page)
  const refreshKey = picked === null ? loadedAt : null
  useEffect(() => {
    if (!date) return
    let alive = true
    fetchWarDay(slug, date)
      .then((d) => alive && setDay(d))
      .catch(() => alive && setDay({ date, events: [], developments: [] }))
    return () => {
      alive = false
    }
  }, [slug, date, refreshKey])

  // The condensed type of the day counter: only this page needs it
  useEffect(() => {
    if (document.getElementById('war-font')) return
    const link = document.createElement('link')
    link.id = 'war-font'
    link.rel = 'stylesheet'
    link.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Condensed:wght@700&display=swap'
    document.head.appendChild(link)
  }, [])

  useEffect(() => {
    fetchLocations()
      .then(setLocations)
      .catch(() => {}) // the page works without the bases
  }, [])

  // ---------- The map ----------

  // Made once the war is known, so it opens where the war is
  useEffect(() => {
    if (!war || mapRef.current || !containerRef.current || !MAPTILER_KEY) return
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: war.center_lng !== null && war.center_lat !== null ? [war.center_lng, war.center_lat] : START_CENTER,
      zoom: war.zoom ?? START_ZOOM,
    })
    map.addControl(new maplibregl.NavigationControl(), 'top-right')
    map.on('load', async () => {
      await setupLocationLayers(map)
      setupEventLayers(map) // events above bases
      setMapReady(true)
    })
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      setMapReady(false)
    }
  }, [war?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // The bases of the countries at war
  useEffect(() => {
    if (!mapReady || !war) return
    showLocations(mapRef.current!, locations.filter((l) => war.country_codes.includes(l.country_code)))
  }, [mapReady, locations, war?.country_codes.join()]) // eslint-disable-line react-hooks/exhaustive-deps

  // The chosen day's events
  useEffect(() => {
    if (!mapReady) return
    showEvents(mapRef.current!, day?.events ?? [])
  }, [mapReady, day])

  function showOnMap(lng: number, lat: number) {
    mapRef.current?.flyTo({ center: [lng, lat], zoom: 8 })
    containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  // ---------- Developments, grouped by day ----------

  const groups = useMemo(() => {
    if (!day || !war) return []
    const dayOf = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })
    const list = day.developments.filter((d) => !majorOnly || d.major)
    const out: { key: string; label: string; items: WarDevelopment[] }[] = []
    for (const d of list) {
      const key = dayOf.format(new Date(d.happened_at))
      let g = out.find((x) => x.key === key)
      if (!g) {
        const label =
          key === war.last_day && war.active
            ? t.today
            : key === addDays(war.last_day, -1) && war.active
              ? t.yesterday
              : `${t.day} ${dayNumber(war.started_on, key)}${t.sep}${new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(toUtc(key))}`
        g = { key, label, items: [] }
        out.push(g)
      }
      g.items.push(d)
    }
    return out
  }, [day, war, majorOnly, tz, t, locale])

  // ---------- Small helpers ----------

  const timeText = (iso: string | Date) => new Intl.DateTimeFormat(locale, { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
  const dateText = (d: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(toUtc(d))
  const shortDate = (d: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(toUtc(d))

  async function share() {
    const url = window.location.href
    const title = war ? (ar && war.title_ar) || war.title : 'W3Map War Room'
    try {
      if (navigator.share) await navigator.share({ title, url })
      else {
        await navigator.clipboard.writeText(url)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
      }
    } catch {
      // the visitor closed the share sheet
    }
  }

  const langHref = (toAr: boolean) => `/war/${slug}${toAr ? '?lang=ar' : ''}`

  // ---------- Page ----------

  const header = (
    <SiteHeader ar={ar} warCurrent={slug} langLink={{ href: langHref(!ar), label: ar ? 'English' : 'عربي', lang: ar ? 'en' : 'ar' }} />
  )

  if (error || !data || !war) {
    return (
      <div className="war-page" dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'}>
        {header}
        <main className="war-main">
          <p className={error ? 'war-message bad' : 'war-message'} role={error ? 'alert' : 'status'}>
            {error || t.loading}
          </p>
          {error && (
            <a className="war-btn-light" href="/">
              W3Map
            </a>
          )}
        </main>
      </div>
    )
  }

  const title = (ar && war.title_ar) || war.title
  const situation = (ar && war.situation_ar) || war.situation
  const max = Math.max(1, ...data.days.map((d) => d.events))
  const firstDayShown = data.days[0]?.date ?? war.started_on
  const mid = data.days[Math.floor((data.days.length - 1) / 2)]

  return (
    <div className="war-page" dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'}>
      {header}

      <section className="war-head">
        <div className="war-head-in">
          <div className="war-head-text">
            <p className={war.active ? 'war-live' : 'war-live over'}>
              {war.active ? (
                <>
                  <span className="war-live-dot" aria-hidden="true" />
                  {t.live} {loadedAt ? timeText(loadedAt) : ''} {t.timeOf(city)}
                </>
              ) : (
                t.ended(dateText(war.ended_on!), war.day)
              )}
            </p>
            <h1 dir="auto">{title}</h1>
            <p className="war-sub">{t.sub}</p>
          </div>
          <div className="war-head-side">
            <div className="war-day">
              <span>{t.day}</span>
              <strong>{war.day}</strong>
            </div>
            <div className="war-head-btns">
              <button type="button" className="war-btn-dark" onClick={share}>
                {copied ? t.copied : t.share}
              </button>
              <div className="war-lang" role="group" aria-label={ar ? 'اللغة' : 'Language'}>
                <a href={langHref(false)} aria-current={!ar ? 'true' : undefined} lang="en">
                  EN
                </a>
                <a href={langHref(true)} aria-current={ar ? 'true' : undefined} lang="ar">
                  عربي
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="war-main">
        <section className="war-card war-situation" aria-label={t.situation}>
          <div className="war-situation-text">
            <h2>
              {t.situation}
              {war.situation_updated_at && `, ${shortDate(new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(war.situation_updated_at)))} ${timeText(war.situation_updated_at)}`}
            </h2>
            {situation && <p dir="auto">{situation}</p>}
          </div>
          <dl className="war-stats">
            {data.stats.by_type.map((s) => (
              <div key={s.name}>
                <dt>
                  {s.name}
                  {t.sep}
                  {t.days7}
                </dt>
                <dd>{s.count}</dd>
              </div>
            ))}
            <div>
              <dt>{war.active ? t.lastDayEvents : t.endDayEvents}</dt>
              <dd className="red">{data.stats.last_day_events}</dd>
            </div>
          </dl>
        </section>

        <section className="war-card war-map-card" aria-label={ar ? 'الخريطة' : 'Map'}>
          <div ref={containerRef} className="war-map" />
          {mapError && <p className="war-map-error">{mapError}</p>}
          <div className="war-map-day">
            {t.showing} {t.day} {dayNumber(war.started_on, date!)}
            {date === war.last_day && war.active ? `${t.sep}${t.today.toLowerCase()}` : `${t.sep}${shortDate(date!)}`}
            {picked && picked !== war.last_day && (
              <button type="button" onClick={() => setPicked(null)}>
                {t.backToToday}
              </button>
            )}
          </div>
          <WarPopup wars={activeWars.filter((w) => w.slug === slug)} ar={ar} onShow={showOnMap} />
          <div className="war-legend">
            <span>
              <i className="war-legend-dot" aria-hidden="true" />
              {t.legendEvent}
            </span>
            <span>
              <i className="war-legend-base" aria-hidden="true" />
              {t.legendBase}
            </span>
          </div>
        </section>

        <section className="war-card war-devs" aria-label={t.developments}>
          <div className="war-devs-head">
            <h2>{t.developments}</h2>
            <div className="war-filter" role="group" aria-label={ar ? 'تصفية' : 'Filter'}>
              <button type="button" aria-pressed={!majorOnly} onClick={() => setMajorOnly(false)}>
                {t.all}
              </button>
              <button type="button" aria-pressed={majorOnly} onClick={() => setMajorOnly(true)}>
                {t.majorOnly}
              </button>
            </div>
          </div>
          <div className="war-devs-list">
            {groups.length === 0 && <p className="war-empty">{t.noDevelopments}</p>}
            {groups.map((g) => (
              <div key={g.key}>
                <h3 className="war-group">{g.label}</h3>
                {g.items.map((d) => {
                  const details = (ar && d.details_ar) || d.details
                  return (
                    <article key={d.id} className={d.major ? 'war-dev major' : 'war-dev'}>
                      <time dateTime={d.happened_at}>{timeText(d.happened_at)}</time>
                      <div>
                        {d.major && <span className="war-tag">{t.major}</span>}
                        {details ? (
                          <button type="button" className="war-dev-title" aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)} dir="auto">
                            {(ar && d.headline_ar) || d.headline}
                          </button>
                        ) : (
                          <p className="war-dev-title" dir="auto">
                            {(ar && d.headline_ar) || d.headline}
                          </p>
                        )}
                        {details && open === d.id && (
                          <p className="war-dev-details" dir="auto">
                            {details}
                          </p>
                        )}
                        {d.lng !== null && d.lat !== null && (
                          <button type="button" className="war-dev-map" onClick={() => showOnMap(d.lng!, d.lat!)}>
                            {t.showOnMap}
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            ))}
          </div>
        </section>

        <section className="war-card war-days" aria-label={t.byDay}>
          <div className="war-days-head">
            <h2>{t.byDay}</h2>
            <p>{t.byDayHelp}</p>
          </div>
          <div className="war-bars">
            {data.days.map((d) => {
              const n = dayNumber(war.started_on, d.date)
              const state = d.date === date ? 'on' : d.date > date! ? 'after' : ''
              return (
                <button
                  key={d.date}
                  type="button"
                  className={`war-bar ${state}`}
                  style={{ height: `${Math.max(4, Math.round((d.events / max) * 100))}%` }}
                  aria-label={`${t.day} ${n}${t.sep}${shortDate(d.date)}${t.sep}${t.events(d.events)}`}
                  aria-pressed={d.date === date}
                  title={`${t.day} ${n}, ${shortDate(d.date)}: ${t.events(d.events)}`}
                  onClick={() => setPicked(d.date === war.last_day ? null : d.date)}
                />
              )
            })}
          </div>
          <div className="war-bars-foot">
            <span>
              {t.day} {dayNumber(war.started_on, firstDayShown)}
            </span>
            {mid && data.days.length > 2 && (
              <span>
                {t.day} {dayNumber(war.started_on, mid.date)}
              </span>
            )}
            <span>
              {t.day} {war.day}
              {war.active ? `${t.sep}${t.today.toLowerCase()}` : ''}
            </span>
          </div>
        </section>
      </main>
    </div>
  )
}