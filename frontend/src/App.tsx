import MapPage from './pages/MapPage'
import AdminPage from './pages/AdminPage'
import InfoPage, { type InfoPageName } from './pages/InfoPage'
import ArticlePage from './pages/ArticlePage'

// The simple pages for visitors: About, Contact, Privacy
const INFO_PAGES: string[] = ['/about', '/contact', '/privacy']

export default function App() {
  const path = window.location.pathname
  if (path === '/admin') return <AdminPage />
  if (INFO_PAGES.includes(path)) return <InfoPage page={path.slice(1) as InfoPageName} />
  // One article: /articles/12-how-the-frontlines-moved → the number 12 finds it
  const article = path.match(/^\/articles\/(\d+)/)
  if (article) return <ArticlePage id={Number(article[1])} />
  return <MapPage />
}