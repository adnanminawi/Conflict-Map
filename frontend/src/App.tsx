import MapPage from './pages/MapPage'
import AdminPage from './pages/AdminPage'
import InfoPage, { type InfoPageName } from './pages/InfoPage'

// The simple pages for visitors: About, Contact, Privacy
const INFO_PAGES: string[] = ['/about', '/contact', '/privacy']

export default function App() {
  const path = window.location.pathname
  if (path === '/admin') return <AdminPage />
  if (INFO_PAGES.includes(path)) return <InfoPage page={path.slice(1) as InfoPageName} />
  return <MapPage />
}