import { useEffect, useMemo, useRef, useState } from 'react'
import { ALL, countryName } from '../map/filters'
import type { MapEvent, MapLocation, OrbatUnit } from '../types'
import WarRoomLink from './WarRoomLink'

// One thing the search can find
export type SearchHit =
  | { kind: 'country'; code: string; label: string }
  | { kind: 'event'; event: MapEvent; label: string }
  | { kind: 'base'; location: MapLocation; label: string }
  | { kind: 'unit'; unit: OrbatUnit; label: string }

interface Props {
  countries: string[] // e.g. ['IR', 'IL', 'YE']
  country: string // 'ALL' or a country code
  onSelectCountry: (code: string) => void
  events: MapEvent[]
  locations: MapLocation[]
  units: OrbatUnit[]
  onPick: (hit: SearchHit) => void
  updatedAt: number | null // when the events were last loaded (ms), null = not yet
  onArticles: () => void
  onHistory: () => void
}

const MAX_HITS = 8

// "just now", "2 min ago", "1 h ago"
function agoText(ms: number) {
  const min = Math.floor((Date.now() - ms) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  return `${Math.floor(min / 60)} h ago`
}

const has = (text: string | null | undefined, q: string) => !!text && text.toLowerCase().includes(q)

// The bar at the top of the map page: the name, the country, a search, "Live", and the other pages.
// On phones it floats over the map: the search, then the countries as a row of buttons.
export default function TopBar(props: Props) {
  const { countries, country, onSelectCountry, events, locations, units, onPick, updatedAt, onArticles, onHistory } = props
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [, tick] = useState(0) // "2 min ago" moves on by itself
  const inputRef = useRef<HTMLInputElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(id)
  }, [])

  // "/" jumps to the search, as the hint in the box says (not while typing somewhere else)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return
      e.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // A click outside closes the results and the phone menu
  useEffect(() => {
    function onDown(e: PointerEvent) {
      if (!boxRef.current?.contains(e.target as Node)) {
        setOpen(false)
        setMenuOpen(false)
      }
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [])

  const hits = useMemo<SearchHit[]>(() => {
    const t = q.trim().toLowerCase()
    if (t.length < 2) return []
    const out: SearchHit[] = []
    for (const code of countries) {
      if (has(countryName(code), t) || code.toLowerCase() === t) out.push({ kind: 'country', code, label: countryName(code) })
    }
    for (const l of locations) if (has(l.name, t)) out.push({ kind: 'base', location: l, label: l.name })
    for (const u of units) {
      if (u.lng !== null && (has(u.name, t) || has(u.short_name, t))) out.push({ kind: 'unit', unit: u, label: u.name })
    }
    const newest = [...events].sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    for (const e of newest) if (has(e.title, t) || has(e.location_name, t)) out.push({ kind: 'event', event: e, label: e.title })
    return out.slice(0, MAX_HITS)
  }, [q, countries, locations, units, events])

  function pick(hit: SearchHit) {
    onPick(hit)
    setQ('')
    setOpen(false)
    inputRef.current?.blur()
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      setOpen(false)
      inputRef.current?.blur()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, hits.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && hits[active]) {
      e.preventDefault()
      pick(hits[active])
    }
  }

  const kindText = (h: SearchHit) =>
    h.kind === 'country'
      ? 'Country'
      : h.kind === 'base'
        ? `${h.location.type_name} · ${countryName(h.location.country_code)}`
        : h.kind === 'unit'
          ? `Unit · ${h.unit.side_name}`
          : `${h.event.type_name}${h.event.country_code ? ` · ${countryName(h.event.country_code)}` : ''}`

  const links = (
    <>
      <button type="button" className="top-link" onClick={onArticles}>
        Articles
      </button>
      <button type="button" className="top-link" onClick={onHistory}>
        History
      </button>
      <a className="top-link" href="/community">
        Community maps
      </a>
    </>
  )

  return (
    <header className="topbar" ref={boxRef}>
      <a className="top-brand" href="/" aria-label="W3Map, live conflict map">
        <span className="top-logo" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
            <circle cx="12" cy="9.5" r="2.5" />
          </svg>
        </span>
        <span className="top-name">
          <strong>W3Map</strong>
          <span>Live conflict map</span>
        </span>
      </a>

      <label className="top-country">
        <span className="sr-only">Country</span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
        </svg>
        <select value={country} onChange={(e) => onSelectCountry(e.target.value)}>
          <option value={ALL}>All countries</option>
          {countries.map((code) => (
            <option key={code} value={code}>
              {countryName(code)}
            </option>
          ))}
        </select>
      </label>

      <div className="top-search">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          ref={inputRef}
          type="search"
          value={q}
          placeholder="Search a place, base or event"
          aria-label="Search a place, base or event"
          role="combobox"
          aria-expanded={open && hits.length > 0}
          aria-controls="top-search-hits"
          aria-activedescendant={open && hits[active] ? `top-hit-${active}` : undefined}
          autoComplete="off"
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        <kbd aria-hidden="true">/</kbd>
        {open && q.trim().length >= 2 && (
          <ul id="top-search-hits" className="top-hits" role="listbox" aria-label="Results">
            {hits.length === 0 && <li className="top-hit-empty">Nothing found for “{q.trim()}”.</li>}
            {hits.map((h, i) => (
              <li
                key={`${h.kind}-${i}`}
                id={`top-hit-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'top-hit active' : 'top-hit'}
                onPointerDown={(e) => e.preventDefault()} // keep the focus, so the click lands
                onClick={() => pick(h)}
                onMouseEnter={() => setActive(i)}
              >
                <span className="top-hit-label" dir="auto">
                  {h.label}
                </span>
                <span className="top-hit-kind">{kindText(h)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <span className="top-gap" />

      {updatedAt !== null && (
        <span className="top-live" title={new Date(updatedAt).toLocaleTimeString()}>
          <span className="top-live-dot" aria-hidden="true" />
          <strong>Live</strong>
          <span className="top-live-ago">· updated {agoText(updatedAt)}</span>
        </span>
      )}

      <span className="top-war">
        <WarRoomLink />
      </span>

      <nav className="top-links" aria-label="Pages">
        {links}
      </nav>
      <a className="top-lang" href="/about?lang=ar" lang="ar">
        عربي
      </a>

      {/* Phones: the pages are in a menu, and the countries are a row of buttons under the search */}
      <button
        type="button"
        className="top-menu-btn"
        aria-label="Menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((o) => !o)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      {menuOpen && (
        <nav className="top-menu" aria-label="Pages" onClick={() => setMenuOpen(false)}>
          <WarRoomLink className="war-link-menu" />
          {links}
          <a className="top-link" href="/about">
            About
          </a>
          <a className="top-link" href="/about?lang=ar" lang="ar">
            عربي
          </a>
        </nav>
      )}
      <div className="top-chips" role="group" aria-label="Country">
        <WarRoomLink className="war-link-chip" />
        {[ALL, ...countries].map((code) => (
          <button
            key={code}
            type="button"
            className={code === country ? 'top-chip active' : 'top-chip'}
            aria-pressed={code === country}
            onClick={() => onSelectCountry(code)}
          >
            {code === ALL ? 'All countries' : countryName(code)}
          </button>
        ))}
      </div>
    </header>
  )
}