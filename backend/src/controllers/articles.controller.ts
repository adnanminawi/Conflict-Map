import type { NextFunction, Request, Response } from 'express';
import * as articlesService from '../services/articles.service';
import type { ArticleFilters, ArticleInput, ArticleLanguage } from '../types/articles.types';
import { AppError } from '../utils/AppError';

// ---------- Visitors ----------

// GET /api/articles?country=IR&lang=ar&page=1 — published articles, newest first, 20 per page
export async function getPublishedArticles(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await articlesService.getPublishedArticles(readFilters(req.query)));
  } catch (err) {
    next(err);
  }
}

// GET /api/articles/12 — one published article with its text
export async function getPublishedArticle(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await articlesService.getPublishedArticle(readId(req.params.id)));
  } catch (err) {
    next(err);
  }
}

// GET /api/articles/images/5 — a picture of an article (public)
export async function getImage(req: Request, res: Response, next: NextFunction) {
  try {
    const image = await articlesService.getImage(readId(req.params.id));
    res.set({
      'Content-Type': image.content_type,
      'Cache-Control': 'public, max-age=31536000, immutable', // a saved picture never changes: browsers keep it a year
      'X-Content-Type-Options': 'nosniff', // the browser must treat it as the picture type, nothing else
    });
    res.send(image.data);
  } catch (err) {
    next(err);
  }
}

// ---------- Admin ----------

// GET /api/articles/admin — every article, drafts too
export async function getAllArticles(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await articlesService.getAllArticles());
  } catch (err) {
    next(err);
  }
}

// GET /api/articles/admin/12 — one article with its text, even a draft (for the edit form)
export async function getArticleForAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await articlesService.getArticle(readId(req.params.id)));
  } catch (err) {
    next(err);
  }
}

// POST /api/articles
// Body: { title, summary, body (HTML), language: "en"|"ar", country: "IR"|null, lng, lat (or null), cover_image_id, status: "draft"|"published" }
export async function createArticle(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await articlesService.createArticle(readArticleBody(req.body), res.locals.adminId));
  } catch (err) {
    next(err);
  }
}

// PUT /api/articles/12 — same body as POST
export async function updateArticle(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await articlesService.updateArticle(readId(req.params.id), readArticleBody(req.body)));
  } catch (err) {
    next(err);
  }
}

// DELETE /api/articles/12
export async function deleteArticle(req: Request, res: Response, next: NextFunction) {
  try {
    await articlesService.deleteArticle(readId(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// POST /api/articles/images (multipart form with "file") → { id, url }
export async function uploadImage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) throw AppError.badRequest('Choose a picture');
    res.status(201).json(await articlesService.uploadImage(req.file.buffer));
  } catch (err) {
    next(err);
  }
}

// ---------- Checking what was sent ----------

function readId(value: string): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw AppError.badRequest('Invalid id');
  return id;
}

function readLanguage(value: unknown): ArticleLanguage {
  if (value === 'en' || value === 'ar') return value;
  throw AppError.badRequest('language must be "en" or "ar"');
}

// 2 letters ("ir" → "IR"), or null for no country
function readCountry(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!/^[A-Z]{2}$/.test(code)) throw AppError.badRequest('country must be a 2-letter code, e.g. IR');
  return code;
}

function readText(value: unknown, field: string, maxLength: number, required: boolean): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (required && text === '') throw AppError.badRequest(`${field} is required`);
  if (text.length > maxLength) throw AppError.badRequest(`${field} is too long (max ${maxLength} characters)`);
  return text;
}

// The place for "See on map": both numbers, or both empty
function readPlace(lng: unknown, lat: unknown): { lng: number | null; lat: number | null } {
  const empty = (v: unknown) => v === undefined || v === null || v === '';
  if (empty(lng) && empty(lat)) return { lng: null, lat: null };
  const x = Number(lng);
  const y = Number(lat);
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < -180 || x > 180 || y < -90 || y > 90) {
    throw AppError.badRequest('The place on the map is not valid (latitude -90 to 90, longitude -180 to 180)');
  }
  return { lng: x, lat: y };
}

function readArticleBody(body: any): ArticleInput {
  const coverId = body?.cover_image_id;
  if (coverId != null && (!Number.isInteger(coverId) || coverId < 1)) throw AppError.badRequest('Invalid cover picture');
  if (body?.status !== 'draft' && body?.status !== 'published') throw AppError.badRequest('status must be "draft" or "published"');
  if (typeof body?.body !== 'string') throw AppError.badRequest('Write the article text');
  if (body.body.length > 500_000) throw AppError.badRequest('The article text is too long');

  return {
    title: readText(body?.title, 'Title', 200, true),
    summary: readText(body?.summary, 'Summary', 400, false),
    body: body.body,
    language: readLanguage(body?.language),
    countryCode: readCountry(body?.country),
    ...readPlace(body?.lng, body?.lat),
    coverImageId: coverId ?? null,
    status: body.status,
  };
}

function readFilters(query: Request['query']): ArticleFilters {
  const page = Number(query.page ?? 1);
  return {
    country: readCountry(query.country),
    language: query.lang === undefined || query.lang === '' ? null : readLanguage(query.lang),
    page: Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1,
  };
}