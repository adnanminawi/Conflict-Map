import { lazy, Suspense } from 'react'
import MapPage from './pages/MapPage'
import InfoPage, { type InfoPageName } from './pages/InfoPage'
import ArticlePage from './pages/ArticlePage'
import { GlobalAds } from './components/Ads'

// The admin page is only downloaded when someone opens /admin: visitors never load its code
const AdminPage = lazy(() => import('./pages/AdminPage'))

// The simple pages for visitors: About, Contact, Privacy
const INFO_PAGES: string[] = ['/about', '/contact', '/privacy']

export default function App() {
  const path = window.location.pathname
  if (path === '/admin') {
    return (
      <Suspense fallback={null}>
        <AdminPage />
      </Suspense>
    )
  }
  // Visitor pages: the "Whole site" ads (pop-unders, social bars) load once, the page puts the other ads in its boxes
  const article = path.match(/^\/articles\/(\d+)/) // /articles/12-how-the-frontlines-moved → the number 12 finds it
  return (
    <>
      <GlobalAds />
      {INFO_PAGES.includes(path) ? (
        <InfoPage page={path.slice(1) as InfoPageName} />
      ) : article ? (
        <ArticlePage id={Number(article[1])} />
      ) : (
        <MapPage />
      )}
    </>
  )
}