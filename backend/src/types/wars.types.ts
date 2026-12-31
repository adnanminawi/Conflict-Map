import type { PublicEvent } from './events.types';

// One war, as the database gives it (dates as 'YYYY-MM-DD')
export interface War {
  id: number;
  slug: string;
  title: string;
  title_ar: string | null;
  started_on: string;
  ended_on: string | null; // null = still going
  country_codes: string[];
  center_lng: number | null;
  center_lat: number | null;
  zoom: number | null;
  situation: string | null;
  situation_ar: string | null;
  situation_updated_at: Date | null;
}

// What the admin's war form sends
export interface WarInput {
  slug: string;
  title: string;
  titleAr: string | null;
  startedOn: string;
  endedOn: string | null;
  countryCodes: string[];
  centerLng: number | null;
  centerLat: number | null;
  zoom: number | null;
}

export interface SituationInput {
  situation: string | null;
  situationAr: string | null;
}

// One key development
export interface WarDevelopment {
  id: number;
  war_id: number;
  happened_at: Date;
  headline: string;
  headline_ar: string | null;
  details: string | null;
  details_ar: string | null;
  major: boolean;
  popup_minutes: number; // how long it pops up on the maps after it happened (0 = never)
  event_id: number | null;
  lng: number | null; // the linked event's place, for "Show on map" (null = no event, or not confirmed)
  lat: number | null;
}

export interface DevelopmentInput {
  happenedAt: Date;
  headline: string;
  headlineAr: string | null;
  details: string | null;
  detailsAr: string | null;
  major: boolean;
  popupMinutes: number;
  eventId: number | null;
}

// An active war for the site's top bars, with its newest Major development of the last hours (for the popup)
export interface ActiveWar {
  id: number;
  slug: string;
  title: string;
  title_ar: string | null;
  day: number;
  popup: Pick<WarDevelopment, 'id' | 'happened_at' | 'headline' | 'headline_ar' | 'event_id' | 'lng' | 'lat'> | null;
}

// The War Room page
export interface WarPage {
  war: War & { active: boolean; day: number; last_day: string; time_zone: string };
  days: { date: string; events: number }[]; // every day from day 1 to the last day, oldest first
  stats: {
    last_day_events: number; // events on the last day (today, while it goes on)
    by_type: { name: string; count: number }[]; // the 3 commonest event types of the last 7 days
  };
}

// One day of the War Room: its events on the map, and the developments of that day and the day before
export interface WarDay {
  date: string;
  events: PublicEvent[];
  developments: WarDevelopment[];
}