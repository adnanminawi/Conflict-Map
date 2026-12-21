import * as eventsRepository from '../repositories/events.repository';
import { SEA_FIRE_TEXT, SEA_FIRE_TITLE } from './seaFires.service';
import { checkCountry } from './countries.service';
import type { CreateEventInput, EventCardInput, EventStatus } from '../types/events.types';
import { AppError } from '../utils/AppError';
import { FOREIGN_KEY_VIOLATION } from '../config/db';

const DAY_MS = 24 * 60 * 60 * 1000;

// Public map: confirmed events from the last `days` days.
export async function getPublicEvents(days: number) {
  const since = new Date(Date.now() - days * DAY_MS);
  return eventsRepository.findConfirmedSince(since);
}

// Admin form: list of event types
export async function getEventTypes() {
  return eventsRepository.findTypes();
}

// Admin: create an event.
export async function createEvent(input: CreateEventInput, adminId: number) {
  await checkCountry(input.country_code);
  try {
    const id = await eventsRepository.insert(input, adminId);
    return { id };
  } catch (err: any) {
    throw linkError(err);
  }
}

// Admin: change one event (moved on the map, other type, new title…). Its status stays as it is.
export async function updateEvent(id: number, input: Omit<CreateEventInput, 'status'>, keepTarget: boolean) {
  await checkCountry(input.country_code);
  let changed: number;
  try {
    changed = await eventsRepository.update(id, input, keepTarget);
  } catch (err: any) {
    throw linkError(err);
  }
  if (changed === 0) throw AppError.notFound('Event not found');
}

// Admin: write the card of one event (title, text, photo, source). It becomes "checked".
export async function updateEventCard(id: number, input: EventCardInput, adminId: number) {
  let changed: number;
  try {
    changed = await eventsRepository.updateCard(id, input, adminId);
  } catch (err: any) {
    throw linkError(err);
  }
  if (changed === 0) throw AppError.notFound('Event not found');
}

// Admin: delete the card of one event (photo, source, "checked").
// A satellite fire gets its satellite title and text back (the same ones seaFires.service.ts gives it). It is "not checked" again,
// so if it is older than a day, the next satellite check removes it like any other old fire.
export async function deleteEventCard(id: number) {
  const now = await eventsRepository.clearCard(id, SEA_FIRE_TITLE, SEA_FIRE_TEXT);
  if (!now) throw AppError.notFound('Event not found');
  return now;
}

// A wrong id in a link (type, target, admin) → a clear 400 instead of a database error
function linkError(err: any) {
  if (err?.code === FOREIGN_KEY_VIOLATION) {
    const constraint: string = err.constraint ?? ''; // Postgres names the broken link, e.g. "fk_events_type"
    if (constraint === 'fk_events_type') return AppError.badRequest('event_type_id does not exist');
    if (constraint === 'fk_events_location') return AppError.badRequest('location_id does not exist');
    if (constraint === 'fk_events_created_by') return AppError.badRequest('admin does not exist');
    if (constraint === 'fk_events_image') return AppError.badRequest('image_id does not exist: upload the photo again');
    return AppError.badRequest('A linked record does not exist');
  }
  return err;
}

// The timeline: the events the map showed on that date = the `days` days up to the end of that day (UTC)
export async function getPublicEventsOn(date: string, days: number) {
  const until = new Date(`${date}T00:00:00Z`);
  until.setUTCDate(until.getUTCDate() + 1); // the end of that day
  const since = new Date(until.getTime() - days * 24 * 60 * 60 * 1000);
  return eventsRepository.findConfirmedSince(since, until);
}

// Admin: list of recent events, optionally filtered by status
export async function getAdminEvents(status?: EventStatus) {
  return eventsRepository.findRecentForAdmin(status);
}

// Admin: confirm / mark false / back to unverified
export async function setEventStatus(id: number, status: EventStatus) {
  const changed = await eventsRepository.updateStatus(id, status);
  if (changed === 0) throw AppError.notFound('Event not found');
}

// Admin: delete an event
export async function deleteEvent(id: number) {
  const deleted = await eventsRepository.deleteById(id);
  if (deleted === 0) throw AppError.notFound('Event not found');
}