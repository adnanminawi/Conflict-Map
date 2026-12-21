import { useEffect, useState } from 'react'
import { createAd, deleteAd, fetchAdminAds, setAdEnabled, updateAd } from '../api/ads'
import { getErrorMessage, isUnauthorized } from '../api/client'
import { AdFrame } from './Ads'
import type { AdDevice, AdFormat, AdUnit, AdZone } from '../types'

interface Props {
  onLoggedOut: () => void
}

// The places on the site where ads can go, in the order of the list
const ZONES: { value: AdZone; label: string; hint: string }[] = [
  { value: 'site_global', label: 'Whole site', hint: 'Loaded once on every page. For pop-unders, social bars and scripts that place themselves.' },
  { value: 'sidebar', label: 'Side panel', hint: 'At the bottom of the white panel on the left of the map (320 px wide: 300x250 or a native banner).' },
  { value: 'map_bottom', label: 'Bottom of the map', hint: 'Floats at the bottom of the map; visitors can close it. 728x90 or 468x60 on computers, 320x50 on phones.' },
  { value: 'article_top', label: 'Article: under the title', hint: 'Between the title and the text of every article.' },
  { value: 'article_bottom', label: 'Article: after the text', hint: 'After the text of every article, before "More articles".' },
]

const FORMATS: { value: AdFormat; label: string }[] = [
  { value: 'banner', label: 'Banner' },
  { value: 'native', label: 'Native banner' },
  { value: 'social_bar', label: 'Social bar' },
  { value: 'popunder', label: 'Popunder' },
  { value: 'smartlink', label: 'Smartlink' },
  { value: 'custom', label: 'Other code' },
]

const DEVICES: { value: AdDevice; label: string }[] = [
  { value: 'all', label: 'All devices' },
  { value: 'desktop', label: 'Computers only' },
  { value: 'mobile', label: 'Phones only' },
]

// Quick start: the usual Adsterra units, with their size and a good zone
const PRESETS: { label: string; format: AdFormat; zone: AdZone; device: AdDevice; width?: number; height?: number }[] = [
  { label: 'Popunder', format: 'popunder', zone: 'site_global', device: 'all' },
  { label: 'Social Bar', format: 'social_bar', zone: 'site_global', device: 'all' },
  { label: 'Native Banner', format: 'native', zone: 'article_bottom', device: 'all' },
  { label: 'Smartlink', format: 'smartlink', zone: 'sidebar', device: 'all' },
  { label: 'Banner 728x90', format: 'banner', zone: 'map_bottom', device: 'desktop', width: 728, height: 90 },
  { label: 'Banner 468x60', format: 'banner', zone: 'article_top', device: 'desktop', width: 468, height: 60 },
  { label: 'Banner 320x50', format: 'banner', zone: 'map_bottom', device: 'mobile', width: 320, height: 50 },
  { label: 'Banner 300x250', format: 'banner', zone: 'sidebar', device: 'all', width: 300, height: 250 },
  { label: 'Banner 160x600', format: 'banner', zone: 'sidebar', device: 'desktop', width: 160, height: 600 },
  { label: 'Banner 160x300', format: 'banner', zone: 'sidebar', device: 'desktop', width: 160, height: 300 },
]

const GLOBAL_FORMATS: AdFormat[] = ['popunder', 'social_bar']
const BOX_FORMATS: AdFormat[] = ['banner', 'native', 'smartlink']

// The zones a format may use (the backend checks the same)
function zonesFor(format: AdFormat) {
  if (GLOBAL_FORMATS.includes(format)) return ZONES.filter((z) => z.value === 'site_global')
  if (BOX_FORMATS.includes(format)) return ZONES.filter((z) => z.value !== 'site_global')
  return ZONES
}

const formatLabel = (f: AdFormat) => FORMATS.find((x) => x.value === f)?.label ?? f
const deviceLabel = (d: AdDevice) => DEVICES.find((x) => x.value === d)?.label ?? d

