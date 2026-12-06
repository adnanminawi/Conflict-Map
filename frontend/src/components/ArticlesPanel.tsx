import { useEffect, useState } from 'react'
import { ARTICLES_PAGE_SIZE, articleImageUrl, articlePath, fetchArticles } from '../api/articles'
import { fetchCountries } from '../api/countries'
import type { NewsLang } from '../hooks/useNews'
import { ALL, countryName } from '../map/filters'
import type { ArticleSummary } from '../types'

interface Props {
  country: string // 'ALL' or a country code: the panel follows the country picker
  lang: NewsLang // the same English / عربي choice as the news
  onLang: (lang: NewsLang) => void
}

// "6 Dec 2026", or for an Arabic article "6 كانون الأول 2026" (an English date inside Arabic text gets jumbled)
function dateOf(iso: string | null, lang: 'en' | 'ar') {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: lang === 'ar' ? 'long' : 'short',
    year: 'numeric',
  })
}

// The Articles page of the side panel: the newest published articles, 20 at a time.
// Clicking one opens it on its own page (/articles/12-…).
// MapPage gives it key={country + lang}: a new country or language makes a fresh panel, starting from the newest.
export default function ArticlesPanel({ country, lang, onLang }: Props) {
  const [articles, setArticles] = useState<ArticleSummary[]>([])
  const [page, setPage] = useState(1) // how many pages are shown
  const [hasMore, setHasMore] = useState(false) // a full page came back: there may be more
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [arabicNames, setArabicNames] = useState<Record<string, string>>({}) // 'YE' → 'اليمن', for Arabic articles

  useEffect(() => {
    fetchCountries()
      .then((list) => setArabicNames(Object.fromEntries(list.map((c) => [c.code, c.name_ar]))))
      .catch(() => {}) // without them, Arabic articles show the English name
  }, [])

  useEffect(() => {
    let cancelled = false // a slow answer for an old country must not replace the new one
    fetchArticles(country === ALL ? '' : country, lang === 'all' ? '' : lang, page)
      .then((list) => {
        if (cancelled) return
        setArticles((old) => (page === 1 ? list : [...old, ...list]))
        setHasMore(list.length === ARTICLES_PAGE_SIZE)
        setError(false)
      })
      .catch(() => !cancelled && setError(true))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [country, lang, page])

  const title = country === ALL ? 'Articles' : `Articles about ${countryName(country)}`

  return (
    <section className="side-section" aria-labelledby="articles-title">
      <div className="side-section-head">
        <h2 id="articles-title" className="side-title">
          {title}
        </h2>
      </div>

      <div className="news-langs" role="group" aria-label="Articles language">
        {(['en', 'ar'] as NewsLang[]).map((l) => (
          <button
            key={l}
            type="button"
            className={lang === l ? 'news-lang active' : 'news-lang'}
            aria-pressed={lang === l}
            onClick={() => onLang(lang === l ? 'all' : l)}
          >
            {l === 'en' ? 'English' : 'عربي'}
          </button>
        ))}
      </div>

      {error && <p className="side-note side-error">Could not load the articles. Try again in a moment.</p>}
      {!loading && !error && articles.length === 0 && (
        <p className="side-note">{country === ALL ? 'No articles yet.' : `No articles about ${countryName(country)} yet.`}</p>
      )}

      <ul className="news-list">
        {articles.map((a) => (
          <li key={a.id} dir={a.language === 'ar' ? 'rtl' : 'ltr'}>
            <a className="news-item article-card" href={articlePath(a)}>
              {a.cover_image_id !== null && <img className="article-card-cover" src={articleImageUrl(a.cover_image_id)} alt="" loading="lazy" />}
              <span className="news-meta">
                {dateOf(a.published_at, a.language)}
                {/* The country only in "All countries": otherwise it's the one chosen */}
                {a.country_code && country === ALL && (a.language === 'ar' ? `، ${arabicNames[a.country_code] ?? a.country_name}` : `, ${a.country_name}`)}
              </span>
              <span className="article-card-title">{a.title}</span>
              {a.summary && <span className="article-card-summary">{a.summary}</span>}
            </a>
          </li>
        ))}
      </ul>

      {loading && <p className="side-note">Loading articles…</p>}
      {hasMore && !loading && (
        <button
          type="button"
          className="side-more"
          onClick={() => {
            setLoading(true)
            setPage((p) => p + 1)
          }}
        >
          More articles
        </button>
      )}
    </section>
  )
}