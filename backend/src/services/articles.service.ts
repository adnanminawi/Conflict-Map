import * as articlesRepository from '../repositories/articles.repository';
import type { ArticleFilters, ArticleInput } from '../types/articles.types';
import { AppError } from '../utils/AppError';
import { cleanArticleHtml, imageIdsIn, isEmptyHtml } from '../utils/articleHtml';
import { pictureType } from '../utils/kmzPictures';
import { checkCountry } from './countries.service';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB: every visitor downloads it, so keep pictures light

// ---------- Visitors ----------

export async function getPublishedArticles(filters: ArticleFilters) {
  return articlesRepository.findPublished(filters);
}

// A draft is "not found" for visitors: they must not know it exists
export async function getPublishedArticle(id: number) {
  const article = await articlesRepository.findById(id);
  if (!article || article.status !== 'published') throw AppError.notFound('Article not found');
  return article;
}

// ---------- Admin ----------

export async function getAllArticles() {
  return articlesRepository.findAllForAdmin();
}

export async function getArticle(id: number) {
  const article = await articlesRepository.findById(id);
  if (!article) throw AppError.notFound('Article not found');
  return article;
}

export async function createArticle(input: ArticleInput, adminId: number) {
  const clean = await checkArticle(input);
  const id = await articlesRepository.insert(clean, adminId);
  return articlesRepository.findById(id);
}

export async function updateArticle(id: number, input: ArticleInput) {
  const clean = await checkArticle(input);
  if ((await articlesRepository.update(id, clean)) === 0) throw AppError.notFound('Article not found');
  return articlesRepository.findById(id);
}

export async function deleteArticle(id: number) {
  if ((await articlesRepository.deleteById(id)) === 0) throw AppError.notFound('Article not found');
  // Its pictures are removed later by deleteUnusedImages (after a day)
}

// Used by create and update: cleans the text and checks the country and the pictures
async function checkArticle(input: ArticleInput): Promise<ArticleInput> {
  const body = cleanArticleHtml(input.body);
  if (isEmptyHtml(body)) throw AppError.badRequest('Write the article text');

  if (input.countryCode) await checkCountry(input.countryCode);
  if (input.coverImageId !== null && !(await articlesRepository.imageExists(input.coverImageId))) {
    throw AppError.badRequest('The cover picture does not exist. Upload it again.');
  }
  for (const imageId of imageIdsIn(body)) {
    if (!(await articlesRepository.imageExists(imageId))) {
      throw AppError.badRequest('A picture in the text does not exist anymore. Remove it and upload it again.');
    }
  }
  return { ...input, body };
}

// ---------- Pictures ----------

export async function getImage(id: number) {
  const image = await articlesRepository.findImage(id);
  if (!image) throw AppError.notFound('Picture not found');
  return image;
}

// A picture the admin uploads (cover or inside the text) → its id and its address
export async function uploadImage(data: Buffer): Promise<{ id: number; url: string }> {
  if (data.length > MAX_IMAGE_BYTES) throw AppError.badRequest('The picture is too big (max 2 MB). Make it smaller and try again.');
  // Checked from its bytes, not its name: only real PNG / JPEG / GIF / WEBP (no SVG: it can hold scripts)
  const contentType = pictureType(data);
  if (!contentType) throw AppError.badRequest('Only PNG, JPEG, GIF or WEBP pictures');

  const id = await articlesRepository.insertImage(contentType, data);
  // A good moment to tidy up: remove pictures nobody uses anymore (older than a day)
  await articlesRepository.deleteUnusedImages();
  return { id, url: `/api/articles/images/${id}` };
}