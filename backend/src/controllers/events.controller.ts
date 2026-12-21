import type { Request, Response, NextFunction } from 'express';
import * as eventsService from '../services/events.service';
import { readTimelineDate } from '../services/layers.service';
import type { CreateEventInput, EventCardInput, EventStatus } from '../types/events.types';
import { AppError } from '../utils/AppError';

const STATUSES: EventStatus[] = ['unverified', 'confirmed', 'false'];
const FIVE_MIN_MS = 5 * 60 * 1000;

// GET /api/events — confirmed events from the last 7 days
// GET /api/events?date=2025-03-12 — the timeline: the 7 days up to that date (kept 5 minutes by browsers)
export async function getEvents(req: Request, res: Response, next: NextFunction) {
  try {
    if (req.query.date !== undefined) {
      const date = readTimelineDate(req.query.date);
      if (!date) throw AppError.badRequest('date must be a real date like 2025-03-12');
      res.set('Cache-Control', 'public, max-age=300').json(await eventsService.getPublicEventsOn(date, 7));
      return;
    }
    const events = await eventsService.getPublicEvents(7);
    res.json(events);
  } catch (err) {
    next(err);
  }
}

// GET /api/events/types — list of event types (for the admin form)
export async function getEventTypes(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await eventsService.getEventTypes());
  } catch (err) {
    next(err);
  }
}

// POST /api/events — create an event (admin only; requireAdmin sets res.locals.adminId)
export async function createEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const input = readCreateEventBody(req.body);
    const result = await eventsService.createEvent(input, res.locals.adminId);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

// PUT /api/events/:id — change an event (admin only). Same body as creating one; the status is not changed here,
// and without location_id the target base stays as it is.
export async function updateEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) throw AppError.badRequest('Invalid event id');
    const { status: _ignored, ...input } = readCreateEventBody(req.body);
    // No location_id in the body (the map editor) → keep the event's target base as it is
    const keepTarget = req.body.location_id === undefined;
    await eventsService.updateEvent(id, input, keepTarget);
    res.json({ id });
  } catch (err) {
    next(err);
  }
}

// PUT /api/events/:id/card  { title, description, image_id, source }  (admin only)
// The card visitors see when they click the event. Saving it marks the event "checked".
export async function updateEventCard(req: Request, res: Response, next: NextFunction) {
  try {
    const id = readId(req.params.id);
    const input = readCardBody(req.body);
    await eventsService.updateEventCard(id, input, res.locals.adminId);
    res.json({ id });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/events/:id/card  (admin only) → { title, description } it has now
export async function deleteEventCard(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await eventsService.deleteEventCard(readId(req.params.id)));
  } catch (err) {
    next(err);
  }
}

// GET /api/events/admin?status=unverified  (admin only; no status = all)
export async function getAdminEvents(req: Request, res: Response, next: NextFunction) {
  try {
    const status = req.query.status as EventStatus | undefined;
    if (status && !STATUSES.includes(status)) {
      throw AppError.badRequest(`status must be one of: ${STATUSES.join(', ')}`);
    }
    res.json(await eventsService.getAdminEvents(status));
  } catch (err) {
    next(err);
  }
}

// PATCH /api/events/:id/status  { status }  (admin only)
export async function updateEventStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const id = readId(req.params.id);
    const status = req.body?.status;
    if (!STATUSES.includes(status)) {
      throw AppError.badRequest(`status must be one of: ${STATUSES.join(', ')}`);
    }
    await eventsService.setEventStatus(id, status);
    res.json({ id, status });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/events/:id  (admin only)
export async function deleteEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const id = readId(req.params.id);
    await eventsService.deleteEvent(id);
    res.status(204).end(); // 204 = done, nothing to send back
  } catch (err) {
    next(err);
  }
}

// The :id from the URL must be a positive whole number
function readId(value: string): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id < 1) throw AppError.badRequest('Invalid event id');
  return id;
}

// Checks the request body and returns clean, typed data. Throws 400 on bad input.
function readCreateEventBody(body: any): CreateEventInput {
  if (!body || typeof body !== 'object') throw AppError.badRequest('Body must be JSON');

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (title.length < 1 || title.length > 200) {
    throw AppError.badRequest('title is required (max 200 characters)');
  }

  const description =
    typeof body.description === 'string' && body.description.trim() !== ''
      ? body.description.trim()
      : null;

  const eventTypeId = Number(body.event_type_id);
  if (!Number.isInteger(eventTypeId) || eventTypeId < 1) {
    throw AppError.badRequest('event_type_id must be a positive whole number');
  }

  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (body.lat == null || !Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw AppError.badRequest('lat must be a number between -90 and 90');
  }
  if (body.lng == null || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw AppError.badRequest('lng must be a number between -180 and 180');
  }

  const occurredAt = new Date(body.occurred_at);
  if (!body.occurred_at || Number.isNaN(occurredAt.getTime())) {
    throw AppError.badRequest('occurred_at must be a valid date, e.g. 2026-10-25T03:12:00Z');
  }
  if (occurredAt.getTime() > Date.now() + FIVE_MIN_MS) {
    throw AppError.badRequest('occurred_at cannot be in the future');
  }

  let locationId: number | null = null;
  if (body.location_id != null) {
    locationId = Number(body.location_id);
    if (!Number.isInteger(locationId) || locationId < 1) {
      throw AppError.badRequest('location_id must be a positive whole number');
    }
  }

  const countryCode = typeof body.country_code === 'string' ? body.country_code.trim().toUpperCase() : '';
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    throw AppError.badRequest('country_code must be a 2-letter code, e.g. IR');
  }

  const status: EventStatus = body.status ?? 'unverified';
  if (!STATUSES.includes(status)) {
    throw AppError.badRequest(`status must be one of: ${STATUSES.join(', ')}`);
  }

  return {
    event_type_id: eventTypeId,
    title,
    description,
    occurred_at: occurredAt,
    lat,
    lng,
    location_id: locationId,
    country_code: countryCode,
    status,
  };
}

// Checks the card form's body. Throws 400 on bad input.
function readCardBody(body: any): EventCardInput {
  if (!body || typeof body !== 'object') throw AppError.badRequest('Body must be JSON');

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (title.length < 1 || title.length > 200) throw AppError.badRequest('title is required (max 200 characters)');

  const description = typeof body.description === 'string' && body.description.trim() !== '' ? body.description.trim() : null;
  if (description !== null && description.length > 4000) throw AppError.badRequest('description: max 4000 characters');

  let imageId: number | null = null;
  if (body.image_id != null) {
    imageId = Number(body.image_id);
    if (!Number.isInteger(imageId) || imageId < 1) throw AppError.badRequest('image_id must be a positive whole number');
  }

  const source = typeof body.source === 'string' && body.source.trim() !== '' ? body.source.trim() : null;
  if (source !== null && source.length > 500) throw AppError.badRequest('source: max 500 characters');

  return { title, description, image_id: imageId, source };
}