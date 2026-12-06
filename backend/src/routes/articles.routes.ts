import { Router } from 'express';
import {
  createArticle,
  deleteArticle,
  getAllArticles,
  getArticleForAdmin,
  getImage,
  getPublishedArticle,
  getPublishedArticles,
  updateArticle,
  uploadImage,
} from '../controllers/articles.controller';
import { requireAdmin } from '../utils/requireAdmin';
import { upload } from '../utils/upload';

export const articlesRoutes = Router();

// The fixed paths ('/admin', '/images') come before '/:id', or "admin" would be read as an id

// Admin only
articlesRoutes.get('/admin', requireAdmin, getAllArticles);
articlesRoutes.get('/admin/:id', requireAdmin, getArticleForAdmin);
articlesRoutes.post('/images', requireAdmin, upload.single('file'), uploadImage); // requireAdmin first: strangers' files are never read
articlesRoutes.post('/', requireAdmin, createArticle);
articlesRoutes.put('/:id', requireAdmin, updateArticle);
articlesRoutes.delete('/:id', requireAdmin, deleteArticle);

// Public
articlesRoutes.get('/', getPublishedArticles);
articlesRoutes.get('/images/:id', getImage);
articlesRoutes.get('/:id', getPublishedArticle);