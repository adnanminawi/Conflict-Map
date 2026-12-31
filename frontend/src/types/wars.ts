// The War Room: a special page for one war (/war/<slug>)
import type { MapEvent } from './events'

export interface War {
  id: number
  slug: string
  title: string
  title_ar: string | null
  started_on: string // 'YYYY-MM-DD', day 1
  ended_on: string | null // null = still going
  country_codes: string[]
  center_lng: number | null
  center_lat: number | null
  zoom: number | null
  situation: string | null
  situation_ar: string | null
  situation_updated_at: string | null
}

export interface WarDevelopment {
  id: number
  war_id: number
  happened_at: string
  headline: string
  headline_ar: string | null
  details: string | null
  details_ar: string | null
  major: boolean
  popup_minutes: number // how long it pops up on the maps after it happened (0 = never)
  event_id: number | null
  lng: number | null // the linked event's place, for "Show on map"
  lat: number | null
}

// What the admin's development form sends
export interface DevelopmentInput {
  happened_at: string
  headline: string
  headline_ar: string
  details: string
  details_ar: string
  major: boolean
  popup_minutes: number
  event_id: number | null
}

// What the admin's war form sends
export interface WarInput {
  slug: string
  title: string
  title_ar: string
  started_on: string
  ended_on: string | null
  country_codes: string[]
  center_lng: number | null
  center_lat: number | null
  zoom: number | null
}

// A war going on, for the War Room button and the Major popup on the maps
export interface ActiveWar {
  id: number
  slug: string
  title: string
  title_ar: string | null
  day: number
  popup: Pick<WarDevelopment, 'id' | 'happened_at' | 'headline' | 'headline_ar' | 'event_id' | 'lng' | 'lat'> | null
}

// GET /api/wars/<slug>
export interface WarPageData {
  war: War & { active: boolean; day: number; last_day: string; time_zone: string }
  days: { date: string; events: number }[]
  stats: { last_day_events: number; by_type: { name: string; count: number }[] }
}

// GET /api/wars/<slug>/day?date=
export interface WarDay {
  date: string
  events: MapEvent[]
  developments: WarDevelopment[]
}

// The war's events in the admin's "Show on the map" list
export interface WarEventOption {
  id: number
  title: string
  occurred_at: string
  status: string
}