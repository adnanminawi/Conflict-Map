import { useEffect, useState } from 'react'
import { deleteArticle, fetchAdminArticle, fetchAdminArticles } from '../api/articles'
import { getErrorMessage, isUnauthorized } from '../api/client'
import type { Article, ArticleStatus, ArticleSummary } from '../types'
import ArticleForm from './ArticleForm'

interface Props {
  onLoggedOut: () => void
}

const PAGE_SIZE = 50 // rows per page

type Show = ArticleStatus | 'all'
const SHOW_TABS: { value: Show; label: string }[] = [
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
  { value: 'all', label: 'All' },
]

// The Articles tab: the list of articles, and the form to write or edit one (it opens in place of the list).
export default function ArticlesAdmin({ onLoggedOut }: Props) {
  const [articles, setArticles] = useState<ArticleSummary[]>([])
  const [loaded, setLoaded] = useState(false)

  // undefined = the list is shown, null = writing a new article, an Article = editing it
  const [editing, setEditing] = useState<Article | null | undefined>(undefined)
  const [dirty, setDirty] = useState(false) // the form has unsaved changes

  // Filters
  const [show, setShow] = useState<Show>('all')
  const [country, setCountry] = useState('')
  const [lang, setLang] = useState<'en' | 'ar' | ''>('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)

  // Changing a filter starts again on page 1
  function filter<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value)
      setPage(0)
    }
  }

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function handleError(err: unknown) {
    if (isUnauthorized(err)) onLoggedOut()
    else setError(getErrorMessage(err))
  }

  function load() {
    fetchAdminArticles()
      .then((list) => {
        setArticles(list)
        setLoaded(true)
      })
      .catch(handleError)
  }

  useEffect(load, [])

  // Edit: the list has no text, so the whole article is loaded first
  async function openArticle(id: number) {
    setError('')
    setBusy(true)
    try {
      setEditing(await fetchAdminArticle(id))
      setDirty(false)
    } catch (err) {
      handleError(err)
    } finally {
      setBusy(false)
    }
  }

  async function remove(a: ArticleSummary) {
    if (!window.confirm(`Delete "${a.title}"? This can't be undone.`)) return
    setError('')
    setBusy(true)
    try {
      await deleteArticle(a.id)
      setArticles((list) => list.filter((x) => x.id !== a.id))
    } catch (err) {
      handleError(err)
    } finally {
      setBusy(false)
    }
  }

  // ---------- The form ----------

  if (editing !== undefined) {
    return (
      <div className="stack">
        <div className="card wide back-row">
          <button
            type="button"
            className="btn btn-small btn-ghost"
            onClick={() => {
              if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) return
              setEditing(undefined)
              setDirty(false)
              load() // the list shows what was just saved
            }}
          >
            ← Back to articles
          </button>
        </div>
        <ArticleForm
          key={editing?.id ?? 'new'}
          article={editing}
          onDirtyChange={setDirty}
          onLoggedOut={onLoggedOut}
        />
      </div>
    )
  }

  // ---------- The list ----------

  const term = search.trim().toLowerCase()
  const shown = articles.filter(
    (a) =>
      (show === 'all' || a.status === show) &&
      (country === '' || a.country_code === country) &&
      (lang === '' || a.language === lang) &&
      (term === '' || a.title.toLowerCase().includes(term)),
  )
  const countOf = (s: Show) => (s === 'all' ? articles.length : articles.filter((a) => a.status === s).length)
  const countries = [...new Map(articles.filter((a) => a.country_code).map((a) => [a.country_code!, a.country_name ?? a.country_code!])).entries()].sort(
    (a, b) => a[1].localeCompare(b[1]),
  )

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const rows = shown.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE)
  const filtered = country !== '' || lang !== '' || term !== ''
  const dateOf = (a: ArticleSummary) =>
    new Date(a.published_at ?? a.updated_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div className="card wide">
      <div className="list-header">
        <h2>Articles</h2>
        <div className="list-controls">
          <button
            className="btn btn-small"
            onClick={() => {
              setEditing(null)
              setDirty(false)
            }}
          >
            New article
          </button>
        </div>
      </div>
      <p className="hint">Drafts are only visible here. Published articles appear in the map's Articles tab.</p>

      <div className="status-tabs" role="tablist" aria-label="Status">
        {SHOW_TABS.map((s) => (
          <button
            key={s.value}
            type="button"
            role="tab"
            aria-selected={show === s.value}
            className={show === s.value ? 'status-tab active' : 'status-tab'}
            onClick={() => filter(setShow)(s.value)}
          >
            {s.label} <span className="status-count">{countOf(s.value)}</span>
          </button>
        ))}
      </div>

      <div className="filter-bar">
        <select value={country} onChange={(e) => filter(setCountry)(e.target.value)} aria-label="Country">
          <option value="">All countries</option>
          {countries.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
        <select value={lang} onChange={(e) => filter(setLang)(e.target.value as typeof lang)} aria-label="Language">
          <option value="">Both languages</option>
          <option value="en">English</option>
          <option value="ar">Arabic</option>
        </select>
        <input type="search" value={search} onChange={(e) => filter(setSearch)(e.target.value)} placeholder="Search titles" />
        {filtered && (
          <button
            type="button"
            className="btn btn-small btn-ghost"
            onClick={() => {
              setCountry('')
              setLang('')
              setSearch('')
              setPage(0)
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {error && <p className="error">{error}</p>}
      {!loaded && !error && <p className="muted-line">Loading articles…</p>}
      {loaded && articles.length === 0 && <p className="muted-line">No articles yet. Click "New article" to write the first one.</p>}
      {loaded && articles.length > 0 && shown.length === 0 && <p className="muted-line">No article matches these filters.</p>}

      {rows.length > 0 && (
        <div className="base-table-wrap">
          <table className="base-table article-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Country</th>
                <th>Language</th>
                <th className="col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className={a.status === 'draft' ? 'row-hidden' : undefined}>
                  <td>
                    <div dir="auto">{a.title}</div>
                    <div className="row-sub">
                      {a.status === 'draft' && <span className="pill-muted no-gap">Draft</span>}
                      {a.status === 'draft' ? `Last changed ${dateOf(a)}` : `Published ${dateOf(a)}`}
                    </div>
                  </td>
                  <td className="muted">{a.country_name ?? '—'}</td>
                  <td className="muted">{a.language === 'ar' ? 'Arabic' : 'English'}</td>
                  <td className="col-actions">
                    <button className="btn btn-small btn-ghost" disabled={busy} onClick={() => openArticle(a.id)}>
                      Edit
                    </button>
                    <button className="btn btn-small btn-danger" disabled={busy} onClick={() => remove(a)}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {pageCount > 1 && (
            <div className="pager">
              <span>
                {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, shown.length)} of {shown.length}
              </span>
              <button className="btn btn-small btn-ghost" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
                Previous
              </button>
              <button className="btn btn-small btn-ghost" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)}>
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}