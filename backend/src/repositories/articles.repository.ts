import { db } from '../config/db';
import type { Article, ArticleFilters, ArticleInput, ArticleSummary } from '../types/articles.types';

// The fields of a list row. ST_X = lng, ST_Y = lat (null when the article has no place).
const LIST_COLUMNS = `a.id, a.title, a.summary, a.language, a.country_code, c.name_en AS country_name,
       a.cover_image_id, ST_X(a.geom) AS lng, ST_Y(a.geom) AS lat,
       a.status, a.published_at, a.updated_at`;

export const PAGE_SIZE = 20; // articles per page in the public list

// ---------- Articles ----------

// Published articles, newest first, 20 per page, for one country / language if asked
export async function findPublished(filters: ArticleFilters): Promise<ArticleSummary[]> {
  const { rows } = await db.query<ArticleSummary>(
    `SELECT ${LIST_COLUMNS}
       FROM articles a
       LEFT JOIN countries c ON c.code = a.country_code
      WHERE a.status = 'published'
        AND ($1::char(2) IS NULL OR a.country_code = $1) -- no country asked = every country
        AND ($2::char(2) IS NULL OR a.language = $2)
      ORDER BY a.published_at DESC, a.id DESC
      LIMIT $3 OFFSET $4`,
    [filters.country, filters.language, PAGE_SIZE, (filters.page - 1) * PAGE_SIZE],
  );
  return rows;
}

// Every article, drafts too (the admin list), the last changed first
export async function findAllForAdmin(): Promise<ArticleSummary[]> {
  const { rows } = await db.query<ArticleSummary>(
    `SELECT ${LIST_COLUMNS}
       FROM articles a
       LEFT JOIN countries c ON c.code = a.country_code
      ORDER BY a.updated_at DESC`,
  );
  return rows;
}

// One whole article (draft or published), or null
export async function findById(id: number): Promise<Article | null> {
  const { rows } = await db.query<Article>(
    `SELECT ${LIST_COLUMNS}, a.body
       FROM articles a
       LEFT JOIN countries c ON c.code = a.country_code
      WHERE a.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

// Saves a new article and returns its id. Published now → published_at = now.
export async function insert(input: ArticleInput, adminId: number): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO articles (title, summary, body, language, country_code, geom, cover_image_id, status, published_at, created_by)
     VALUES ($1, $2, $3, $4, $5,
             CASE WHEN $6::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($6, $7), 4326) END,
             $8, $9::varchar,
             CASE WHEN $9::varchar = 'published' THEN now() END,
             $10)
     RETURNING id`,
    [input.title, input.summary, input.body, input.language, input.countryCode, input.lng, input.lat, input.coverImageId, input.status, adminId],
  );
  return rows[0].id;
}

// Changes an article. Returns how many rows changed (0 = no article with this id).
// published_at is set the FIRST time it is published and then kept (unpublishing and publishing again keeps the date).
export async function update(id: number, input: ArticleInput): Promise<number> {
  const result = await db.query(
    `UPDATE articles
        SET title = $1, summary = $2, body = $3, language = $4, country_code = $5,
            geom = CASE WHEN $6::float8 IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint($6, $7), 4326) END,
            cover_image_id = $8, status = $9::varchar,
            published_at = CASE WHEN $9::varchar = 'published' AND published_at IS NULL THEN now() ELSE published_at END
      WHERE id = $10`,
    [input.title, input.summary, input.body, input.language, input.countryCode, input.lng, input.lat, input.coverImageId, input.status, id],
  );
  return result.rowCount ?? 0;
}

export async function deleteById(id: number): Promise<number> {
  const result = await db.query('DELETE FROM articles WHERE id = $1', [id]);
  return result.rowCount ?? 0;
}

// ---------- Pictures ----------

export async function insertImage(contentType: string, data: Buffer): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    'INSERT INTO article_images (content_type, data) VALUES ($1, $2) RETURNING id',
    [contentType, data],
  );
  return rows[0].id;
}

export async function findImage(id: number): Promise<{ content_type: string; data: Buffer } | null> {
  const { rows } = await db.query<{ content_type: string; data: Buffer }>(
    'SELECT content_type, data FROM article_images WHERE id = $1',
    [id],
  );
  return rows[0] ?? null;
}

export async function imageExists(id: number): Promise<boolean> {
  const { rows } = await db.query('SELECT 1 FROM article_images WHERE id = $1', [id]);
  return rows.length > 0;
}

// Removes pictures that no article uses (not a cover, not inside any text), uploaded more than a day ago.
// They come from articles that were deleted, pictures removed from a text, or uploads never saved.
// A day of margin: an admin may be writing an article with new pictures right now.
export async function deleteUnusedImages(): Promise<number> {
  const result = await db.query(
    `DELETE FROM article_images i
      WHERE i.created_at < now() - interval '1 day'
        AND NOT EXISTS (
          SELECT 1 FROM articles a
           WHERE a.cover_image_id = i.id
              OR a.body LIKE '%src="/api/articles/images/' || i.id || '"%'
        )`,
  );
  return result.rowCount ?? 0;
}