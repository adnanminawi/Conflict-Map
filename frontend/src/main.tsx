import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// The styles, one file per part of the site. The order matters: when two rules are equally strong, the later file wins.
import './styles/base.css'
import './styles/layout.css'
import './styles/map.css'
import './styles/components.css'
import './styles/panels.css'
import './styles/info.css'
import './styles/articles.css' // after info.css: the article page reuses the About page's classes and changes some
import './styles/history.css'
import './styles/admin.css'
import './styles/ads.css'
import './styles/gis.css'
import './styles/orbat.css'
import './styles/users.css'
import './styles/home.css' // it changes some rules of layout.css
import './styles/site.css' // the other pages (About, articles, community) in the main page's look
import './styles/war.css' // War Room: its button in the top bars, the Major popup, its page
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)