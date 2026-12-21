import { useEffect, useRef, useState } from 'react'
import { fetchEnabledAds } from '../api/ads'
import { TOKEN_KEY } from '../api/client'
import type { AdZone, PublicAdUnit } from '../types'

// The ads of the site, managed in the admin's Ads tab.
//   <GlobalAds />          loads the "Whole site" units once (pop-unders, social bars): nothing to place
//   <AdBox zone="…" />     a box that shows the units of one zone
//   <AdFrame unit={…} />   one banner / native banner / custom code, in its own frame (also the admin preview)

// Phones get the "mobile" units, wider screens the "desktop" ones ("all" goes everywhere)
const PHONE = '(max-width: 768px)'
function fitsDevice(unit: PublicAdUnit): boolean {
  if (unit.device === 'all') return true
  const phone = window.matchMedia(PHONE).matches
  return unit.device === (phone ? 'mobile' : 'desktop')
}

// The enabled units of one zone that fit this screen ([] until loaded)
function useZoneAds(zone: AdZone): PublicAdUnit[] {
  const [units, setUnits] = useState<PublicAdUnit[]>([])
  useEffect(() => {
    let alive = true
    fetchEnabledAds().then((all) => {
      if (alive) setUnits(all.filter((u) => u.zone === zone && fitsDevice(u)))
    })
    return () => {
      alive = false
    }
  }, [zone])
  return units
}

// ---------- Whole site ----------

let globalLoaded = false

// Puts the "Whole site" codes at the end of <body>, once per page load.
// Not for a logged-in admin: pop-unders would open while they work on the map.
export function GlobalAds() {
  useEffect(() => {
    if (globalLoaded || localStorage.getItem(TOKEN_KEY)) return
    globalLoaded = true
    fetchEnabledAds().then((all) => {
      for (const unit of all) {
        if (unit.zone !== 'site_global' || !fitsDevice(unit)) continue
        try {
          // A fragment made this way keeps its <script> tags runnable (innerHTML would not run them)
          document.body.appendChild(document.createRange().createContextualFragment(unit.code))
        } catch (err) {
          console.error(`Ad unit ${unit.id} could not load`, err)
        }
      }
    })
  }, [])
  return null
}

// ---------- One zone ----------

interface BoxProps {
  zone: AdZone
  className?: string
  label?: string // the small word above the ad: "Advertisement" / "إعلان"
  closable?: boolean // a × that hides the box until the next page load
}

// Nothing at all (no empty space) when the zone has no unit for this screen
export function AdBox({ zone, className, label = 'Advertisement', closable = false }: BoxProps) {
  const units = useZoneAds(zone)
  const [closed, setClosed] = useState(false)
  if (units.length === 0 || closed) return null

  return (
    <div className={`ad-box ad-zone-${zone}${className ? ` ${className}` : ''}`}>
      <div className="ad-box-head">
        <span className="ad-box-label">{label}</span>
        {closable && (
          <button type="button" className="ad-box-close" aria-label="Close the ad" onClick={() => setClosed(true)}>
            ×
          </button>
        )}
      </div>
      {units.map((u) => (
        <AdFrame key={u.id} unit={u} />
      ))}
    </div>
  )
}

// ---------- One unit ----------

// A smartlink is a plain link. Everything else runs in its own frame, so the network's code
// (its global variables like atOptions, its document.write) can't touch the page or the other ads.
export function AdFrame({ unit }: { unit: Pick<PublicAdUnit, 'format' | 'code' | 'link_text' | 'width' | 'height'> }) {
  if (unit.format === 'smartlink') {
    return (
      <a className="ad-smartlink" href={unit.code} target="_blank" rel="noopener sponsored">
        {unit.link_text || 'Sponsored link'}
      </a>
    )
  }
  return <CodeFrame code={unit.code} width={unit.width} height={unit.height} />
}

// The frame is "sandboxed" WITHOUT allow-same-origin: the ad's code runs as a stranger to the site, so it can't
// read the page, its cookies or localStorage (where an admin's login token is kept), and it can't send the whole
// site to another address. It may open new tabs (allow-popups): that's what a click on an ad does.
const SANDBOX = 'allow-scripts allow-popups allow-popups-to-escape-sandbox'

// Without a fixed height (native banners), the frame tells the page how tall the ad is.
// The page can't look inside a sandboxed frame, so this small script inside it sends the height (postMessage).
const SEND_HEIGHT = `<script>(function(){function s(){parent.postMessage({adHeight:document.documentElement.scrollHeight},'*')}
window.addEventListener('load',s);new ResizeObserver(s).observe(document.body);s()})()</` + `script>`

function CodeFrame({ code, width, height }: { code: string; width: number | null; height: number | null }) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [autoHeight, setAutoHeight] = useState<number | null>(null)

  // Links in the ad open in a new tab, not inside the little frame
  const srcDoc = `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}</style></head><body>${code}${height ? '' : SEND_HEIGHT}</body></html>`

  useEffect(() => {
    if (height) return
    function onMessage(e: MessageEvent) {
      // Only this frame's own message, and only a number
      if (e.source !== frameRef.current?.contentWindow) return
      const h = e.data?.adHeight
      if (typeof h === 'number' && h > 0) setAutoHeight(Math.min(h, 2000))
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [code, height])

  return (
    <iframe
      ref={frameRef}
      className="ad-frame"
      title="Advertisement"
      srcDoc={srcDoc}
      sandbox={SANDBOX}
      scrolling="no"
      style={{
        width: width ? `${width}px` : '100%',
        height: `${height ?? autoHeight ?? 60}px`,
      }}
    />
  )
}
