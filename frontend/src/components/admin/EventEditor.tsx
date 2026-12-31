// EventEditor.tsx: The event form that opens beside the events list, for a new event or one from the list.
// Place: click the small map, drag the pin, or paste coordinates / a Google Maps link / a town name.
// The country comes from the pin. Warns about a similar event close by in place and time.
// A new event's unsaved form is kept in the browser, so a reload or a closed tab loses nothing.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createEvent, updateEvent, updateEventStatus } from '../../api/admin'
import { fetchWars, setEventWar } from '../../api/wars'
import type { War } from '../../types/wars'
import { getErrorMessage, isUnauthorized } from '../../api/client'
import type { AdminEvent, EventStatus, EventType } from '../../types'
import CountrySelect from '../CountrySelect'
import PickMap from './PickMap'
import { ago, countryAt, findPlace, fmtCoord, kmBetween, readCoordinates, type FoundPlace, type Point } from './place'

interface Props {
  event: AdminEvent | null // null = a new event
  types: EventType[]
  events: AdminEvent[] // all events, to warn about a similar one
  countryName: (code: string | null) => string
  onSaved: (saved: AdminEvent, next: boolean) => void // next = "Save & next" was used
  onOpen: (e: AdminEvent) => void // open another event (from the "similar event" warning)
  onCard: (e: AdminEvent) => void // the photo / source form of this event
  onDelete: (e: AdminEvent) => void
  onClose: () => void
  onLoggedOut: () => void
  hasNext: boolean
}

const DRAFT_KEY = 'admin.eventDraft' // the unsaved new event, in localStorage
const NEAR_KM = 5
const NEAR_MS = 3 * 60 * 60 * 1000 // 3 hours

// Local time as <input type="datetime-local"> wants it: "2026-12-27T08:34"
function toInput(d: Date): string {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

interface Draft {
  title: string
  typeId: string
  point: Point | null
  country: string
  when: string
  status: EventStatus
  description: string
  warId?: string // the War Room it belongs to ('' = none). Optional: drafts saved before it existed have none
}

function blank(): Draft {
  return { title: '', typeId: '', point: null, country: '', when: toInput(new Date()), status: 'unverified', description: '', warId: '' }
}

function fromEvent(e: AdminEvent, types: EventType[]): Draft {
  return {
    title: e.title,
    typeId: String(types.find((t) => t.name === e.type_name)?.id ?? ''),
    point: { lat: e.lat, lng: e.lng },
    country: e.country_code ?? '',
    when: toInput(new Date(e.occurred_at)),
    status: e.status,
    description: e.description ?? '',
    warId: e.war_id ? String(e.war_id) : '',
  }
}

function loadDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null
    return d && typeof d.title === 'string' ? d : null
  } catch {
    return null
  }
}

const STATUSES: { value: EventStatus; label: string; help: string }[] = [
  { value: 'unverified', label: 'To review', help: 'Hidden from the public map until someone confirms it.' },
  { value: 'confirmed', label: 'Confirmed', help: 'Shows on the public map as soon as you save.' },
  { value: 'false', label: 'False', help: 'Kept for the record, never shown on the map.' },
]

const MAX_TITLE = 200

