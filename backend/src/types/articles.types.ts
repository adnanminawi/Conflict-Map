export type ArticleLanguage = 'en' | 'ar';
export type ArticleStatus = 'draft' | 'published';

// One article in a list (GET /api/articles, GET /api/articles/admin). No body: lists stay small.
export interface ArticleSummary {
  id: number;
  title: string;
  summary: string; // the short text under the title
  language: ArticleLanguage;
  country_code: string | null; // 'IR', or null for no country
  country_name: string | null; // 'Iran'
  cover_image_id: number | null; // its picture: /api/articles/images/:id
  lng: number | null; // the place for "See on map" (both null = no place)
  lat: number | null;
  status: ArticleStatus;
  published_at: string | null; // set the first time it is published
  updated_at: string;
}

// One whole article (GET /api/articles/:id): the list fields + the text
export interface Article extends ArticleSummary {
  body: string; // cleaned HTML: only safe tags, pictures only from /api/articles/images/:id
}

// What the admin sends to add or change an article
export interface ArticleInput {
  title: string;
  summary: string;
  body: string;
  language: ArticleLanguage;
  countryCode: string | null;
  lng: number | null;
  lat: number | null;
  coverImageId: number | null;
  status: ArticleStatus;
}

// The public list's filters (GET /api/articles?country=IR&lang=ar&page=2)
export interface ArticleFilters {
  country: string | null;
  language: ArticleLanguage | null;
  page: number; // 1 = the newest
}