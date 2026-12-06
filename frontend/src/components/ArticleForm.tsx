import { useState } from 'react'
import { articleImageUrl, createArticle, toEditorHtml, toSavedHtml, updateArticle, uploadArticleImage } from '../api/articles'
import { getErrorMessage, isUnauthorized } from '../api/client'
import type { Article, ArticleLanguage, ArticleStatus } from '../types'
import CountrySelect from './CountrySelect'
import RichEditor from './RichEditor'

interface Props {
  article: Article | null // null = a new article
  onDirtyChange: (dirty: boolean) => void // true while there are unsaved changes
  onLoggedOut: () => void
}

const SUMMARY_MAX = 400

// The form to write or edit one article. The text editor is RichEditor.
export default function ArticleForm({ article, onDirtyChange, onLoggedOut }: Props) {
  const [saved, setSaved] = useState<Article | null>(article) // the article as last saved (null until the first save)
  const [title, setTitle] = useState(article?.title ?? '')
  const [summary, setSummary] = useState(article?.summary ?? '')
  const [language, setLanguage] = useState<ArticleLanguage>(article?.language ?? 'en')
  const [country, setCountry] = useState(article?.country_code ?? '')
  const [coverId, setCoverId] = useState<number | null>(article?.cover_image_id ?? null)
  const [body, setBody] = useState(toEditorHtml(article?.body ?? ''))

  const [uploadingCover, setUploadingCover] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  // Any change → "unsaved changes" (the Back button asks before leaving)
  function changed<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value)
      setMessage('')
      onDirtyChange(true)
    }
  }

  function handleError(err: unknown) {
    if (isUnauthorized(err)) onLoggedOut()
    else setError(getErrorMessage(err))
  }

  // Used by the editor's Picture button and by the cover
  async function upload(file: File): Promise<number> {
    try {
      return await uploadArticleImage(file)
    } catch (err) {
      if (isUnauthorized(err)) onLoggedOut()
      throw new Error(getErrorMessage(err), { cause: err }) // the editor shows it under the toolbar
    }
  }

  async function chooseCover(file: File | undefined) {
    if (!file) return
    setError('')
    setUploadingCover(true)
    try {
      changed(setCoverId)(await upload(file))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload the picture')
    } finally {
      setUploadingCover(false)
    }
  }

  // Save with this status: 'draft' (Save draft / Unpublish) or 'published' (Publish / Save changes)
  async function save(status: ArticleStatus) {
    setError('')
    setMessage('')
    if (title.trim() === '') return setError('Write a title')

    setSaving(true)
    try {
      const input = {
        title,
        summary,
        body: toSavedHtml(body),
        language,
        country: country || null,
        lat: null, // articles have no exact place on the map (only a country)
        lng: null,
        cover_image_id: coverId,
        status,
      }
      const result = saved ? await updateArticle(saved.id, input) : await createArticle(input)
      setSaved(result)
      onDirtyChange(false)
      setMessage(
        status === 'draft'
          ? saved?.status === 'published'
            ? 'Moved to drafts: visitors don’t see it anymore.'
            : 'Draft saved. Only admins can see it.'
          : saved?.status === 'published'
            ? 'Changes saved and live.'
            : 'Published: visitors can see it now.',
      )
    } catch (err) {
      handleError(err)
    } finally {
      setSaving(false)
    }
  }

  const isPublished = saved?.status === 'published'
  const dir = language === 'ar' ? 'rtl' : 'ltr'

  return (
    <form className="card wide article-form" onSubmit={(e) => e.preventDefault()}>
      <div className="list-header">
        <h2>{saved ? 'Edit article' : 'New article'}</h2>
        {saved && <span className={isPublished ? 'pill-ok' : 'pill-muted'}>{isPublished ? 'Published' : 'Draft'}</span>}
      </div>

      <div className="row">
        <label className="grow">
          Title
          <input value={title} onChange={(e) => changed(setTitle)(e.target.value)} maxLength={200} dir="auto" required />
        </label>
        <label>
          Language
          <select value={language} onChange={(e) => changed(setLanguage)(e.target.value as ArticleLanguage)}>
            <option value="en">English</option>
            <option value="ar">العربية (Arabic)</option>
          </select>
        </label>
      </div>

      <label>
        {/* One span: a label is a column, so the counter would get its own line */}
        <span>
          Summary <span className="field-note">(shown in the list, {summary.length}/{SUMMARY_MAX})</span>
        </span>
        <textarea value={summary} onChange={(e) => changed(setSummary)(e.target.value)} maxLength={SUMMARY_MAX} rows={2} dir="auto" />
      </label>

      <div className="field">
        <span className="field-label">
          Cover picture <span className="field-note">(optional, max 2 MB)</span>
        </span>
        {coverId !== null ? (
          <div className="cover-preview">
            <img src={articleImageUrl(coverId)} alt="The cover picture" />
            <button type="button" className="btn btn-small btn-ghost" onClick={() => changed(setCoverId)(null)}>
              Remove
            </button>
          </div>
        ) : (
          <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" disabled={uploadingCover} onChange={(e) => chooseCover(e.target.files?.[0])} />
        )}
        {uploadingCover && <span className="field-note">Uploading…</span>}
      </div>

      <div className="field">
        <span className="field-label">Text</span>
        <RichEditor
          initialHtml={body}
          onChange={changed(setBody)}
          dir={dir}
          onUploadImage={async (file) => articleImageUrl(await upload(file))}
        />
      </div>

      <label>
        <span>
          Country <span className="field-note">(optional: the article shows in the map's Articles tab when this country is chosen)</span>
        </span>
        <CountrySelect value={country} onChange={changed(setCountry)} />
      </label>

      {error && <p className="error">{error}</p>}
      {message && <p className="success">{message}</p>}

      <div className="form-actions">
        {isPublished ? (
          <>
            <button type="button" className="btn" disabled={saving} onClick={() => save('published')}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => save('draft')}>
              Unpublish
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => save('draft')}>
              {saving ? 'Saving…' : 'Save draft'}
            </button>
            <button type="button" className="btn" disabled={saving} onClick={() => save('published')}>
              Publish
            </button>
          </>
        )}
      </div>
    </form>
  )
}