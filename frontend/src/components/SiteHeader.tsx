import { useEffect, useRef, useState, type ReactNode } from 'react'
import WarRoomLink from './WarRoomLink'

interface Props {
  ar?: boolean // the page is in Arabic: the links are too
  langLink?: { href: string; label: string; lang: string } // the same page in the other language
  section?: { label: string; href: string; onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void } // e.g. "Map makers" on the community pages
  children?: ReactNode // the page's own buttons on the right (community: My maps, Log in…)
  menu?: ReactNode // more links for the phone menu, where the page's own buttons do not all fit
  warCurrent?: string // on a War Room page: its slug, so its button shows as the current page
}

const TEXT = {
  en: { map: 'Live map', articles: 'Articles', history: 'History', community: 'Community maps', menu: 'Menu', tagline: 'Live conflict map' },
  ar: { map: 'الخريطة', articles: 'مقالات', history: 'التاريخ', community: 'خرائط المجتمع', menu: 'القائمة', tagline: 'خريطة النزاعات المباشرة' },
}

// The bar at the top of the site's other pages (About, an article, the community), like the map page's:
// the name, the main pages, the language, and the page's own buttons. Phones: the pages are in a menu.
export default function SiteHeader({ ar = false, langLink, section, children, menu, warCurrent }: Props) {
  const t = ar ? TEXT.ar : TEXT.en
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const lang = ar ? '?lang=ar' : ''
  const links = (
    <>
      <a className="sh-link" href="/">
        {t.map}
      </a>
      <a className="sh-link" href={`/?tab=articles${ar ? '&lang=ar' : ''}`}>
        {t.articles}
      </a>
      <a className="sh-link" href="/?tab=history">
        {t.history}
      </a>
      <a className="sh-link" href="/community">
        {t.community}
      </a>
    </>
  )

  return (
    <header className="site-head" ref={ref}>
      <a className="sh-brand" href={`/${lang}`} dir="ltr">
        <span className="top-logo" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
            <circle cx="12" cy="9.5" r="2.5" />
          </svg>
        </span>
        <span className="top-name">
          <strong>W3Map</strong>
          <span>{t.tagline}</span>
        </span>
      </a>
      {section && (
        <a className="sh-section" href={section.href} onClick={section.onClick}>
          {section.label}
        </a>
      )}

      <nav className="sh-links" aria-label={ar ? 'الصفحات' : 'Pages'}>
        {links}
      </nav>
      <span className="sh-gap" />
      <span className="sh-war">
        <WarRoomLink ar={ar} current={warCurrent} />
      </span>
      {children && <div className="sh-own">{children}</div>}
      {langLink && (
        <a className="top-lang sh-lang" href={langLink.href} lang={langLink.lang}>
          {langLink.label}
        </a>
      )}
      <button type="button" className="sh-menu-btn" aria-label={t.menu} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      {open && (
        <nav className="sh-menu" aria-label={ar ? 'الصفحات' : 'Pages'} onClick={() => setOpen(false)}>
          {menu && <div className="sh-menu-own">{menu}</div>}
          <WarRoomLink ar={ar} current={warCurrent} className="war-link-menu" />
          {links}
          {langLink && (
            <a className="sh-link" href={langLink.href} lang={langLink.lang}>
              {langLink.label}
            </a>
          )}
        </nav>
      )}
    </header>
  )
}