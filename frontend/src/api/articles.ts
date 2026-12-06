// Calls for the articles: the public list and page, and the admin's writing tools.
import { api } from './client'
import type { Article, ArticleInput, ArticleSummary } from '../types'

// The backend's address ('' on your computer, https://api.w3map.net online)
const API_BASE = import.meta.env.VITE_API_URL ?? ''

// The address of an article picture, for <img src>
export function articleImageUrl(id: number): string {
  return `${API_BASE}/api/articles/images/${id}`
}

// The text is saved with short picture addresses (src="/api/articles/images/12"), so it keeps working
// if the backend's address changes. The browser needs the full address to show them:
// toEditorHtml adds it (before showing or editing), toSavedHtml removes it again (before saving).
export function toEditorHtml(html: string): string {
  return API_BASE === '' ? html : html.replaceAll('src="/api/articles/images/', `src="${API_BASE}/api/articles/images/`)
}
export function toSavedHtml(html: string): string {
  return API_BASE === '' ? html : html.replaceAll(`src="${API_BASE}/api/articles/images/`, 'src="/api/articles/images/')
}

// ---------- Admin ----------

export async function fetchAdminArticles(): Promise<ArticleSummary[]> {
  const { data } = await api.get<ArticleSummary[]>('/articles/admin')
  return data
}

// One article with its text, drafts too (for the edit form)
export async function fetchAdminArticle(id: number): Promise<Article> {
  const { data } = await api.get<Article>(`/articles/admin/${id}`)
  return data
}

export async function createArticle(input: ArticleInput): Promise<Article> {
  const { data } = await api.post<Article>('/articles', input)
  return data
}

export async function updateArticle(id: number, input: ArticleInput): Promise<Article> {
  const { data } = await api.put<Article>(`/articles/${id}`, input)
  return data
}

export async function deleteArticle(id: number): Promise<void> {
  await api.delete(`/articles/${id}`)
}

// Uploads a picture (cover or inside the text) → its id
export async function uploadArticleImage(file: File): Promise<number> {
  const form = new FormData()
  form.append('file', file)
  const { data } = await api.post<{ id: number; url: string }>('/articles/images', form)
  return data.id
}

// ---------- Visitors ----------

// Published articles, newest first, 20 per page. country / lang: '' = all.
export async function fetchArticles(country: string, lang: string, page: number): Promise<ArticleSummary[]> {
  const { data } = await api.get<ArticleSummary[]>('/articles', {
    params: { country: country || undefined, lang: lang || undefined, page },
  })
  return data
}

export const ARTICLES_PAGE_SIZE = 20 // the backend sends 20 per page

// One published article with its text
export async function fetchArticle(id: number): Promise<Article> {
  const { data } = await api.get<Article>(`/articles/${id}`)
  return data
}

// The article's address: /articles/12-how-the-frontlines-moved. The number finds it; the words are for
// people and Google (Arabic words stay Arabic). Changing the title later doesn't break old links: only the number counts.
export function articlePath(article: { id: number; title: string }): string {
  const words = article.title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-') // anything that isn't a letter or digit (any language) → "-"
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
  return words ? `/articles/${article.id}-${words}` : `/articles/${article.id}`
}