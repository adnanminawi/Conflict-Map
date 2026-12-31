import type { NextFunction, Request, Response } from 'express';
import * as warsService from '../services/wars.service';
import type { DevelopmentInput, SituationInput, WarInput } from '../types/wars.types';
import { AppError } from '../utils/AppError';
import { POPUP_CHOICES, POPUP_DEFAULT } from '../config/wars';

// ---------- Public ----------

// GET /api/wars/active — the wars going on, each with its newest Major development of the last hours (popup)
export async function getActiveWars(_req: Request, res: Response, next: NextFunction) {
  try {
    res.set('Cache-Control', 'public, max-age=30');
    res.json(await warsService.getActive());
  } catch (err) {
    next(err);
  }
}

// GET /api/wars/iran — the War Room page
export async function getWarPage(req: Request, res: Response, next: NextFunction) {
  try {
    res.set('Cache-Control', 'public, max-age=60');
    res.json(await warsService.getPage(readSlug(req.params.slug)));
  } catch (err) {
    next(err);
  }
}

// GET /api/wars/iran/day?date=2026-12-31 — one day: events and developments (no date = today)
export async function getWarDay(req: Request, res: Response, next: NextFunction) {
  try {
    const date = req.query.date === undefined ? warsService.today() : readDate(req.query.date, 'date');
    res.set('Cache-Control', `public, max-age=${warsService.isPastDay(date) ? 300 : 60}`);
    res.json(await warsService.getDay(readSlug(req.params.slug), date));
  } catch (err) {
    next(err);
  }
}

// ---------- Admin: wars ----------

// GET /api/wars — every war, also the ended ones
export async function listWars(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await warsService.listWars());
  } catch (err) {
    next(err);
  }
}

// POST /api/wars
export async function createWar(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await warsService.createWar(readWar(req.body), res.locals.adminId));
  } catch (err) {
    next(err);
  }
}

// PUT /api/wars/3 — same body as POST
export async function updateWar(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await warsService.updateWar(readId(req.params.id), readWar(req.body)));
  } catch (err) {
    next(err);
  }
}

// PATCH /api/wars/3/ended — { ended: true } ends it today, { ended: false } makes it go on again
export async function setWarEnded(req: Request, res: Response, next: NextFunction) {
  try {
    if (typeof req.body?.ended !== 'boolean') throw AppError.badRequest('ended must be true or false');
    res.json(await warsService.setEnded(readId(req.params.id), req.body.ended));
  } catch (err) {
    next(err);
  }
}

// PUT /api/wars/3/situation — { situation, situation_ar }
export async function setSituation(req: Request, res: Response, next: NextFunction) {
  try {
    const input: SituationInput = {
      situation: readText(req.body?.situation, 'Situation', 1500),
      situationAr: readText(req.body?.situation_ar, 'Arabic situation', 1500),
    };
    res.json(await warsService.setSituation(readId(req.params.id), input, res.locals.adminId));
  } catch (err) {
    next(err);
  }
}

// DELETE /api/wars/3 — its developments go too; its events stay on the main map
export async function deleteWar(req: Request, res: Response, next: NextFunction) {
  try {
    await warsService.deleteWar(readId(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// ---------- Admin: developments ----------

// GET /api/wars/3/developments — the newest ones, also those dated later today
export async function listDevelopments(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await warsService.listDevelopments(readId(req.params.id)));
  } catch (err) {
    next(err);
  }
}

// POST /api/wars/3/developments
export async function createDevelopment(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await warsService.createDevelopment(readId(req.params.id), readDevelopment(req.body), res.locals.adminId));
  } catch (err) {
    next(err);
  }
}

// PUT /api/wars/developments/12 — same body as POST
export async function updateDevelopment(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await warsService.updateDevelopment(readId(req.params.id), readDevelopment(req.body)));
  } catch (err) {
    next(err);
  }
}

// DELETE /api/wars/developments/12
export async function deleteDevelopment(req: Request, res: Response, next: NextFunction) {
  try {
    await warsService.deleteDevelopment(readId(req.params.id));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// ---------- Admin: events ----------

// GET /api/wars/3/events — the war's newest events, for "Show on the map" in the development form
export async function listWarEvents(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await warsService.listWarEvents(readId(req.params.id)));
  } catch (err) {
    next(err);
  }
}