export default function EventEditor(props: Props) {
  const { event, types, events, countryName, onSaved, onOpen, onCard, onDelete, onClose, onLoggedOut, hasNext } = props
  const isNew = event === null

  const [d, setD] = useState<Draft>(() => (isNew ? (loadDraft() ?? blank()) : fromEvent(event, types)))
  const [whereText, setWhereText] = useState(() => (d.point ? fmtCoord(d.point) : ''))
  const [countryFromPin, setCountryFromPin] = useState<string | null>(null) // what the pin says, to show "(from the pin)"
  const [places, setPlaces] = useState<FoundPlace[]>([])
  const [placeMsg, setPlaceMsg] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [draftAt, setDraftAt] = useState<number | null>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const [original, setOriginal] = useState(() => JSON.stringify(d))
  const [wars, setWars] = useState<War[]>([]) // War Room: the wars an event can belong to

  useEffect(() => {
    fetchWars()
      .then((list) => setWars(list))
      .catch(() => {}) // the form works without it (no War Room field)
  }, [])

  // Another event opened in the same panel: start from it
  useEffect(() => {
    const next = isNew ? (loadDraft() ?? blank()) : fromEvent(event, types)
    setD(next)
    setOriginal(JSON.stringify(next))
    setWhereText(next.point ? fmtCoord(next.point) : '')
    setCountryFromPin(null)
    setPlaces([])
    setPlaceMsg('')
    setError('')
    titleRef.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event?.id, isNew])


  // Keep a new event's form in the browser while it is being filled
  useEffect(() => {
    if (!isNew) return
    const t = window.setTimeout(() => {
      if (JSON.stringify(d) === JSON.stringify(blank()) || (!d.title && !d.point && !d.description)) {
        localStorage.removeItem(DRAFT_KEY)
        setDraftAt(null)
      } else {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
        setDraftAt(Date.now())
      }
    }, 600)
    return () => window.clearTimeout(t)
  }, [d, isNew])

  // The type: chosen in the form, or (when the types loaded after the event) the event's own
  const typeId = d.typeId || (!isNew && types.length ? fromEvent(event, types).typeId : '')

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((old) => ({ ...old, [key]: value }))

  // A new place: move the pin and take the country from it (unless someone chose a country by hand)
  async function placeAt(p: Point, keepText = false) {
    setD((old) => ({ ...old, point: p }))
    if (!keepText) setWhereText(fmtCoord(p))
    setPlaces([])
    setPlaceMsg('')
    const code = await countryAt(p.lat, p.lng)
    setCountryFromPin(code)
    if (code) setD((old) => ({ ...old, country: code }))
  }

  // What was typed in "Coordinates or place": coordinates go straight to the pin, words are looked up
  const lookup = useRef<AbortController | null>(null)
  async function readWhere(text: string) {
    const p = readCoordinates(text)
    if (p) return placeAt(p, true)
    if (text.trim().length < 2) return
    lookup.current?.abort()
    const ac = new AbortController()
    lookup.current = ac
    setPlaceMsg('Looking it up…')
    try {
      const found = await findPlace(text, ac.signal)
      setPlaces(found)
      setPlaceMsg(found.length ? '' : 'No place found. Try coordinates, e.g. 48.28, 37.17')
    } catch {
      if (!ac.signal.aborted) setPlaceMsg('Could not look that up. Try coordinates instead.')
    }
  }

  // A similar event: same place (within 5 km) and time (within 3 h)
  const similar = useMemo(() => {
    if (!d.point || !d.when) return null
    const t = new Date(d.when).getTime()
    let best: { e: AdminEvent; km: number; min: number } | null = null
    for (const e of events) {
      if (e.id === event?.id) continue
      const dt = Math.abs(new Date(e.occurred_at).getTime() - t)
      if (dt > NEAR_MS) continue
      const km = kmBetween(d.point, e)
      if (km > NEAR_KM) continue
      if (!best || km < best.km) best = { e, km, min: Math.round(dt / 60000) }
    }
    return best
  }, [d.point?.lat, d.point?.lng, d.when, events, event?.id])

  const dirty = JSON.stringify(d) !== original
  const ready = d.title.trim() !== '' && typeId !== '' && d.point !== null && d.country !== '' && d.when !== ''

  async function save(next: boolean) {
    if (!ready || saving) {
      if (!ready) setError(missing())
      return
    }
    setSaving(true)
    setError('')
    const input = {
      title: d.title.trim(),
      description: d.description.trim(),
      event_type_id: Number(typeId),
      lat: d.point!.lat,
      lng: d.point!.lng,
      country_code: d.country,
      occurred_at: new Date(d.when).toISOString(),
      status: d.status,
    }
    try {
      let id: number
      if (isNew) {
        id = await createEvent(input)
        localStorage.removeItem(DRAFT_KEY)
      } else {
        id = event.id
        await updateEvent(id, input)
        if (d.status !== event.status) await updateEventStatus(id, d.status)
      }
      // War Room: put it in the chosen war, or take it out (only when that changed)
      const warId = d.warId ? Number(d.warId) : null
      if (warId !== (event?.war_id ?? null)) await setEventWar(id, warId)
      const type = types.find((t) => t.id === input.event_type_id)
      const saved: AdminEvent = {
        ...(event ?? { created_by_username: 'you', image_id: null, source: null, checked: false }),
        id,
        title: input.title,
        description: input.description || null,
        occurred_at: input.occurred_at,
        status: input.status,
        type_name: type?.name ?? event?.type_name ?? '',
        type_color: type?.color ?? null,
        country_code: input.country_code,
        lat: input.lat,
        lng: input.lng,
        war_id: warId,
      }
      setOriginal(JSON.stringify(d))
      if (isNew) {
        const fresh = { ...blank(), typeId: typeId, status: d.status, warId: d.warId } // the next one is often the same kind (and the same war)
        setD(fresh)
        setOriginal(JSON.stringify(fresh))
        setWhereText('')
        setCountryFromPin(null)
      }
      onSaved(saved, next)
    } catch (err) {
      if (isUnauthorized(err)) onLoggedOut()
      else setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  function missing(): string {
    const m: string[] = []
    if (!d.title.trim()) m.push('a title')
    if (!typeId) m.push('a type')
    if (!d.point) m.push('a place')
    if (!d.country) m.push('a country')
    return `Add ${m.join(', ')} first.`
  }

  function close() {
    if (dirty && !isNew && !window.confirm('Close without saving your changes?')) return
    onClose()
  }

  // Ctrl/⌘ + Enter saves, Esc closes
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        save(hasNext || isNew)
      } else if (e.key === 'Escape' && !(e.target as HTMLElement).closest('.ev-places')) {
        close()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // "Your time (UTC+3). Saved as 05:34 UTC."
  const offsetH = -new Date().getTimezoneOffset() / 60
  const utcLine = d.when
    ? `Your time (UTC${offsetH >= 0 ? '+' : ''}${offsetH}). Saved as ${new Date(d.when).toISOString().slice(11, 16)} UTC.`
    : ''
  const statusHelp = STATUSES.find((s) => s.value === d.status)?.help
  const type = types.find((t) => String(t.id) === typeId)

  return (
    <aside className="ev-panel" aria-label={isNew ? 'New event' : 'Edit event'}>
      <div className="ev-panel-head">
        <div className="t">
          <small>{isNew ? 'Not saved yet' : `Event #${event.id} · by ${event.created_by_username}`}</small>
          <h2>{isNew ? 'New event' : 'Edit event'}</h2>
        </div>
        {!isNew && (
          <a className="icon-btn" href={`/?focus=${event.lng},${event.lat}`} target="_blank" rel="noreferrer" title="Open on the public map" aria-label="Open on the public map">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
          </a>
        )}
        <button type="button" className="icon-btn" onClick={close} aria-label="Close (Esc)" title="Close · Esc">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <form
        className="ev-panel-body"
        onSubmit={(e) => {
          e.preventDefault()
          save(false)
        }}
      >
        {similar && (
          <div className="adm-note warn" role="status">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a15c00" strokeWidth="2" aria-hidden="true" style={{ flex: 'none', marginTop: 1 }}>
              <path d="M12 3l10 18H2z" />
              <path d="M12 10v4M12 17v.5" />
            </svg>
            <div className="grow">
              <strong>Maybe the same event:</strong> "{similar.e.title}", {similar.km < 1 ? `${Math.round(similar.km * 1000)} m` : `${similar.km.toFixed(1)} km`} away,{' '}
              {similar.min} min {new Date(similar.e.occurred_at).getTime() < new Date(d.when).getTime() ? 'earlier' : 'later'} ({similar.e.status === 'unverified' ? 'to review' : similar.e.status}).{' '}
              <button type="button" className="link-button" onClick={() => onOpen(similar.e)}>
                Open it
              </button>
            </div>
          </div>
        )}

        <section className="ev-section">
          <h3>What happened</h3>
          <label className="ev-field">
            <span className="row-between">
              Title <span className="help">{d.title.length} / {MAX_TITLE}</span>
            </span>
            <input ref={titleRef} value={d.title} maxLength={MAX_TITLE} onChange={(e) => set('title', e.target.value)} placeholder="Drone strike on fuel depot near Belgorod" dir="auto" autoFocus />
            <span className="help">Short and factual: what, where.</span>
          </label>
          <div className="ev-field" role="radiogroup" aria-label="Type">
            Type
            <div className="ev-chips">
              {types.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={typeId === String(t.id)} className="ev-chip" onClick={() => set('typeId', String(t.id))}>
                  <span className="type-dot" style={{ background: t.color ?? '#8b95a3', margin: 0 }} />
                  {t.name}
                </button>
              ))}
              {types.length === 0 && <span className="help">Loading types…</span>}
            </div>
          </div>
        </section>

        <section className="ev-section">
          <h3>Where</h3>
          <PickMap point={d.point} onPick={(p) => placeAt(p)} pinColor={type?.color ?? '#c8102e'} hint={d.point ? 'Drag the pin to adjust' : 'Click the map to place the pin'} />
          <div className="ev-inline" style={{ gap: 10 }}>
            <label className="ev-field" style={{ position: 'relative' }}>
              Coordinates or place
              <input
                value={whereText}
                onChange={(e) => {
                  setWhereText(e.target.value)
                  const p = readCoordinates(e.target.value)
                  if (p) placeAt(p, true)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    readWhere(whereText)
                  }
                }}
                onBlur={() => {
                  if (!readCoordinates(whereText) && whereText.trim() && !d.point) readWhere(whereText)
                }}
                onPaste={(e) => {
                  const text = e.clipboardData.getData('text')
                  const p = readCoordinates(text)
                  if (p) {
                    e.preventDefault()
                    setWhereText(fmtCoord(p))
                    placeAt(p, true)
                  }
                }}
                placeholder="48.2841, 37.1752"
                aria-invalid={whereText.trim() !== '' && !d.point && places.length === 0 && placeMsg !== '' && placeMsg !== 'Looking it up…'}
                style={{ fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 13 }}
              />
              {places.length > 0 && (
                <ul className="ev-places cmdk-list" style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 5, background: '#fff', border: '1px solid var(--border)', borderRadius: 8, boxShadow: '0 8px 24px rgba(0,0,0,.12)', fontWeight: 400 }}>
                  {places.map((p) => (
                    <li key={`${p.lat},${p.lng}`}>
                      <button
                        type="button"
                        className="cmdk-item"
                        style={{ width: '100%', border: 0, background: 'none', textAlign: 'left' }}
                        onClick={() => {
                          setWhereText(p.name)
                          placeAt(p, true)
                        }}
                      >
                        {p.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </label>
            <label className="ev-field" style={{ flex: '0 0 42%' }}>
              Country
              <CountrySelect value={d.country} onChange={(c) => set('country', c)} required />
            </label>
          </div>
          <span className="ev-field">
            <span className="help">
              {placeMsg ||
                (countryFromPin && d.country === countryFromPin ? `${countryName(countryFromPin)}, taken from the pin. ` : '') +
                  'Paste "lat, lng", a Google Maps link, or type a town and press Enter.'}
            </span>
          </span>
        </section>

        <section className="ev-section">
          <h3>When and how sure</h3>
          <div className="ev-field">
            <label htmlFor="ev-when">Happened at</label>
            <div className="ev-inline">
              <input id="ev-when" type="datetime-local" value={d.when} onChange={(e) => set('when', e.target.value)} required />
              <button type="button" className="abtn" onClick={() => set('when', toInput(new Date()))}>
                Now
              </button>
              <button type="button" className="abtn" onClick={() => set('when', toInput(new Date((d.when ? new Date(d.when).getTime() : Date.now()) - 3600000)))} title="One hour earlier">
                −1 h
              </button>
            </div>
            <span className="help">{utcLine}</span>
          </div>
          <div className="ev-field">
            Status
            <div className="ev-seg" role="radiogroup" aria-label="Status">
              {STATUSES.map((s) => (
                <button key={s.value} type="button" role="radio" aria-checked={d.status === s.value} className={s.value} onClick={() => set('status', s.value)}>
                  {d.status === s.value && s.value === 'confirmed' ? '✓ ' : ''}
                  {s.label}
                </button>
              ))}
            </div>
            <span className="help">{statusHelp}</span>
          </div>
          {wars.length > 0 && (
            <label className="ev-field">
              <span>
                War Room <span className="help">· optional</span>
              </span>
              <select value={d.warId ?? ''} onChange={(e) => set('warId', e.target.value)}>
                <option value="">None</option>
                {wars
                  .filter((w) => !w.ended_on || String(w.id) === d.warId)
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.title}
                      {w.ended_on ? ' (ended)' : ''}
                    </option>
                  ))}
              </select>
              <span className="help">The event also shows on that war's page. It stays on the main map.</span>
            </label>
          )}
          <label className="ev-field">
            <span>
              Description <span className="help">· optional</span>
            </span>
            <textarea rows={3} value={d.description} onChange={(e) => set('description', e.target.value)} dir="auto" />
          </label>
        </section>

        {!isNew && (
          <section className="ev-section">
            <h3>More</h3>
            <div className="ev-chips">
              <button type="button" className="abtn small" onClick={() => onCard(event)}>
                {event.checked ? 'Edit card (photo, source)' : 'Add card (photo, source)'}
              </button>
              <button type="button" className="abtn small danger" onClick={() => onDelete(event)}>
                Delete event
              </button>
            </div>
            <span className="ev-field">
              <span className="help">Happened {ago(event.occurred_at)} in {countryName(event.country_code)}</span>
            </span>
          </section>
        )}

        {error && (
          <p className="adm-note bad" role="alert" style={{ margin: 0 }}>
            {error}
          </p>
        )}
        <button type="submit" hidden />
      </form>

      <div className="ev-panel-foot">
        <span className="grow" aria-live="polite">
          {isNew ? (draftAt ? '● Draft kept in this browser' : 'Ctrl ↵ saves') : dirty ? '● Not saved' : 'No changes'}
        </span>
        <button type="button" className="abtn" onClick={close}>
          Cancel
        </button>
        {(hasNext || isNew) && (
          <button type="button" className="abtn" disabled={saving} onClick={() => save(false)}>
            Save
          </button>
        )}
        <button type="button" className="abtn primary" disabled={saving} onClick={() => save(hasNext || isNew)} title="Ctrl + Enter">
          {saving ? 'Saving…' : isNew ? 'Save & add another' : hasNext ? 'Save & next' : 'Save'}
          {!saving && <span className="kbd">Ctrl ↵</span>}
        </button>
      </div>
    </aside>
  )
}