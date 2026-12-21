import type { NextFunction, Request, Response } from 'express';
import * as adsService from '../services/ads.service';
import {
  AD_DEVICES,
  AD_FORMATS,
  AD_ZONES,
  GLOBAL_FORMATS,
  type AdDevice,
  type AdFormat,
  type AdUnitInput,
  type AdZone,
} from '../types/ads.types';
import { AppError } from '../utils/AppError';

// ---------- Visitors ----------

// GET /api/ads — the enabled ad units (the site puts each one in its zone)
export async function getEnabledUnits(_req: Request, res: Response, next: NextFunction) {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    res.json(await adsService.getEnabledUnits());
  } catch (err) {
    next(err);
  }
}

// ---------- Admin ----------

// GET /api/ads/admin — every unit, switched off ones too
export async function getAllUnits(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await adsService.getAllUnits());
  } catch (err) {
    next(err);
  }
}

// POST /api/ads
export async function createUnit(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await adsService.createUnit(readUnit(req.body), res.locals.adminId));
  } catch (err) {
    next(err);
  }
}

// PUT /api/ads/12 — same body as POST
export async function updateUnit(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await adsService.updateUnit(readId(req.params.id), readUnit(req.body)));
  } catch (err) {
    next(err);
  }
}

// PATCH /api/ads/12/enabled — { enabled: true | false }
export async function setUnitEnabled(req: Request, res: Response, next: NextFunction) {
  try {
    if (typeof req.body?.enabled !== 'boolean') throw AppError.badRequest('enabled must be true or false');
    res.json(await adsService.setUnitEnabled(readId(req.params.id), req.body.enabled));
  } catch (err) {
    next(err);
  }
}

// DELETE /api/ads/12
export async function deleteUnit(req: Request, res: Response, next: NextFunction) {
  try {
    await adsService.deleteUnit(readId(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// ---------- Checking what was sent ----------

function readId(value: unknown): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw AppError.badRequest('Invalid id');
  return id;
}

function readText(value: unknown, field: string, maxLength: number, required: boolean): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (required && text === '') throw AppError.badRequest(`${field} is required`);
  if (text.length > maxLength) throw AppError.badRequest(`${field} is too long (max ${maxLength} characters)`);
  return text;
}

function readSize(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 2000) throw AppError.badRequest(`${field} must be a whole number from 1 to 2000`);
  return n;
}

function oneOf<T extends string>(value: unknown, list: readonly T[], field: string): T {
  if (!list.includes(value as T)) throw AppError.badRequest(`${field} must be one of ${list.join(', ')}`);
  return value as T;
}

// Body: { name, format, zone, device, code, link_text, width, height, network_id, enabled, sort_order }
function readUnit(body: any): AdUnitInput {
  const format = oneOf<AdFormat>(body?.format, AD_FORMATS, 'format');
  const zone = oneOf<AdZone>(body?.zone, AD_ZONES, 'zone');
  const device = oneOf<AdDevice>(body?.device ?? 'all', AD_DEVICES, 'device');

  // Pop-unders and social bars cover the whole page: they can't sit in a box
  if (GLOBAL_FORMATS.includes(format) && zone !== 'site_global') {
    throw AppError.badRequest('Pop-unders and social bars run on the whole site: choose the zone "Whole site"');
  }
  // Banners, native banners and smartlinks are shown in a box: they need a zone with one
  if ((format === 'banner' || format === 'native' || format === 'smartlink') && zone === 'site_global') {
    throw AppError.badRequest('This format is shown in a box: choose a zone with a box (side panel, map, article)');
  }

  const code = readText(body?.code, format === 'smartlink' ? 'Link' : 'Code', 20000, true);
  if (format === 'smartlink' && !/^https?:\/\/\S+$/i.test(code)) {
    throw AppError.badRequest('The smartlink must be a web address starting with https://');
  }

  const sortOrder = body?.sort_order === undefined || body?.sort_order === '' ? 0 : Number(body.sort_order);
  if (!Number.isInteger(sortOrder) || sortOrder < -1000 || sortOrder > 1000) throw AppError.badRequest('Order must be a whole number from -1000 to 1000');

  const linkText = readText(body?.link_text, 'Link text', 100, false);
  const networkId = readText(body?.network_id, 'Network id', 40, false);

  return {
    name: readText(body?.name, 'Name', 100, true),
    format,
    zone,
    device,
    code,
    linkText: format === 'smartlink' ? linkText || null : null,
    width: readSize(body?.width, 'Width'),
    height: readSize(body?.height, 'Height'),
    networkId: networkId || null,
    enabled: body?.enabled !== false,
    sortOrder,
  };
}
