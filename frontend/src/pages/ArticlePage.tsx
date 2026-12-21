import { useEffect, useState } from 'react'
import { articlePath, fetchArticle, fetchArticles } from '../api/articles'
import { imageUrl, toEditorHtml } from '../api/images'
import { fetchCountries } from '../api/countries'
import type { Article, ArticleSummary } from '../types'
import { AdBox } from '../components/Ads'

// One article on its own page: /articles/12-how-the-frontlines-moved (only the number is used).
// Arabic articles read right to left, and everything around them is in Arabic too.

const LABELS = {
  en: {
    back: 'Back to the map',
    loading: 'Loading…',
    missing: 'This article does not exist or was removed.',
    minRead: (n: number) => `${n} min read`,
    more: (country: string | null) => (country ? `More about ${country}` : 'More articles'),
    about: 'About',
    contact: 'Contact',
    privacy: 'Privacy',
  },
  ar: {
    back: 'العودة إلى الخريطة',
    loading: 'جارٍ التحميل…',
    missing: 'هذه المقالة غير موجودة أو تمت إزالتها.',
    minRead: (n: number) => (n <= 2 ? 'قراءة دقيقتين' : `قراءة ${n} دقائق`),
    more: (country: string | null) => (country ? `المزيد عن ${country}` : 'مقالات أخرى'),
    about: 'من نحن',
    contact: 'تواصل معنا',
    privacy: 'الخصوصية',
  },
}

// "6 December 2026" / "6 كانون الأول 2026" (Levantine month names, Western digits)
function dateOf(iso: string | null, lang: 'en' | 'ar') {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

// About 200 words a minute, never less than 1 minute
function readingMinutes(html: string): number {
  const words = html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 200))
}

export default function ArticlePage({ id }: { id: number }) {
  const [article, setArticle] = useState<Article | null>(null)
  const [missing, setMissing] = useState(false)
  const [countryAr, setCountryAr] = useState('') // the country's Arabic name, for Arabic articles
  const [more, setMore] = useState<ArticleSummary[]>([]) // the latest other articles of the same country and language

  useEffect(() => {
    fetchArticle(id)
      .then(setArticle)
      .catch(() => setMissing(true)) // not found, a draft, or the server is down
  }, [id])

  useEffect(() => {
    if (!article) return
    // The browser tab title and the page language (for Google and screen readers)
    document.title = `${article.title} | w3map`
    document.documentElement.lang = article.language

    if (article.language === 'ar' && article.country_code) {
      fetchCountries()
        .then((list) => setCountryAr(list.find((c) => c.code === article.country_code)?.name_ar ?? ''))
        .catch(() => {})
    }
    // "More about Yemen": 3 others, newest first (the list may contain this one: it is left out)
    fetchArticles(article.country_code ?? '', article.language, 1)
      .then((list) => setMore(list.filter((a) => a.id !== article.id).slice(0, 3)))
      .catch(() => {}) // without it the page is still complete
  }, [article])

  const lang = article?.language ?? 'en'
  const t = LABELS[lang]
  const country = (lang === 'ar' ? countryAr || article?.country_name : article?.country_name) ?? null
  // The red country name above the title: the Articles tab, on this country ("more articles about Lebanon")
  const countryLink = article?.country_code ? `/?tab=articles&country=${article.country_code}` : '/?tab=articles'
  // "Back to the map": the Map tab, on the article's country (or the whole map if it has none)
  const mapLink = article?.country_code ? `/?country=${article.country_code}` : '/'
  const ar = lang === 'ar' ? '?lang=ar' : ''

  return (
    <div className={lang === 'ar' ? 'info-page article-view article-ar' : 'info-page article-view'} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <header className="info-head article-bar">
        <a className="info-brand" href="/" dir="ltr">
          w3map
        </a>
        {/* The map icon of the side menu: this button goes back to it */}
        <a className="article-back" href={mapLink}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
            <path d="M9 4v14M15 6v14" />
          </svg>
          {t.back}
        </a>
      </header>

      <main className="article-main">
        {!article && !missing && <p className="article-dateline">{t.loading}</p>}
        {missing && (
          <p className="article-missing">
            {LABELS.en.missing} <a href="/">{LABELS.en.back}</a>
          </p>
        )}

        {article && (
          <article>
            <header className="article-head">
              {country && (
                <a className="article-country" href={countryLink}>
                  {country}
                </a>
              )}
              <h1 className="article-title">{article.title}</h1>
              {article.summary && <p className="article-standfirst">{article.summary}</p>}
              <p className="article-dateline">
                {dateOf(article.published_at, lang)}
                {lang === 'ar' ? '، ' : ', '}
                {t.minRead(readingMinutes(article.body))}
              </p>
            </header>

            <AdBox zone="article_top" className="article-ad" label={lang === 'ar' ? 'إعلان' : 'Advertisement'} />

            {article.cover_image_id !== null && <img className="article-cover" src={imageUrl(article.cover_image_id)} alt="" />}

            {/* The text was cleaned by the backend before saving (only safe tags), so it can be shown as HTML */}
            <div className="article-body" dangerouslySetInnerHTML={{ __html: toEditorHtml(article.body) }} />

            <AdBox zone="article_bottom" className="article-ad" label={lang === 'ar' ? 'إعلان' : 'Advertisement'} />
          </article>
        )}

        {more.length > 0 && (
          <aside className="article-more" aria-labelledby="more-title">
            <h2 id="more-title">{t.more(country)}</h2>
            <ul>
              {more.map((a) => (
                <li key={a.id}>
                  <a href={articlePath(a)}>
                    <span className="article-more-title">{a.title}</span>
                    <span className="article-more-date">{dateOf(a.published_at, lang)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </main>

      <footer className="article-foot">
        <a href={`/about${ar}`}>{t.about}</a>
        <a href={`/contact${ar}`}>{t.contact}</a>
        <a href={`/privacy${ar}`}>{t.privacy}</a>
      </footer>
    </div>
  )
}