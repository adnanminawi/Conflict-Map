import { useEffect, useState } from 'react'
import { dismissPopup, isPopupDismissed } from '../api/wars'
import type { ActiveWar } from '../types/wars'

interface Props {
  wars: ActiveWar[] // the wars going on: the newest Major development of the last hours pops up
  ar?: boolean
  onShow?: (lng: number, lat: number) => void // "Show on map": fly there (no onShow = the button opens the War Room)
  showWarLink?: boolean // the main map: also a link to the War Room
}

// "Major event" card over the map. It never blocks the page (no dark overlay, no sound),
// and each one shows once per visitor: closing it is remembered in the browser.
export default function WarPopup({ wars, ar = false, onShow, showWarLink = false }: Props) {
  const [closed, setClosed] = useState<number[]>([])
  const [, tick] = useState(0) // "5 minutes ago" moves on by itself
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(id)
  }, [])

  const war = wars.find((w) => w.popup && !closed.includes(w.popup.id) && !isPopupDismissed(w.popup.id))
  if (!war || !war.popup) return null
  const p = war.popup

  // Opening the War Room counts as seen: the popup does not come back there (or anywhere)
  function close() {
    dismissPopup(p.id)
    setClosed((list) => [...list, p.id])
  }

  const minutes = Math.max(0, Math.round((Date.now() - new Date(p.happened_at).getTime()) / 60_000))
  const ago = ar
    ? minutes < 1
      ? 'الآن'
      : minutes < 60
        ? `منذ ${minutes} دقيقة`
        : `منذ ${Math.round(minutes / 60)} ساعة`
    : minutes < 1
      ? 'just now'
      : minutes < 60
        ? `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`
        : `${Math.round(minutes / 60)} h ago`
  const headline = (ar && p.headline_ar) || p.headline
  const warHref = `/war/${war.slug}${ar ? '?lang=ar' : ''}`
  const canShow = onShow && p.lng !== null && p.lat !== null

  return (
    <aside className="war-popup" role="status" aria-live="polite" aria-label={ar ? 'حدث كبير' : 'Major event'} dir={ar ? 'rtl' : 'ltr'}>
      <div className="war-popup-strip">
        <span className="war-popup-dot" aria-hidden="true" />
        <span className="war-popup-when">
          {ar ? 'حدث كبير' : 'Major event'}{ar ? '، ' : ', '}{ago}
        </span>
        <button type="button" className="war-popup-x" aria-label={ar ? 'إغلاق' : 'Close'} onClick={close}>
          ×
        </button>
      </div>
      <div className="war-popup-body">
        <p className="war-popup-title" dir="auto">
          {headline}
        </p>
        {showWarLink && <p className="war-popup-war">{ar ? war.title_ar ?? war.title : war.title}</p>}
        <div className="war-popup-actions">
          {canShow ? (
            <button
              type="button"
              className="war-popup-main"
              onClick={() => {
                onShow!(p.lng!, p.lat!)
                close()
              }}
            >
              {ar ? 'عرض على الخريطة' : 'Show on map'}
            </button>
          ) : (
            <a className="war-popup-main" href={warHref} onClick={() => dismissPopup(p.id)}>
              {ar ? 'افتح غرفة الحرب' : 'Open the War Room'}
            </a>
          )}
          {canShow && showWarLink ? (
            <a className="war-popup-second" href={warHref} onClick={() => dismissPopup(p.id)}>
              {ar ? 'غرفة الحرب' : 'War Room'}
            </a>
          ) : (
            <button type="button" className="war-popup-second" onClick={close}>
              {ar ? 'تجاهل' : 'Dismiss'}
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}