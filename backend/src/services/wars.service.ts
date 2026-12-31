import * as warsRepository from '../repositories/wars.repository';
import * as countriesRepository from '../repositories/countries.repository';
import { ADMIN_DEVELOPMENTS_LIMIT, WAR_TIME_ZONE } from '../config/wars';
import type { DevelopmentInput, SituationInput, War, WarDay, WarInput, WarPage } from '../types/wars.types';
import { AppError } from '../utils/AppError';

const MAX_DAYS = 2000; // the day strip stops here (more than 5 years)
const TOP_TYPES = 3;

// ---------- Dates ----------

// Today's date in the war's time zone, e.g. '2026-12-31'
export function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
const addDays = (date: string, n: number) => new Date(toUtc(date) + n * 86_400_000).toISOString().slice(0, 10);

// The war's last day: today while it goes on (never before day 1), or the day it ended
function lastDayOf(war: War, today: string): string {
  const last = war.ended_on ?? today;
  return last < war.started_on ? war.started_on : last;
}

// ---------- Public ----------

// The wars going on, for the War Room button and the Major popup on the maps
export async function getActive() {
  return warsRepository.findActive(WAR_TIME_ZONE);
}

// The War Room page: the war, its day number, events per day and a few numbers
export async function getPage(slug: string): Promise<WarPage> {
  const war = await warsRepository.findBySlug(slug);
  if (!war) throw AppError.notFound('This war does not exist');
  const lastDay = lastDayOf(war, todayIn(WAR_TIME_ZONE));
  const day = daysBetween(war.started_on, lastDay) + 1;

  // Every day from day 1, with 0 for the days without events
  const counts = new Map((await warsRepository.countEventsByDay(war.id, WAR_TIME_ZONE)).map((d) => [d.date, d.events]));
  const first = day > MAX_DAYS ? addDays(lastDay, -(MAX_DAYS - 1)) : war.started_on;
  const days: WarPage['days'] = [];
  for (let date = first; date <= lastDay; date = addDays(date, 1)) days.push({ date, events: counts.get(date) ?? 0 });

  // "Last 7 days" ends now, or at the end of the last day for a war that is over
  const until = war.ended_on ? new Date(`${war.ended_on}T23:59:59Z`) : new Date();
  return {
    war: { ...war, active: war.ended_on === null, day, last_day: lastDay, time_zone: WAR_TIME_ZONE },
    days,
    stats: {
      last_day_events: counts.get(lastDay) ?? 0,
      by_type: await warsRepository.topTypes(war.id, until, TOP_TYPES),
    },
  };
}

// One day of the page: its events on the map, and the developments of that day and the day before
export async function getDay(slug: string, date: string): Promise<WarDay> {
  const war = await warsRepository.findBySlug(slug);
  if (!war) throw AppError.notFound('This war does not exist');
  const [events, developments] = await Promise.all([
    warsRepository.findEventsOfDay(war.id, date, WAR_TIME_ZONE),
    warsRepository.findDevelopmentsOfDay(war.id, date, WAR_TIME_ZONE),
  ]);
  return { date, events, developments };
}

// True for a day before today: it rarely changes anymore, so browsers may keep it longer
export function isPastDay(date: string): boolean {
  return date < todayIn(WAR_TIME_ZONE);
}

export function today(): string {
  return todayIn(WAR_TIME_ZONE);
}

// ---------- Admin: wars ----------

export async function listWars() {
  return warsRepository.findAll();
}

export async function createWar(input: WarInput, adminId: number) {
  await checkWar(input, null);
  const id = await warsRepository.insert(input, adminId);
  return warsRepository.findById(id);
}

export async function updateWar(id: number, input: WarInput) {
  if (!(await warsRepository.findById(id))) throw AppError.notFound('War not found');
  await checkWar(input, id);
  await warsRepository.update(id, input);
  return warsRepository.findById(id);
}

// "End this war" (ended = true: it ends today) or "It is going on again" (false)
export async function setEnded(id: number, ended: boolean) {
  const war = await warsRepository.findById(id);
  if (!war) throw AppError.notFound('War not found');
  const endedOn = ended ? lastDayOf({ ...war, ended_on: null }, todayIn(WAR_TIME_ZONE)) : null;
  await warsRepository.update(id, {
    slug: war.slug,
    title: war.title,
    titleAr: war.title_ar,
    startedOn: war.started_on,
    endedOn,
    countryCodes: war.country_codes,
    centerLng: war.center_lng,
    centerLat: war.center_lat,
    zoom: war.zoom,
  });
  return warsRepository.findById(id);
}

export async function setSituation(id: number, input: SituationInput, adminId: number) {
  if (!(await warsRepository.setSituation(id, input, adminId))) throw AppError.notFound('War not found');
  return warsRepository.findById(id);
}

export async function deleteWar(id: number) {
  if (!(await warsRepository.deleteById(id))) throw AppError.notFound('War not found');
}

// The address must be free; every country must exist
async function checkWar(input: WarInput, id: number | null) {
  if (await warsRepository.slugTaken(input.slug, id)) throw AppError.conflict(`Another war already uses the address /war/${input.slug}`);
  for (const code of input.countryCodes) {
    if (!(await countriesRepository.exists(code))) throw AppError.badRequest(`Unknown country: ${code}`);
  }
}

// ---------- Admin: developments ----------

export async function listDevelopments(warId: number) {
  if (!(await warsRepository.findById(warId))) throw AppError.notFound('War not found');
  return warsRepository.findRecentDevelopments(warId, ADMIN_DEVELOPMENTS_LIMIT);
}

export async function createDevelopment(warId: number, input: DevelopmentInput, adminId: number) {
  if (!(await warsRepository.findById(warId))) throw AppError.notFound('War not found');
  await checkEvent(warId, input.eventId);
  const id = await warsRepository.insertDevelopment(warId, input, adminId);
  return warsRepository.findDevelopment(id);
}

export async function updateDevelopment(id: number, input: DevelopmentInput) {
  const before = await warsRepository.findDevelopment(id);
  if (!before) throw AppError.notFound('Development not found');
  await checkEvent(before.war_id, input.eventId);
  await warsRepository.updateDevelopment(id, input);
  return warsRepository.findDevelopment(id);
}

export async function deleteDevelopment(id: number) {
  if (!(await warsRepository.deleteDevelopment(id))) throw AppError.notFound('Development not found');
}

// "Show on the map" may only point at an event of the same war
async function checkEvent(warId: number, eventId: number | null) {
  if (eventId === null) return;
  const event = await warsRepository.findEventWar(eventId);
  if (!event) throw AppError.badRequest('That event does not exist anymore');
  if (event.war_id !== warId) throw AppError.badRequest('That event is not part of this war');
}

// ---------- Admin: events ----------

export async function listWarEvents(warId: number) {
  if (!(await warsRepository.findById(warId))) throw AppError.notFound('War not found');
  return warsRepository.findRecentEvents(warId, 100);
}

// The event editor's "War Room" choice: put the event in a war, or in none (null)
export async function setEventWar(eventId: number, warId: number | null) {
  if (warId !== null && !(await warsRepository.findById(warId))) throw AppError.badRequest('That war does not exist');
  if (!(await warsRepository.setEventWar(eventId, warId))) throw AppError.notFound('Event not found');
}