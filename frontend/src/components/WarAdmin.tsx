// WarAdmin.tsx: Admin → War Room. Write the key developments of a war and its situation summary (editors),
// and start, change or end a war (admins). A war's events are chosen in the event editor ("War Room").
import { useEffect, useState } from 'react'
import { getErrorMessage, hasRole, isUnauthorized, type Role } from '../api/client'
import {
  createDevelopment,
  createWar,
  deleteDevelopment,
  deleteWar,
  fetchDevelopments,
  fetchWarEvents,
  fetchWars,
  saveSituation,
  setWarEnded,
  updateDevelopment,
  updateWar,
} from '../api/wars'
import type { War, WarDevelopment, WarEventOption, WarInput } from '../types/wars'

interface Props {
  role: Role | null
  onLoggedOut: () => void
}

const CHOSEN_KEY = 'admin.warId' // the war last worked on

// Local time as <input type="datetime-local"> wants it: "2026-12-31T14:20"
function toInput(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const todayText = () => toInput(new Date()).slice(0, 10)

// How long a Major development pops up on the maps (minutes). The backend accepts the same list.
const POPUP_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 15, label: '15 minutes' },
  { minutes: 30, label: '30 minutes' },
  { minutes: 60, label: '1 hour' },
  { minutes: 120, label: '2 hours' },
  { minutes: 360, label: '6 hours' },
  { minutes: 720, label: '12 hours' },
  { minutes: 1440, label: '24 hours' },
  { minutes: 0, label: 'No popup' },
]
const popupLabel = (minutes: number) => POPUP_OPTIONS.find((o) => o.minutes === minutes)?.label ?? `${minutes} minutes`

interface DevDraft {
  id: number | null // null = a new development
  when: string
  headline: string
  headlineAr: string
  details: string
  detailsAr: string
  major: boolean
  popupMinutes: number // how long a Major one pops up on the maps
  eventId: string // '' = no map event
}
const blankDev = (): DevDraft => ({ id: null, when: toInput(new Date()), headline: '', headlineAr: '', details: '', detailsAr: '', major: false, popupMinutes: 120, eventId: '' })

interface WarDraft {
  slug: string
  title: string
  titleAr: string
  startedOn: string
  endedOn: string
  countries: string // "IR, IL, QA"
  lng: string
  lat: string
  zoom: string
}
const blankWar = (): WarDraft => ({ slug: '', title: '', titleAr: '', startedOn: todayText(), endedOn: '', countries: '', lng: '', lat: '', zoom: '' })
const warDraftOf = (w: War): WarDraft => ({
  slug: w.slug,
  title: w.title,
  titleAr: w.title_ar ?? '',
  startedOn: w.started_on,
  endedOn: w.ended_on ?? '',
  countries: w.country_codes.join(', '),
  lng: w.center_lng === null ? '' : String(w.center_lng),
  lat: w.center_lat === null ? '' : String(w.center_lat),
  zoom: w.zoom === null ? '' : String(w.zoom),
})

const dayOf = (w: War) => {
  const last = w.ended_on ?? todayText()
  return Math.round((Date.parse(`${last}T00:00:00Z`) - Date.parse(`${w.started_on}T00:00:00Z`)) / 86_400_000) + 1
}

