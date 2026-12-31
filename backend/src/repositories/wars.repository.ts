import { db } from '../config/db';
import type { PublicEvent } from '../types/events.types';
import type { ActiveWar, DevelopmentInput, SituationInput, War, WarDevelopment, WarInput } from '../types/wars.types';

// Dates come back as 'YYYY-MM-DD' text (not JS dates), so no time zone can move them a day
const WAR_COLUMNS = `w.id, w.slug, w.title, w.title_ar,
  to_char(w.started_on, 'YYYY-MM-DD') AS started_on, to_char(w.ended_on, 'YYYY-MM-DD') AS ended_on,
  w.country_codes::text[] AS country_codes, w.center_lng, w.center_lat, w.zoom,
  w.situation, w.situation_ar, w.situation_updated_at`;

// A development, with the place of its event when that event is confirmed (for "Show on map")
const DEVELOPMENT_COLUMNS = `d.id, d.war_id, d.happened_at, d.headline, d.headline_ar, d.details, d.details_ar, d.major, d.popup_minutes, d.event_id,
  CASE WHEN e.status = 'confirmed' THEN ST_X(e.geom) END AS lng,
  CASE WHEN e.status = 'confirmed' THEN ST_Y(e.geom) END AS lat`;

// ---------- Wars ----------

export async function findBySlug(slug: string): Promise<War | null> {
  const { rows } = await db.query<War>(`SELECT ${WAR_COLUMNS} FROM wars w WHERE w.slug = $1`, [slug]);
  return rows[0] ?? null;
}

export async function findById(id: number): Promise<War | null> {
  const { rows } = await db.query<War>(`SELECT ${WAR_COLUMNS} FROM wars w WHERE w.id = $1`, [id]);
  return rows[0] ?? null;
}

// Every war for the admin: the ones going on first, then the newest
export async function findAll(): Promise<War[]> {
  const { rows } = await db.query<War>(`SELECT ${WAR_COLUMNS} FROM wars w ORDER BY (w.ended_on IS NULL) DESC, w.started_on DESC, w.id DESC`);
  return rows;
}

// The wars going on today (started, not ended), each with its newest Major development still in its popup time (or null)
export async function findActive(timeZone: string): Promise<ActiveWar[]> {
  const { rows } = await db.query<ActiveWar & { p_id: number | null } & Record<string, unknown>>(
    `SELECT w.id, w.slug, w.title, w.title_ar,
            ((now() AT TIME ZONE $1)::date - w.started_on) + 1 AS day,
            p.id AS p_id, p.happened_at AS p_happened_at, p.headline AS p_headline, p.headline_ar AS p_headline_ar,
            p.event_id AS p_event_id, p.lng AS p_lng, p.lat AS p_lat
       FROM wars w
       LEFT JOIN LATERAL (
         SELECT ${DEVELOPMENT_COLUMNS}
           FROM war_developments d
           LEFT JOIN events e ON e.id = d.event_id
          WHERE d.war_id = w.id AND d.major AND d.popup_minutes > 0
            AND d.happened_at <= now() AND d.happened_at > now() - make_interval(mins => d.popup_minutes)
          ORDER BY d.happened_at DESC
          LIMIT 1
       ) p ON true
      WHERE w.ended_on IS NULL AND w.started_on <= (now() AT TIME ZONE $1)::date
      ORDER BY w.started_on DESC, w.id DESC`,
    [timeZone],
  );
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    title_ar: r.title_ar,
    day: r.day,
    popup:
      r.p_id === null
        ? null
        : {
            id: r.p_id,
            happened_at: r.p_happened_at as Date,
            headline: r.p_headline as string,
            headline_ar: r.p_headline_ar as string | null,
            event_id: r.p_event_id as number | null,
            lng: r.p_lng as number | null,
            lat: r.p_lat as number | null,
          },
  }));
}

export async function slugTaken(slug: string, exceptId: number | null): Promise<boolean> {
  const { rows } = await db.query('SELECT 1 FROM wars WHERE slug = $1 AND id <> $2', [slug, exceptId ?? 0]);
  return rows.length > 0;
}

export async function insert(input: WarInput, adminId: number): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO wars (slug, title, title_ar, started_on, ended_on, country_codes, center_lng, center_lat, zoom, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [input.slug, input.title, input.titleAr, input.startedOn, input.endedOn, input.countryCodes, input.centerLng, input.centerLat, input.zoom, adminId],
  );
  return rows[0].id;
}

export async function update(id: number, input: WarInput): Promise<number> {
  const result = await db.query(
    `UPDATE wars SET slug = $1, title = $2, title_ar = $3, started_on = $4, ended_on = $5, country_codes = $6,
            center_lng = $7, center_lat = $8, zoom = $9
      WHERE id = $10`,
    [input.slug, input.title, input.titleAr, input.startedOn, input.endedOn, input.countryCodes, input.centerLng, input.centerLat, input.zoom, id],
  );
  return result.rowCount ?? 0;
}

export async function setSituation(id: number, input: SituationInput, adminId: number): Promise<number> {
  const result = await db.query(
    `UPDATE wars SET situation = $1, situation_ar = $2, situation_updated_at = now(), situation_updated_by = $3 WHERE id = $4`,
    [input.situation, input.situationAr, adminId, id],
  );
  return result.rowCount ?? 0;
}

// Its developments go with it; its events stay on the main map, in no war
export async function deleteById(id: number): Promise<number> {
  const result = await db.query('DELETE FROM wars WHERE id = $1', [id]);
  return result.rowCount ?? 0;
}

// ---------- Numbers for the page ----------

