import { useEffect, useRef, useState, type ReactNode } from 'react'
import LoginForm from '../components/LoginForm'
import EventList from '../components/EventList'
import { currentRole, hasRole, isUnauthorized, ROLE_KEY, TOKEN_KEY, type Role } from '../api/client'
import { fetchAdminEvents } from '../api/admin'
import { fetchMe, type Me } from '../api/users'
import UsersAdmin from '../components/UsersAdmin'
import AccountPanel from '../components/AccountPanel'
import LocationsAdmin from '../components/Locationsadmin'
import LayerImport from '../components/LayerImport'
import WeaponsAdmin from '../components/WeaponsAdmin'
import NewsAdmin from '../components/Newsadmin'
import MapImport from '../components/MapImport'
import ArticlesAdmin from '../components/ArticlesAdmin'
import HistoryAdmin from '../components/HistoryAdmin'
import AdsAdmin from '../components/AdsAdmin'
import OrbatAdmin from '../components/OrbatAdmin'
import CommunityAdmin from '../components/CommunityAdmin'
import EmailSettingsPanel from '../components/EmailSettings'
import WarAdmin from '../components/WarAdmin'
import Dashboard from '../components/admin/Dashboard'
import ReviewQueue from '../components/admin/ReviewQueue'
import CommandPalette, { type Command } from '../components/admin/CommandPalette'
import '../styles/admin-shell.css'
import '../styles/admin-sections.css'

type Tab =
  | 'dashboard'
  | 'review'
  | 'list'
  | 'bases'
  | 'frontlines'
  | 'import'
  | 'weapons'
  | 'news'
  | 'war'
  | 'articles'
  | 'history'
  | 'orbat'
  | 'community'
  | 'ads'
  | 'users'
  | 'email'
  | 'account'

type Group = '' | 'Map' | 'Publish' | 'Site'