// The Ads tab: every ad unit, grouped by the zone it shows in.
// Paste the code from the ad network ("Get code"), choose where it goes, switch it on or off.
export default function AdsAdmin({ onLoggedOut }: Props) {
  const [units, setUnits] = useState<AdUnit[]>([])
  const [loaded, setLoaded] = useState(false)
  const [closed, setClosed] = useState<Set<AdZone>>(new Set()) // zones folded by the admin
  const [previewId, setPreviewId] = useState<number | null>(null)

  // The form. formOpen = false → the list. editingId = null → a new unit
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [name, setName] = useState('')
  const [format, setFormat] = useState<AdFormat>('banner')
  const [zone, setZone] = useState<AdZone>('sidebar')
  const [device, setDevice] = useState<AdDevice>('all')
  const [code, setCode] = useState('')
  const [linkText, setLinkText] = useState('')
  const [width, setWidth] = useState('')
  const [height, setHeight] = useState('')
  const [networkId, setNetworkId] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [sortOrder, setSortOrder] = useState('0')
  const [showPreview, setShowPreview] = useState(false)

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function handleError(err: unknown) {
    if (isUnauthorized(err)) onLoggedOut()
    else setError(getErrorMessage(err))
  }

  async function load() {
    try {
      setUnits(await fetchAdminAds())
    } catch (err) {
      handleError(err)
    } finally {
      setLoaded(true)
    }
  }

  useEffect(() => {
    fetchAdminAds()
      .then(setUnits)
      .catch((err) => (isUnauthorized(err) ? onLoggedOut() : setError(getErrorMessage(err))))
      .finally(() => setLoaded(true))
  }, [onLoggedOut])

  // ---------- The form ----------

  function fillForm(u: Partial<AdUnit> & { format: AdFormat; zone: AdZone }) {
    setName(u.name ?? '')
    setFormat(u.format)
    setZone(u.zone)
    setDevice(u.device ?? 'all')
    setCode(u.code ?? '')
    setLinkText(u.link_text ?? '')
    setWidth(u.width ? String(u.width) : '')
    setHeight(u.height ? String(u.height) : '')
    setNetworkId(u.network_id ?? '')
    setEnabled(u.enabled ?? true)
    setSortOrder(String(u.sort_order ?? 0))
    setShowPreview(false)
    setMessage('')
    setError('')
    setFormOpen(true)
    window.scrollTo({ top: 0 })
  }

  // Add: an empty unit, in the zone whose "+ Ad unit" was clicked
  function startAdd(inZone: AdZone = 'sidebar') {
    setEditingId(null)
    fillForm({ format: inZone === 'site_global' ? 'popunder' : 'banner', zone: inZone })
  }

  function startEdit(u: AdUnit) {
    setEditingId(u.id)
    fillForm(u)
  }

  // A preset fills the type, size and a good zone (the code is still pasted by the admin)
  function applyPreset(label: string) {
    const p = PRESETS.find((x) => x.label === label)
    if (!p) return
    if (name.trim() === '') setName(p.label)
    setFormat(p.format)
    setZone(p.zone)
    setDevice(p.device)
    setWidth(p.width ? String(p.width) : '')
    setHeight(p.height ? String(p.height) : '')
  }

  // A new format may not be allowed in the chosen zone: move to the first allowed one
  function changeFormat(f: AdFormat) {
    setFormat(f)
    const allowed = zonesFor(f)
    if (!allowed.some((z) => z.value === zone)) setZone(allowed[0].value)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setMessage('')
    setError('')
    setBusy(true)
    const input = {
      name: name.trim(),
      format,
      zone,
      device,
      code: code.trim(),
      link_text: linkText.trim(),
      width: width ? Number(width) : null,
      height: height ? Number(height) : null,
      network_id: networkId.trim(),
      enabled,
      sort_order: Number(sortOrder) || 0,
    }
    try {
      const saved = editingId === null ? await createAd(input) : await updateAd(editingId, input)
      setMessage(`${editingId === null ? 'Added' : 'Saved'} "${saved.name}". Visitors see the change within a minute.`)
      await load()
      setFormOpen(false)
    } catch (err) {
      handleError(err)
    } finally {
      setBusy(false)
    }
  }

  async function toggle(u: AdUnit) {
    setMessage('')
    setError('')
    try {
      const saved = await setAdEnabled(u.id, !u.enabled)
      setUnits((list) => list.map((x) => (x.id === saved.id ? saved : x)))
    } catch (err) {
      handleError(err)
    }
  }

  async function remove(u: AdUnit) {
    if (!window.confirm(`Delete the ad unit "${u.name}"? Its code is lost (you can copy it again from the ad network).`)) return
    setMessage('')
    setError('')
    try {
      await deleteAd(u.id)
      setUnits((list) => list.filter((x) => x.id !== u.id))
    } catch (err) {
      handleError(err)
    }
  }

  const isGlobal = GLOBAL_FORMATS.includes(format) || zone === 'site_global'

  if (formOpen) {
    const zoneHint = ZONES.find((z) => z.value === zone)?.hint
    return (
      <div className="stack">
        <div className="card back-row">
          <button type="button" className="btn btn-small btn-ghost" onClick={() => setFormOpen(false)}>
            ← Back to ads
          </button>
        </div>

        <form className="card" onSubmit={handleSubmit}>
          <h2>{editingId === null ? 'Add an ad unit' : 'Edit ad unit'}</h2>
          <p className="muted">Copy the code from your ad network ("Get code" in Adsterra) and choose where it shows.</p>

          {editingId === null && (
            <label>
              Start from (optional)
              <select value="" onChange={(e) => applyPreset(e.target.value)}>
                <option value="">Choose a usual unit…</option>
                {PRESETS.map((p) => (
                  <option key={p.label} value={p.label}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="row">
            <label>
              Name
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="Banner 728x90" required />
            </label>
            <label>
              Id in the ad network (optional)
              <input value={networkId} onChange={(e) => setNetworkId(e.target.value)} maxLength={40} placeholder="32996893" />
            </label>
          </div>

          <div className="row">
            <label>
              Type
              <select value={format} onChange={(e) => changeFormat(e.target.value as AdFormat)}>
                {FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Where
              <select value={zone} onChange={(e) => setZone(e.target.value as AdZone)}>
                {zonesFor(format).map((z) => (
                  <option key={z.value} value={z.value}>
                    {z.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Devices
              <select value={device} onChange={(e) => setDevice(e.target.value as AdDevice)}>
                {DEVICES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {zoneHint && <p className="hint">{zoneHint}</p>}

          {format === 'smartlink' ? (
            <div className="row">
              <label>
                Link
                <input type="url" value={code} onChange={(e) => setCode(e.target.value)} maxLength={2000} placeholder="https://…" required />
              </label>
              <label>
                Text of the link
                <input value={linkText} onChange={(e) => setLinkText(e.target.value)} maxLength={100} placeholder="Sponsored link" />
              </label>
            </div>
          ) : (
            <label>
              Code
              <textarea
                className="code-input"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                rows={8}
                maxLength={20000}
                spellCheck={false}
                dir="ltr"
                placeholder={'<script type="text/javascript">…</script>'}
                required
              />
            </label>
          )}

          {!isGlobal && format !== 'smartlink' && (
            <>
              <div className="row">
                <label>
                  Width (px)
                  <input type="number" min={1} max={2000} value={width} onChange={(e) => setWidth(e.target.value)} placeholder="auto" />
                </label>
                <label>
                  Height (px)
                  <input type="number" min={1} max={2000} value={height} onChange={(e) => setHeight(e.target.value)} placeholder="auto" />
                </label>
                <label>
                  Order in the zone
                  <input type="number" min={-1000} max={1000} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
                </label>
              </div>
              <p className="hint">Banners: the size of the banner (728 × 90…). Native banners: leave empty, the box grows to fit.</p>
            </>
          )}

          <label className="bulk-check">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            Active (shown to visitors)
          </label>

          {/* Preview of what visitors will see. Not for pop-unders: it would open one here. */}
          {!isGlobal && code.trim() !== '' && (
            <div className="ad-preview">
              <button type="button" className="btn btn-small btn-ghost" onClick={() => setShowPreview((v) => !v)}>
                {showPreview ? 'Hide preview' : 'Preview'}
              </button>
              {showPreview && (
                <div className="ad-preview-box">
                  <AdFrame
                    key={code}
                    unit={{ format, code, link_text: linkText, width: width ? Number(width) : null, height: height ? Number(height) : null }}
                  />
                </div>
              )}
            </div>
          )}
          {isGlobal && <p className="hint">Whole-site codes are not shown to a logged-in admin. Log out (or use a private window) to see them on the site.</p>}

          {error && <p className="error">{error}</p>}

          <div className="row">
            <button className="btn" type="submit" disabled={busy}>
              {busy ? 'Saving…' : editingId === null ? 'Add ad unit' : 'Save changes'}
            </button>
            <button className="btn btn-ghost" type="button" onClick={() => setFormOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    )
  }

  // ---------- The list: one group per zone ----------

  function toggleZone(z: AdZone) {
    setClosed((old) => {
      const next = new Set(old)
      if (next.has(z)) next.delete(z)
      else next.add(z)
      return next
    })
  }

  const activeCount = units.filter((u) => u.enabled).length

  return (
    <div className="card wide">
      <div className="list-header">
        <h2>
          Ads ({activeCount} active of {units.length})
        </h2>
        <div className="list-controls">
          <button className="btn btn-small" onClick={() => startAdd()}>
            Add ad unit
          </button>
        </div>
      </div>

      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}
      {loaded && units.length === 0 && !error && <p className="muted-line">No ad units yet. Add the first one with the code from your ad network.</p>}

      <div className="base-groups">
        {ZONES.map((z) => {
          const list = units.filter((u) => u.zone === z.value)
          const isOpen = !closed.has(z.value)
          const active = list.filter((u) => u.enabled).length
          return (
            <div key={z.value}>
              <div className="base-group ad-zone-head">
                <button type="button" className="base-group-head" aria-expanded={isOpen} onClick={() => toggleZone(z.value)}>
                  <span className="base-group-arrow">{isOpen ? '▾' : '▸'}</span>
                  <span className="base-group-title">{z.label}</span>
                  <span className="muted">
                    {list.length === 0 ? 'empty' : `${active} active / ${list.length}`}
                  </span>
                </button>
                <button type="button" className="btn btn-small btn-ghost" onClick={() => startAdd(z.value)}>
                  + Ad unit
                </button>
              </div>
              {isOpen && (
                <>
                  <p className="hint ad-zone-hint">{z.hint}</p>
                  {list.length > 0 && (
                    <div className="base-table-wrap">
                      <table className="base-table ad-table">
                        <thead>
                          <tr>
                            <th>Ad unit</th>
                            <th>Type</th>
                            <th>Size</th>
                            <th>Devices</th>
                            <th>Network id</th>
                            <th>Status</th>
                            <th className="col-actions">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {list.map((u) => (
                            <AdRow
                              key={u.id}
                              unit={u}
                              previewOpen={previewId === u.id}
                              onPreview={() => setPreviewId((id) => (id === u.id ? null : u.id))}
                              onToggle={() => toggle(u)}
                              onEdit={() => startEdit(u)}
                              onDelete={() => remove(u)}
                            />
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

interface RowProps {
  unit: AdUnit
  previewOpen: boolean
  onPreview: () => void
  onToggle: () => void
  onEdit: () => void
  onDelete: () => void
}

function AdRow({ unit: u, previewOpen, onPreview, onToggle, onEdit, onDelete }: RowProps) {
  const canPreview = u.zone !== 'site_global'
  return (
    <>
      <tr className={u.enabled ? undefined : 'row-off'}>
        <td>{u.name}</td>
        <td className="muted">{formatLabel(u.format)}</td>
        <td className="muted nowrap">{u.width && u.height ? `${u.width}×${u.height}` : u.format === 'smartlink' ? 'link' : 'auto'}</td>
        <td className="muted nowrap">{deviceLabel(u.device)}</td>
        <td className="muted">{u.network_id || '—'}</td>
        <td>
          <button
            type="button"
            className={u.enabled ? 'ad-status on' : 'ad-status'}
            title={u.enabled ? 'Shown to visitors. Click to switch off.' : 'Not shown. Click to switch on.'}
            onClick={onToggle}
          >
            {u.enabled ? 'Active' : 'Off'}
          </button>
        </td>
        <td className="col-actions nowrap">
          {canPreview && (
            <button className="btn btn-small btn-ghost" onClick={onPreview}>
              {previewOpen ? 'Hide' : 'Preview'}
            </button>
          )}
          <button className="btn btn-small btn-ghost" onClick={onEdit}>
            Edit
          </button>
          <button className="btn btn-small btn-danger" onClick={onDelete}>
            Delete
          </button>
        </td>
      </tr>
      {previewOpen && (
        <tr className="ad-preview-row">
          <td colSpan={7}>
            <div className="ad-preview-box">
              <AdFrame unit={u} />
            </div>
          </td>
        </tr>
      )}
    </>
  )
}
