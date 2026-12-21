import { useEffect, useRef, type ReactNode } from 'react'
import { ALL, countryName } from '../map/filters'
import { AdBox } from './Ads'

export type View = 'map' | 'events' | 'news' | 'reach' | 'articles' | 'history'

interface Props {
  view: View
  onView: (view: View) => void
  newCount: number // news that arrived since the visitor last opened News
  countries: string[] // e.g. ['IR', 'IL', 'YE']
  country: string // 'ALL' or a country code
  onSelectCountry: (code: string) => void
  children: ReactNode // what the chosen page shows under the country picker
}

// The icons of the menu: simple line drawings, colored by the text color (currentColor)
const ICONS: Record<View, ReactNode> = {
  map: (
    <>
      <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  events: (
    <>
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  news: (
    <>
      <path d="M5 4h11v16H7a2 2 0 0 1-2-2z" />
      <path d="M16 9h3v9a2 2 0 0 1-2 2h-1" />
      <path d="M8 8h5M8 12h5M8 16h3" />
    </>
  ),
  reach: (
    <>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </>
  ),
  articles: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4" />
      <path d="M9 11h7M9 15h7M9 19h4" />
    </>
  ),
  history: (
    <>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" />
      <path d="M3 4v4h4" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
}

const LABELS: Record<View, string> = { map: 'Map', events: 'Events', news: 'News', reach: 'Weapon reach', articles: 'Articles', history: 'History' }
// Tabs switched off for now. To show one again, remove it from this list.
// Weapon reach: back about a week after the site is published.
const HIDDEN_VIEWS: View[] = ['reach']
const VIEWS = (Object.keys(LABELS) as View[]).filter((v) => !HIDDEN_VIEWS.includes(v))


// The white panel on the left: the menu, the country, then the chosen page (news, events, weapons…)
export default function Sidebar({ view, onView, newCount, countries, country, onSelectCountry, children }: Props) {
  // On phones the menu is one row that scrolls sideways: keep the open page's button in sight
  // (a link like /?tab=articles opens the last one, which is off screen)
  const activeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [view])

  return (
    <aside className={`sidebar view-${view}`}>
      <nav className="side-nav" aria-label="Sections">
         {VIEWS.map((v) => (
          <button
            key={v}
            ref={v === view ? activeRef : undefined}
            type="button"
            className={v === view ? 'side-nav-item active' : 'side-nav-item'}
            aria-current={v === view ? 'page' : undefined}
            onClick={() => onView(v)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {ICONS[v]}
            </svg>
            {LABELS[v]}
            {v === 'news' && newCount > 0 && <span className="side-badge">{newCount} new</span>}
          </button>
        ))}
      </nav>

      <label className="side-country">
        <span className="side-country-label">Country</span>
        <select value={country} onChange={(e) => onSelectCountry(e.target.value)}>
          <option value={ALL}>All countries</option>
          {countries.map((code) => (
            <option key={code} value={code}>
              {countryName(code)}
            </option>
          ))}
        </select>
      </label>

      <div className="side-body">{children}</div>

      {/* The "Side panel" ads (Ads tab of the admin). Nothing when there are none. */}
      <AdBox zone="sidebar" className="side-ad" />

      {/* Links to the About, Contact and Privacy pages, at the bottom of the panel */}
      <footer className="side-foot">
        <a href="/about">About</a>
        <a href="/contact">Contact</a>
        <a href="/privacy">Privacy</a>
        <a href="/about?lang=ar" lang="ar">
          عربي
        </a>
      </footer>
    </aside>
  )
}