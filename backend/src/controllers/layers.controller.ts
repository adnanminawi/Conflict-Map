import type { Request, Response, NextFunction } from 'express';
import * as layersService from '../services/layers.service';
import { AppError } from '../utils/AppError';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// GET /api/layers — the newest version of every layer (public map), from the memory cache.
// "no-cache" = the browser keeps a copy but asks first; it sends back the ETag, and if nothing changed
// Express answers 304 "not modified" with no data, so a returning visitor downloads almost nothing.
export async function getLayers(_req: Request, res: Response, next: NextFunction) {
  try {
    const { json, etag } = await layersService.getLatestLayersCached();
    res.set({ 'Cache-Control': 'no-cache', ETag: etag });
    res.type('json').send(json); // Express itself compares the ETag and sends 304 when it matches
  } catch (err) {
    next(err);
  }
}

// GET /api/layers/admin — the newest version of every layer, hidden ones too (admin only: the map editor)
export async function getAllLayers(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await layersService.getAllLatestLayers());
  } catch (err) {
    next(err);
  }
}

// GET /api/layers/versions — every saved version (admin only)
export async function getLayerVersions(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await layersService.getLayerVersions());
  } catch (err) {
    next(err);
  }
}

// POST /api/layers  (admin only, JSON) — shapes drawn in the map editor
// Body: { name: "Taiz front", side_id: 1, date: "2026-10-29", features: [...] }
export async function saveLayer(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, sideId, date } = readLayerFields(req.body);
    const features = req.body?.features;
    if (!Array.isArray(features)) throw AppError.badRequest('features must be a list of shapes');

    const result = await layersService.saveLayer(
      { name, sideId, snapshotDate: date, features },
      res.locals.adminId,
    );
    res.status(result.replaced ? 200 : 201).json(result);
  } catch (err) {
    next(err);
  }
}

// POST /api/layers/import  (admin only, multipart form)
// Fields: file (.kml/.kmz), name (e.g. "Taiz front"), side_id (e.g. 1), date ("YYYY-MM-DD")
export async function importLayer(req: Request, res: Response, next: NextFunction) {
  try {
    const file = req.file; // added by multer
    if (!file) throw AppError.badRequest('Choose a .kml or .kmz file');

    const fileName = file.originalname.toLowerCase();
    if (!fileName.endsWith('.kml') && !fileName.endsWith('.kmz')) {
      throw AppError.badRequest('Only .kml and .kmz files are allowed');
    }

    const { name, sideId, date } = readLayerFields(req.body);
    const result = await layersService.importLayer(
      { file: file.buffer, fileName, name, sideId, snapshotDate: date },
      res.locals.adminId,
    );
    res.status(result.replaced ? 200 : 201).json(result);
  } catch (err) {
    next(err);
  }
}

// DELETE /api/layers/:id  (admin only) — deletes one version
export async function deleteLayerVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw AppError.badRequest('Invalid layer id');
    await layersService.deleteLayerVersion(id);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// PATCH /api/layers/visibility  (admin only)
// Body: { name: "Taiz front", hidden: true } — hides that layer from the public map (false = show it again)
export async function setLayerHidden(req: Request, res: Response, next: NextFunction) {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) throw AppError.badRequest('Layer name is required');
    if (typeof req.body?.hidden !== 'boolean') throw AppError.badRequest('hidden must be true or false');
    await layersService.setLayerHidden(name, req.body.hidden);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// Layer name, side and date are needed for both upload and save. Throws 400 if they are wrong.
function readLayerFields(body: any): { name: string; sideId: number; date: string } {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (name.length < 1 || name.length > 150) {
    throw AppError.badRequest('Layer name is required (max 150 characters)');
  }

  // Number(): a form upload sends "1" as text, the editor sends 1 as a number
  const sideId = Number(body?.side_id);
  if (!Number.isInteger(sideId) || sideId < 1) {
    throw AppError.badRequest('Choose a side');
  }

  const date = typeof body?.date === 'string' ? body.date : '';
  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime())) {
    throw AppError.badRequest('date must look like 2026-10-24');
  }
  if (parsedDate.getTime() > Date.now() + ONE_DAY_MS) {
    throw AppError.badRequest('date cannot be in the future');
  }

  return { name, sideId, date };
}