// The menu, in order, with its groups, and the smallest role that may open each item (the backend checks the same).
// `hash` is the address of the item (/admin#events), so a reload stays on it.
const TABS: { tab: Tab; label: string; min: Role; group: Group; hash: string; icon: ReactNode }[] = [
  { tab: 'dashboard', label: 'Dashboard', min: 'writer', group: '', hash: 'dashboard', icon: <path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" /> },
  { tab: 'list', label: 'Events', min: 'editor', group: 'Map', hash: 'events', icon: <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" /> },
  { tab: 'bases', label: 'Bases', min: 'editor', group: 'Map', hash: 'bases', icon: <path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5" /> },
  { tab: 'frontlines', label: 'Frontlines', min: 'editor', group: 'Map', hash: 'frontlines', icon: <path d="M3 17c3-6 6-1 9-6s5-4 9-7M3 21h18" /> },
  { tab: 'orbat', label: 'Forces', min: 'editor', group: 'Map', hash: 'forces', icon: <path d="M4 6h16v12H4zM4 6l16 12M20 6L4 18" /> },
  { tab: 'weapons', label: 'Weapons', min: 'editor', group: 'Map', hash: 'weapons', icon: <path d="M14 4l6 6-9 9H5v-6zM12 6l6 6" /> },
  { tab: 'history', label: 'History', min: 'editor', group: 'Map', hash: 'history', icon: <path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2" /> },
  { tab: 'import', label: 'Import map', min: 'editor', group: 'Map', hash: 'import', icon: <path d="M12 4v11M7 10l5 5 5-5M4 20h16" /> },
  { tab: 'war', label: 'War Room', min: 'editor', group: 'Publish', hash: 'war-room', icon: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2z" /> },
  { tab: 'news', label: 'News', min: 'writer', group: 'Publish', hash: 'news', icon: <path d="M5 4h11v16H6a1 1 0 0 1-1-1zM16 8h3v11a1 1 0 0 1-1 1h-2M8 8h5M8 12h5M8 16h3" /> },
  { tab: 'articles', label: 'Articles', min: 'writer', group: 'Publish', hash: 'articles', icon: <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5" /> },
  { tab: 'community', label: 'Community', min: 'editor', group: 'Publish', hash: 'community', icon: <path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7M22 21a7 7 0 0 0-4-6.3" /> },
  { tab: 'ads', label: 'Ads', min: 'admin', group: 'Site', hash: 'ads', icon: <path d="M3 6h18v12H3zM7 15l2-6 2 6M7.7 13h2.6M14 9v6h1.5a3 3 0 0 0 0-6z" /> },
  { tab: 'users', label: 'Users', min: 'admin', group: 'Site', hash: 'users', icon: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" /> },
  { tab: 'email', label: 'Email', min: 'admin', group: 'Site', hash: 'email', icon: <path d="M3 6h18v12H3zM3 7l9 6 9-6" /> },
]
// Screens that are not in the menu, and the roles that may open them
const EXTRA: { tab: Tab; min: Role; hash: string }[] = [
  { tab: 'review', min: 'editor', hash: 'review' },
  { tab: 'account', min: 'writer', hash: 'account' },
]
// These fill the width; the others keep their centred cards
const FULL: Tab[] = ['dashboard', 'list', 'review', 'frontlines']

function tabFromHash(): Tab | null {
  const h = window.location.hash.slice(1)
  return [...TABS, ...EXTRA].find((t) => t.hash === h)?.tab ?? null
}

// The admin page: shows the login form, or the tools the user's role allows once logged in.
export default function AdminPage() {
  // Keep the token after a page refresh
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY))
  const [role, setRole] = useState<Role | null>(() => currentRole())
  const [me, setMe] = useState<Me | null>(null)
  const [chosen, setChosen] = useState<Tab | null>(() => tabFromHash())
  const [unverified, setUnverified] = useState(0) // events waiting for review: shown on the Events item
  const [openEvent, setOpenEvent] = useState<{ id: number | 'new'; n: number } | null>(null) // an event to open in Events
  const [palette, setPalette] = useState(false)
  const mainRef = useRef<HTMLElement>(null)

  const allowed = (min: Role) => hasRole(role, min)
  const tabs = TABS.filter((t) => allowed(t.min))
  // The open tab: the one chosen if this role may see it, else the first one it may see
  const may = (t: Tab | null) => !!t && [...TABS, ...EXTRA].some((x) => x.tab === t && allowed(x.min))
  const tab: Tab = may(chosen) ? chosen! : (tabs[0]?.tab ?? 'account')

  function go(t: Tab) {
    setChosen(t)
    const hash = [...TABS, ...EXTRA].find((x) => x.tab === t)?.hash
    if (hash) window.history.replaceState(null, '', `#${hash}`)
    window.scrollTo(0, 0)
    // Keyboard focus moves into the new screen (not left on the menu), so its keys work at once
    requestAnimationFrame(() => mainRef.current?.focus({ preventScroll: true }))
  }

  // Open an event (or a new one) in the Events screen. n makes the same event open again after it was closed.
  function showEvent(id: number | 'new') {
    setOpenEvent((old) => ({ id, n: (old?.n ?? 0) + 1 }))
    go('list')
  }

  function handleLogin(newToken: string, newRole: Role) {
    localStorage.setItem(TOKEN_KEY, newToken)
    localStorage.setItem(ROLE_KEY, newRole)
    setToken(newToken)
    setRole(newRole)
    setChosen(tabFromHash())
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(ROLE_KEY)
    setToken(null)
    setRole(null)
    setMe(null)
    setPalette(false)
  }

  // Who is logged in: asked again on each visit, so a role changed by an admin shows at once
  useEffect(() => {
    if (!token) return
    fetchMe()
      .then((m) => {
        setMe(m)
        setRole(m.role)
        localStorage.setItem(ROLE_KEY, m.role)
      })
      .catch((err) => {
        if (isUnauthorized(err)) handleLogout()
      })
  }, [token])

  // The number on the Events item, before the Events screen is opened
  useEffect(() => {
    if (!token || !hasRole(role, 'editor')) return
    fetchAdminEvents('unverified')
      .then((list) => setUnverified(list.length))
      .catch(() => {})
  }, [token, role])

  // Ctrl K / ⌘ K opens the quick search; the browser's back/forward buttons follow the address
  useEffect(() => {
    if (!token) return
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
      }
    }
    function onHash() {
      const t = tabFromHash()
      if (t) setChosen(t)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('hashchange', onHash)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('hashchange', onHash)
    }
  }, [token])

  if (!token) {
    return (
      <div className="admin-page">
        <main className="admin-content">
          <LoginForm onLogin={handleLogin} />
        </main>
      </div>
    )
  }

  const commands: Command[] = [
    ...tabs.map((t) => ({ id: `go-${t.tab}`, label: t.label, group: 'Go to' as const, hint: t.group || undefined, run: () => go(t.tab) })),
    ...(allowed('editor')
      ? [
          { id: 'new-event', label: 'New event', group: 'Actions' as const, hint: 'N in Events', run: () => showEvent('new') },
          { id: 'review', label: `Review queue${unverified ? ` (${unverified} waiting)` : ''}`, group: 'Actions' as const, run: () => go('review') },
        ]
      : []),
    { id: 'account', label: 'My account and password', group: 'Actions', run: () => go('account') },
    { id: 'map', label: 'Open the public map', group: 'Actions', run: () => window.open('/', '_blank') },
    { id: 'logout', label: 'Log out', group: 'Actions', run: handleLogout },
  ]

  const name = me?.username ?? ''
  // A group heading goes before the first item of each group
  const headed = tabs.map((t, i) => ({ ...t, head: i === 0 || tabs[i - 1].group !== t.group ? t.group : '' }))

  return (
    <div className="admin-page">
      <div className="admin-shell">
        <aside className="admin-side" aria-label="Admin menu">
          <a className="admin-logo" href="#dashboard" onClick={(e) => (e.preventDefault(), go(tabs[0]?.tab ?? 'account'))}>
            <span className="admin-logo-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
                <circle cx="12" cy="9.5" r="2.5" />
              </svg>
            </span>
            <span>
              <strong>W3Map</strong>
              <small>Admin</small>
            </span>
          </a>

          <button type="button" className="admin-search-btn" onClick={() => setPalette(true)} aria-label="Quick search (Ctrl K)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <span>Search anything</span>
            <span className="kbd">Ctrl K</span>
          </button>

          <nav className="admin-nav">
            {headed.map((t) => {
              const head = t.head
              const current = tab === t.tab || (t.tab === 'list' && tab === 'review')
              return [
                head && (
                  <div key={`g-${head}`} className="admin-nav-group">
                    {head}
                  </div>
                ),
                <button key={t.tab} type="button" className="admin-nav-item" aria-current={current ? 'page' : undefined} onClick={() => go(t.tab)}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {t.icon}
                  </svg>
                  <span className="label">{t.label}</span>
                  {t.tab === 'list' && unverified > 0 && (
                    <span className="admin-nav-count" aria-label={`${unverified} to review`}>
                      {unverified}
                    </span>
                  )}
                </button>,
              ]
            })}
          </nav>

          <div className="admin-side-foot">
            <span className="admin-avatar" aria-hidden="true">
              {(name || '?').slice(0, 1)}
            </span>
            <button type="button" className="who" onClick={() => go('account')} title="My account">
              <strong>{me?.username ?? 'My account'}</strong>
              <small>{role}</small>
            </button>
            <span className="links">
              <a href="/">View map</a>
              <button type="button" onClick={handleLogout}>
                Log out
              </button>
            </span>
          </div>
        </aside>

        <main ref={mainRef} tabIndex={-1} className={FULL.includes(tab) ? 'admin-content full' : 'admin-content sec'} style={{ outline: 'none' }}>
          {tab === 'dashboard' && <Dashboard name={name} role={role} onLoggedOut={handleLogout} onOpenEvent={showEvent} onGo={(t) => go(t)} />}
          {tab === 'review' && <ReviewQueue onLoggedOut={handleLogout} onEdit={(id) => showEvent(id)} onBack={() => go('list')} onUnverifiedCount={setUnverified} />}
          {tab === 'list' && (
            <EventList key={openEvent?.n ?? 0} open={openEvent?.id ?? null} onLoggedOut={handleLogout} onUnverifiedCount={setUnverified} onReview={() => go('review')} />
          )}
          {tab === 'bases' && <LocationsAdmin onLoggedOut={handleLogout} />}
          {tab === 'frontlines' && <LayerImport onLoggedOut={handleLogout} />}
          {tab === 'import' && <MapImport onLoggedOut={handleLogout} />}
          {tab === 'weapons' && <WeaponsAdmin onLoggedOut={handleLogout} />}
          {tab === 'war' && <WarAdmin role={role} onLoggedOut={handleLogout} />}
          {tab === 'news' && <NewsAdmin onLoggedOut={handleLogout} />}
          {tab === 'articles' && <ArticlesAdmin onLoggedOut={handleLogout} />}
          {tab === 'history' && <HistoryAdmin onLoggedOut={handleLogout} />}
          {tab === 'orbat' && <OrbatAdmin onLoggedOut={handleLogout} />}
          {tab === 'community' && <CommunityAdmin onLoggedOut={handleLogout} />}
          {tab === 'ads' && <AdsAdmin onLoggedOut={handleLogout} />}
          {tab === 'email' && <EmailSettingsPanel onLoggedOut={handleLogout} />}
          {tab === 'users' && <UsersAdmin meId={me?.id ?? null} onLoggedOut={handleLogout} />}
          {tab === 'account' && role && (
            <AccountPanel
              username={me?.username ?? ''}
              role={role}
              onNewToken={(t) => {
                localStorage.setItem(TOKEN_KEY, t)
                setToken(t)
              }}
              onLoggedOut={handleLogout}
            />
          )}
        </main>
      </div>

      {palette && <CommandPalette commands={commands} searchEvents={allowed('editor')} onOpenEvent={(id) => showEvent(id)} onClose={() => setPalette(false)} />}
    </div>
  )
}