// How many confirmed events each day had (days with none are not in the list)
export async function countEventsByDay(warId: number, timeZone: string): Promise<{ date: string; events: number }[]> {
  const { rows } = await db.query<{ date: string; events: number }>(
    `SELECT to_char((e.occurred_at AT TIME ZONE $2)::date, 'YYYY-MM-DD') AS date, count(*)::int AS events
       FROM events e
      WHERE e.war_id = $1 AND e.status = 'confirmed'
      GROUP BY 1
      ORDER BY 1`,
    [warId, timeZone],
  );
  return rows;
}

// The commonest event types in the 7 days up to `until` (now, or the end of the war's last day)
export async function topTypes(warId: number, until: Date, limit: number): Promise<{ name: string; count: number }[]> {
  const { rows } = await db.query<{ name: string; count: number }>(
    `SELECT t.name, count(*)::int AS count
       FROM events e
       JOIN event_types t ON t.id = e.event_type_id
      WHERE e.war_id = $1 AND e.status = 'confirmed'
        AND e.occurred_at > $2::timestamptz - interval '7 days' AND e.occurred_at <= $2
      GROUP BY t.name
      ORDER BY count DESC, t.name
      LIMIT $3`,
    [warId, until, limit],
  );
  return rows;
}

// ---------- One day ----------

// The confirmed events of one day (in the war's time zone), newest first, like the main map's events
export async function findEventsOfDay(warId: number, date: string, timeZone: string): Promise<PublicEvent[]> {
  const { rows } = await db.query<PublicEvent>(
    `SELECT e.id, e.event_type_id, e.title, e.description, e.occurred_at, e.created_at,
            ST_X(e.geom) AS lng, ST_Y(e.geom) AS lat,
            t.name AS type_name, t.icon, t.color,
            l.name AS location_name, e.country_code,
            e.image_id, e.source, (e.checked_by IS NOT NULL) AS checked
       FROM events e
       JOIN event_types t ON t.id = e.event_type_id
       LEFT JOIN locations l ON l.id = e.location_id
      WHERE e.war_id = $1 AND e.status = 'confirmed'
        AND (e.occurred_at AT TIME ZONE $3)::date = $2::date
      ORDER BY e.occurred_at DESC`,
    [warId, date, timeZone],
  );
  return rows;
}

// The developments of one day and the day before (not ones dated in the future), newest first
export async function findDevelopmentsOfDay(warId: number, date: string, timeZone: string): Promise<WarDevelopment[]> {
  const { rows } = await db.query<WarDevelopment>(
    `SELECT ${DEVELOPMENT_COLUMNS}
       FROM war_developments d
       LEFT JOIN events e ON e.id = d.event_id
      WHERE d.war_id = $1 AND d.happened_at <= now()
        AND (d.happened_at AT TIME ZONE $3)::date BETWEEN $2::date - 1 AND $2::date
      ORDER BY d.happened_at DESC`,
    [warId, date, timeZone],
  );
  return rows;
}

// ---------- Developments (admin) ----------

export async function findRecentDevelopments(warId: number, limit: number): Promise<WarDevelopment[]> {
  const { rows } = await db.query<WarDevelopment>(
    `SELECT ${DEVELOPMENT_COLUMNS}
       FROM war_developments d
       LEFT JOIN events e ON e.id = d.event_id
      WHERE d.war_id = $1
      ORDER BY d.happened_at DESC
      LIMIT $2`,
    [warId, limit],
  );
  return rows;
}

export async function findDevelopment(id: number): Promise<WarDevelopment | null> {
  const { rows } = await db.query<WarDevelopment>(
    `SELECT ${DEVELOPMENT_COLUMNS} FROM war_developments d LEFT JOIN events e ON e.id = d.event_id WHERE d.id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function insertDevelopment(warId: number, input: DevelopmentInput, adminId: number): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO war_developments (war_id, happened_at, headline, headline_ar, details, details_ar, major, popup_minutes, event_id, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [warId, input.happenedAt, input.headline, input.headlineAr, input.details, input.detailsAr, input.major, input.popupMinutes, input.eventId, adminId],
  );
  return rows[0].id;
}

export async function updateDevelopment(id: number, input: DevelopmentInput): Promise<number> {
  const result = await db.query(
    `UPDATE war_developments
        SET happened_at = $1, headline = $2, headline_ar = $3, details = $4, details_ar = $5, major = $6, popup_minutes = $7, event_id = $8,
            updated_at = now()
      WHERE id = $9`,
    [input.happenedAt, input.headline, input.headlineAr, input.details, input.detailsAr, input.major, input.popupMinutes, input.eventId, id],
  );
  return result.rowCount ?? 0;
}

export async function deleteDevelopment(id: number): Promise<number> {
  const result = await db.query('DELETE FROM war_developments WHERE id = $1', [id]);
  return result.rowCount ?? 0;
}

// ---------- Events of a war (admin) ----------

// The war's newest events, any status, for the "Show on the map" list of the development form
export async function findRecentEvents(warId: number, limit: number): Promise<{ id: number; title: string; occurred_at: Date; status: string }[]> {
  const { rows } = await db.query<{ id: number; title: string; occurred_at: Date; status: string }>(
    `SELECT id, title, occurred_at, status FROM events WHERE war_id = $1 ORDER BY occurred_at DESC LIMIT $2`,
    [warId, limit],
  );
  return rows;
}

export async function findEventWar(eventId: number): Promise<{ war_id: number | null } | null> {
  const { rows } = await db.query<{ war_id: number | null }>('SELECT war_id FROM events WHERE id = $1', [eventId]);
  return rows[0] ?? null;
}

// Puts an event in a war, or takes it out (null). Returns how many rows matched (0 = no such event).
export async function setEventWar(eventId: number, warId: number | null): Promise<number> {
  const result = await db.query('UPDATE events SET war_id = $1 WHERE id = $2', [warId, eventId]);
  return result.rowCount ?? 0;
}