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
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)