export default function WarAdmin({ role, onLoggedOut }: Props) {
  const isAdmin = hasRole(role, 'admin')
  const [wars, setWars] = useState<War[] | null>(null)
  const [warId, setWarId] = useState<number | null>(() => Number(localStorage.getItem(CHOSEN_KEY)) || null)
  const [tab, setTab] = useState<'devs' | 'settings'>('devs')
  const [creating, setCreating] = useState(false) // the settings form is for a new war
  const [devs, setDevs] = useState<WarDevelopment[]>([])
  const [warEvents, setWarEvents] = useState<WarEventOption[]>([])
  const [dev, setDev] = useState<DevDraft>(blankDev)
  const [showArabic, setShowArabic] = useState(false)
  const [situation, setSituation] = useState('')
  const [situationAr, setSituationAr] = useState('')
  const [warForm, setWarForm] = useState<WarDraft>(blankWar)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const war = wars?.find((w) => w.id === warId) ?? null

  function fail(err: unknown) {
    if (isUnauthorized(err)) onLoggedOut()
    else setError(getErrorMessage(err))
  }

  function say(text: string) {
    setError('')
    setMessage(text)
    setTimeout(() => setMessage((m) => (m === text ? '' : m)), 3000)
  }

  // ---------- Loading ----------

  // The list of wars; chooseId = the war to open (else the one open now, else the first going on)
  function showWars(list: War[], chooseId?: number) {
    setWars(list)
    const keep = chooseId ?? (list.some((w) => w.id === warId) ? warId : (list.find((w) => !w.ended_on) ?? list[0])?.id ?? null)
    setWarId(keep ?? null)
  }

  async function loadWars(chooseId?: number) {
    try {
      showWars(await fetchWars(), chooseId)
    } catch (err) {
      fail(err)
    }
  }

  useEffect(() => {
    fetchWars()
      .then((list) => showWars(list))
      .catch(fail)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Another war chosen: its summary and settings go in the forms, and the development form starts empty
  const [formsFor, setFormsFor] = useState<number | null>(null)
  if (war && war.id !== formsFor) {
    setFormsFor(war.id)
    setSituation(war.situation ?? '')
    setSituationAr(war.situation_ar ?? '')
    setWarForm(warDraftOf(war))
    setDev(blankDev())
  }

  // ...and its developments and events are loaded
  useEffect(() => {
    if (!war) return
    localStorage.setItem(CHOSEN_KEY, String(war.id))
    Promise.all([fetchDevelopments(war.id), fetchWarEvents(war.id)])
      .then(([d, e]) => {
        setDevs(d)
        setWarEvents(e)
      })
      .catch(fail)
  }, [war?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Developments ----------

  async function saveDev(e: React.FormEvent) {
    e.preventDefault()
    if (!war || busy) return
    setBusy('dev')
    setError('')
    const input = {
      happened_at: new Date(dev.when).toISOString(),
      headline: dev.headline,
      headline_ar: dev.headlineAr,
      details: dev.details,
      details_ar: dev.detailsAr,
      major: dev.major,
      popup_minutes: dev.major ? dev.popupMinutes : 0, // a normal development never pops up
      event_id: dev.eventId ? Number(dev.eventId) : null,
    }
    try {
      if (dev.id === null) await createDevelopment(war.id, input)
      else await updateDevelopment(dev.id, input)
      setDevs(await fetchDevelopments(war.id))
      say(
        dev.id === null
          ? dev.major && dev.popupMinutes > 0
            ? `Added. It pops up on the maps for ${popupLabel(dev.popupMinutes)}.`
            : 'Added.'
          : 'Saved.',
      )
      setDev(blankDev())
      setShowArabic(false)
    } catch (err) {
      fail(err)
    } finally {
      setBusy('')
    }
  }

  function editDev(d: WarDevelopment) {
    setDev({
      id: d.id,
      when: toInput(new Date(d.happened_at)),
      headline: d.headline,
      headlineAr: d.headline_ar ?? '',
      details: d.details ?? '',
      detailsAr: d.details_ar ?? '',
      major: d.major,
      popupMinutes: d.major ? d.popup_minutes : 120,
      eventId: d.event_id ? String(d.event_id) : '',
    })
    setShowArabic(Boolean(d.headline_ar || d.details_ar))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function removeDev(d: WarDevelopment) {
    if (!war || !window.confirm(`Delete this development?\n\n"${d.headline}"`)) return
    try {
      await deleteDevelopment(d.id)
      setDevs((list) => list.filter((x) => x.id !== d.id))
      if (dev.id === d.id) setDev(blankDev())
      say('Deleted.')
    } catch (err) {
      fail(err)
    }
  }

  // ---------- Situation ----------

  async function saveSituationNow() {
    if (!war || busy) return
    setBusy('situation')
    try {
      const saved = await saveSituation(war.id, situation, situationAr)
      setWars((list) => list?.map((w) => (w.id === saved.id ? saved : w)) ?? null)
      say('Summary updated.')
    } catch (err) {
      fail(err)
    } finally {
      setBusy('')
    }
  }

  // ---------- The war itself (admins) ----------

  function warInput(): WarInput {
    const num = (v: string) => (v.trim() === '' ? null : Number(v))
    return {
      slug: warForm.slug,
      title: warForm.title,
      title_ar: warForm.titleAr,
      started_on: warForm.startedOn,
      ended_on: warForm.endedOn || null,
      country_codes: warForm.countries
        .split(/[\s,]+/)
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean),
      center_lng: num(warForm.lng),
      center_lat: num(warForm.lat),
      zoom: num(warForm.zoom),
    }
  }

  async function saveWar(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy('war')
    setError('')
    try {
      const saved = creating ? await createWar(warInput()) : await updateWar(war!.id, warInput())
      await loadWars(saved.id)
      setCreating(false)
      setTab('devs')
      say(creating ? 'War Room created.' : 'Saved.')
    } catch (err) {
      fail(err)
    } finally {
      setBusy('')
    }
  }

  async function toggleEnded() {
    if (!war) return
    const ending = !war.ended_on
    if (ending && !window.confirm(`End "${war.title}" today?\n\nThe War Room button and the popups stop. The page stays online as an archive.`)) return
    try {
      const saved = await setWarEnded(war.id, ending)
      await loadWars(saved.id)
      say(ending ? 'The war is marked as ended.' : 'The war is going on again.')
    } catch (err) {
      fail(err)
    }
  }

  async function removeWar() {
    if (!war) return
    const typed = window.prompt(`Delete "${war.title}" and all its developments? Its events stay on the main map.\n\nType the address (${war.slug}) to confirm:`)
    if (typed !== war.slug) return
    try {
      await deleteWar(war.id)
      localStorage.removeItem(CHOSEN_KEY)
      setWarId(null)
      await loadWars()
      say('Deleted.')
    } catch (err) {
      fail(err)
    }
  }

  function startNew() {
    setCreating(true)
    setWarForm(blankWar())
    setTab('settings')
    setError('')
  }

  // ---------- Screens ----------

  if (wars === null) return <div className="card narrow">{error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>}</div>

  const notes = (
    <>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="success" role="status">
          {message}
        </p>
      )}
    </>
  )

  const settingsForm = (
    <form className="card war-adm-settings" onSubmit={saveWar}>
      <h2>{creating ? 'New War Room' : 'War settings'}</h2>
      {!isAdmin && <p className="hint">Only admins can change these.</p>}
      <fieldset disabled={!isAdmin} className="war-adm-fields">
        <div className="row war-adm-row">
          <label className="war-adm-grow">
            Title
            <input value={warForm.title} onChange={(e) => setWarForm({ ...warForm, title: e.target.value })} placeholder="Israel & USA vs Iran" maxLength={150} required />
          </label>
          <label className="war-adm-grow">
            Arabic title <span className="muted">(optional)</span>
            <input value={warForm.titleAr} onChange={(e) => setWarForm({ ...warForm, titleAr: e.target.value })} dir="rtl" maxLength={150} />
          </label>
        </div>
        <label>
          Address
          <span className="war-adm-slug">
            <span className="muted">w3map.net/war/</span>
            <input
              value={warForm.slug}
              onChange={(e) => setWarForm({ ...warForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
              placeholder="iran"
              maxLength={60}
              required
              spellCheck={false}
            />
          </span>
        </label>
        <div className="row war-adm-row">
          <label>
            Started on (day 1)
            <input type="date" value={warForm.startedOn} onChange={(e) => setWarForm({ ...warForm, startedOn: e.target.value })} required />
          </label>
          <label>
            Ended on <span className="muted">(empty = going on)</span>
            <input type="date" value={warForm.endedOn} onChange={(e) => setWarForm({ ...warForm, endedOn: e.target.value })} />
          </label>
        </div>
        <label>
          Countries <span className="muted">(2-letter codes: their bases show on the map)</span>
          <input value={warForm.countries} onChange={(e) => setWarForm({ ...warForm, countries: e.target.value })} placeholder="IR, IL, QA, AE, BH, KW, IQ, JO" spellCheck={false} />
        </label>
        <div className="row war-adm-row">
          <label>
            Map longitude
            <input value={warForm.lng} onChange={(e) => setWarForm({ ...warForm, lng: e.target.value })} placeholder="48" inputMode="decimal" />
          </label>
          <label>
            Map latitude
            <input value={warForm.lat} onChange={(e) => setWarForm({ ...warForm, lat: e.target.value })} placeholder="30" inputMode="decimal" />
          </label>
          <label>
            Zoom
            <input value={warForm.zoom} onChange={(e) => setWarForm({ ...warForm, zoom: e.target.value })} placeholder="4.5" inputMode="decimal" />
          </label>
        </div>
        <p className="hint">Where the War Room map opens. Empty = the main map's start view.</p>
      </fieldset>
      {notes}
      {isAdmin && (
        <div className="row">
          <button className="btn" type="submit" disabled={busy !== ''}>
            {busy === 'war' ? 'Saving…' : creating ? 'Create War Room' : 'Save'}
          </button>
          {creating && wars.length > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => (setCreating(false), setTab('devs'), war && setWarForm(warDraftOf(war)))}>
              Cancel
            </button>
          )}
          {!creating && war && (
            <>
              <button type="button" className="btn btn-ghost" onClick={toggleEnded}>
                {war.ended_on ? 'It is going on again' : 'End this war'}
              </button>
              <button type="button" className="btn btn-ghost btn-danger" onClick={removeWar}>
                Delete
              </button>
            </>
          )}
        </div>
      )}
    </form>
  )

  // No war yet
  if (wars.length === 0 && !creating) {
    return (
      <div className="card narrow">
        <h2>War Room</h2>
        <p className="muted">A special page for one war: a day counter, a situation summary, the key developments your team writes, and the war's events on a map.</p>
        {isAdmin ? (
          <div className="row">
            <button type="button" className="btn" onClick={startNew}>
              Start a War Room
            </button>
          </div>
        ) : (
          <p className="hint">Ask an admin to start one.</p>
        )}
        {notes}
      </div>
    )
  }
  if (creating) return <div className="stack">{settingsForm}</div>
  if (!war) return null

  const counted = dev.headline.trim().length

  return (
    <div className="stack war-adm">
      <div className="card">
        <div className="list-header war-adm-head">
          <div className="war-adm-title">
            <h2>War Room</h2>
            <p className="muted">
              {war.title}, {war.ended_on ? `ended after ${dayOf(war)} days` : `day ${dayOf(war)}`}
            </p>
          </div>
          <label className="war-adm-pick">
            War
            <select value={war.id} onChange={(e) => setWarId(Number(e.target.value))}>
              {wars.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title}
                  {w.ended_on ? ' (ended)' : ''}
                </option>
              ))}
            </select>
          </label>
          <a className="btn btn-small btn-ghost" href={`/war/${war.slug}`} target="_blank" rel="noreferrer">
            Open the page ↗
          </a>
          {isAdmin && (
            <button type="button" className="btn btn-small btn-ghost" onClick={startNew}>
              New war
            </button>
          )}
        </div>
        <div className="status-tabs" role="tablist" aria-label="War Room">
          <button type="button" role="tab" aria-selected={tab === 'devs'} className={tab === 'devs' ? 'status-tab active' : 'status-tab'} onClick={() => setTab('devs')}>
            Developments
          </button>
          <button type="button" role="tab" aria-selected={tab === 'settings'} className={tab === 'settings' ? 'status-tab active' : 'status-tab'} onClick={() => setTab('settings')}>
            War settings
          </button>
        </div>
      </div>

      {tab === 'settings' ? (
        settingsForm
      ) : (
        <div className="war-adm-grid">
          <form className="card war-adm-form" onSubmit={saveDev}>
            <h2>{dev.id === null ? 'Add a development' : 'Edit the development'}</h2>
            <div className="row war-adm-row">
              <label className="war-adm-grow">
                When
                <span className="war-adm-inline">
                  <input type="datetime-local" value={dev.when} onChange={(e) => setDev({ ...dev, when: e.target.value })} required />
                  <button type="button" className="btn btn-small btn-ghost" onClick={() => setDev({ ...dev, when: toInput(new Date()) })}>
                    Now
                  </button>
                </span>
              </label>
              <fieldset className="war-adm-importance">
                <legend>Importance</legend>
                <div className="war-adm-seg">
                  <label className={dev.major ? 'on major' : ''}>
                    <input type="radio" name="importance" checked={dev.major} onChange={() => setDev({ ...dev, major: true })} />
                    Major
                  </label>
                  <label className={!dev.major ? 'on' : ''}>
                    <input type="radio" name="importance" checked={!dev.major} onChange={() => setDev({ ...dev, major: false })} />
                    Normal
                  </label>
                </div>
              </fieldset>
            </div>
            {dev.major && (
              <label className="war-adm-popup">
                <span>
                  Pop up on the maps for <span className="muted">Counted from "When". Visitors who close it don't see it again.</span>
                </span>
                <select value={dev.popupMinutes} onChange={(e) => setDev({ ...dev, popupMinutes: Number(e.target.value) })}>
                  {POPUP_OPTIONS.map((o) => (
                    <option key={o.minutes} value={o.minutes}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              <span>
                What happened <span className="muted">One line. This is what visitors read first.</span>
              </span>
              <input value={dev.headline} onChange={(e) => setDev({ ...dev, headline: e.target.value })} maxLength={160} required dir="auto" />
              <span className={counted > 140 ? 'hint war-adm-count long' : 'hint war-adm-count'}>{counted}/160</span>
            </label>
            <label>
              <span>
                Details <span className="muted">Optional. Shown when a visitor opens the development.</span>
              </span>
              <textarea rows={3} value={dev.details} onChange={(e) => setDev({ ...dev, details: e.target.value })} maxLength={4000} dir="auto" />
            </label>
            {showArabic ? (
              <>
                <label>
                  Arabic: what happened <span className="muted">(optional, shown on the Arabic page)</span>
                  <input value={dev.headlineAr} onChange={(e) => setDev({ ...dev, headlineAr: e.target.value })} maxLength={160} dir="rtl" />
                </label>
                <label>
                  Arabic: details
                  <textarea rows={2} value={dev.detailsAr} onChange={(e) => setDev({ ...dev, detailsAr: e.target.value })} maxLength={4000} dir="rtl" />
                </label>
              </>
            ) : (
              <button type="button" className="btn btn-small btn-ghost war-adm-arabic" onClick={() => setShowArabic(true)}>
                + Add Arabic
              </button>
            )}
            <label>
              <span>
                Show on the map <span className="muted">Optional. An event of this war that "Show on map" flies to.</span>
              </span>
              <select value={dev.eventId} onChange={(e) => setDev({ ...dev, eventId: e.target.value })}>
                <option value="">No map event</option>
                {warEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}, {new Date(ev.occurred_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    {ev.status !== 'confirmed' ? ` (${ev.status === 'unverified' ? 'to review' : ev.status})` : ''}
                  </option>
                ))}
              </select>
              {warEvents.length === 0 && <span className="hint">No events in this war yet. In Events, open an event and choose this war under "War Room".</span>}
            </label>
            {notes}
            <div className="row">
              <button className="btn" type="submit" disabled={busy !== ''}>
                {busy === 'dev' ? 'Saving…' : dev.id === null ? 'Add development' : 'Save changes'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => (setDev(blankDev()), setShowArabic(false))}>
                {dev.id === null ? 'Clear' : 'Cancel'}
              </button>
            </div>
          </form>

          <div className="war-adm-side">
            <section className="card">
              <h3>Situation summary</h3>
              <p className="hint">
                Shown at the top of the page.
                {war.situation_updated_at &&
                  ` Last changed ${new Date(war.situation_updated_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`}
              </p>
              <textarea rows={4} aria-label="Situation summary" value={situation} onChange={(e) => setSituation(e.target.value)} maxLength={1500} dir="auto" />
              <textarea rows={3} aria-label="Situation summary in Arabic" placeholder="بالعربية (اختياري)" value={situationAr} onChange={(e) => setSituationAr(e.target.value)} maxLength={1500} dir="rtl" />
              <div className="row">
                <button type="button" className="btn btn-small" onClick={saveSituationNow} disabled={busy !== ''}>
                  {busy === 'situation' ? 'Saving…' : 'Update summary'}
                </button>
              </div>
            </section>

            <section className="card">
              <h3>Recent developments</h3>
              {devs.length === 0 && <p className="muted">None yet.</p>}
              <ul className="war-adm-list">
                {devs.map((d) => (
                  <li key={d.id} className={dev.id === d.id ? 'editing' : ''}>
                    <span className="war-adm-time">
                      {new Date(d.happened_at).toLocaleString('en-GB', {
                        ...(toInput(new Date(d.happened_at)).slice(0, 10) === todayText() ? {} : { day: 'numeric', month: 'short' }),
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="war-adm-text" dir="auto">
                      {d.major && <span className="war-tag">Major</span>} {d.headline}
                      {d.major && <span className="hint war-adm-popup-note">{d.popup_minutes > 0 ? `Pops up for ${popupLabel(d.popup_minutes)}` : 'No popup'}</span>}
                    </span>
                    <span className="war-adm-actions">
                      <button type="button" className="btn btn-small btn-ghost" onClick={() => editDev(d)}>
                        Edit
                      </button>
                      <button type="button" className="btn btn-small btn-ghost btn-danger" onClick={() => removeDev(d)} aria-label={`Delete: ${d.headline}`}>
                        Delete
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <p className="war-adm-note">
              <strong>Events come from the Events tab.</strong> Open an event and choose this war under "War Room". It still shows on the main map too.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}