// PUT /api/wars/event/45 — { war_id: 3 } puts the event in that war, { war_id: null } in none
export async function setEventWar(req: Request, res: Response, next: NextFunction) {
  try {
    const warId = req.body?.war_id === null ? null : readId(req.body?.war_id);
    await warsService.setEventWar(readId(req.params.eventId), warId);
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

function readSlug(value: unknown): string {
  const slug = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 60) throw AppError.notFound('This war does not exist');
  return slug;
}

function readText(value: unknown, field: string, max: number, required = false): string | null {
  const text = typeof value === 'string' ? value.trim() : '';
  if (required && !text) throw AppError.badRequest(`${field} is required`);
  if (text.length > max) throw AppError.badRequest(`${field} is too long (max ${max} characters)`);
  return text || null;
}

// 'YYYY-MM-DD', a real day (not 2026-02-30)
function readDate(value: unknown, field: string): string {
  const text = typeof value === 'string' ? value.trim() : '';
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(text) && new Date(`${text}T00:00:00Z`).toISOString().slice(0, 10) === text;
  if (!ok) throw AppError.badRequest(`${field} must be a date like 2026-12-31`);
  return text;
}

function readNumber(value: unknown, field: string, min: number, max: number): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw AppError.badRequest(`${field} must be from ${min} to ${max}`);
  return n;
}

// Body: { slug, title, title_ar, started_on, ended_on, country_codes, center_lng, center_lat, zoom }
function readWar(body: any): WarInput {
  const slug = typeof body?.slug === 'string' ? body.slug.trim().toLowerCase() : '';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 60) {
    throw AppError.badRequest('The address may only have small letters, numbers and dashes, e.g. iran-2026');
  }
  const startedOn = readDate(body?.started_on, 'Start date');
  const endedOn = body?.ended_on ? readDate(body.ended_on, 'End date') : null;
  if (endedOn && endedOn < startedOn) throw AppError.badRequest('The end date is before the start date');

  const codes = Array.isArray(body?.country_codes) ? body.country_codes : [];
  if (codes.length > 30) throw AppError.badRequest('Up to 30 countries');
  const countryCodes = [...new Set(codes.map((c: unknown) => (typeof c === 'string' ? c.trim().toUpperCase() : '')))] as string[];
  if (countryCodes.some((c) => !/^[A-Z]{2}$/.test(c))) throw AppError.badRequest('Countries must be 2-letter codes, e.g. IR');

  const centerLng = readNumber(body?.center_lng, 'Map longitude', -180, 180);
  const centerLat = readNumber(body?.center_lat, 'Map latitude', -90, 90);
  if ((centerLng === null) !== (centerLat === null)) throw AppError.badRequest('Give both the longitude and the latitude of the map, or neither');
  return {
    slug,
    title: readText(body?.title, 'Title', 150, true)!,
    titleAr: readText(body?.title_ar, 'Arabic title', 150),
    startedOn,
    endedOn,
    countryCodes,
    centerLng,
    centerLat,
    zoom: readNumber(body?.zoom, 'Zoom', 1, 14),
  };
}

// Body: { happened_at, headline, headline_ar, details, details_ar, major, popup_minutes, event_id }
function readDevelopment(body: any): DevelopmentInput {
  const happenedAt = new Date(body?.happened_at);
  if (typeof body?.happened_at !== 'string' || Number.isNaN(happenedAt.getTime())) throw AppError.badRequest('When is required');
  if (happenedAt.getTime() > Date.now() + 60 * 60 * 1000) throw AppError.badRequest('This time is more than an hour from now');
  // How long it pops up: one of the admin's choices (none sent = the default)
  const popupMinutes = body?.popup_minutes === undefined || body?.popup_minutes === null ? POPUP_DEFAULT : Number(body.popup_minutes);
  if (!POPUP_CHOICES.includes(popupMinutes)) throw AppError.badRequest('Choose how long it pops up');
  const eventId = body?.event_id === undefined || body?.event_id === null || body?.event_id === '' ? null : readId(body.event_id);
  return {
    happenedAt,
    headline: readText(body?.headline, 'What happened', 160, true)!,
    headlineAr: readText(body?.headline_ar, 'Arabic headline', 160),
    details: readText(body?.details, 'Details', 4000),
    detailsAr: readText(body?.details_ar, 'Arabic details', 4000),
    major: body?.major === true,
    popupMinutes,
    eventId,
  };
}