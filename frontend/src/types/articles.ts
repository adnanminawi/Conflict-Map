// Articles (GET /api/articles).

export type ArticleLanguage = 'en' | 'ar'
export type ArticleStatus = 'draft' | 'published' // draft = only admins see it

// One article in a list (GET /api/articles, GET /api/articles/admin): no text, lists stay small
export interface ArticleSummary {
  id: number
  title: string
  summary: string
  language: ArticleLanguage
  country_code: string | null
  country_name: string | null
  cover_image_id: number | null // its picture: imageUrl(id)
  lng: number | null // the place for "See on map" (both null = none)
  lat: number | null
  status: ArticleStatus
  published_at: string | null
  updated_at: string
}

// One whole article: the list fields + the text (cleaned HTML)
export interface Article extends ArticleSummary {
  body: string
}

// What the admin form sends
export interface ArticleInput {
  title: string
  summary: string
  body: string
  language: ArticleLanguage
  country: string | null
  lng: number | null
  lat: number | null
  cover_image_id: number | null
  status: ArticleStatus
}
