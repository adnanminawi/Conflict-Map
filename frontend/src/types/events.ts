// Events on the map: strikes, clashes… (GET /api/events) and the admin's event forms.

// Same shape as GET /api/events returns.
export interface MapEvent {
  id: number
  event_type_id: number
  title: string
  description: string | null
  occurred_at: string // JSON turns dates into ISO strings
  created_at: string
  lng: number
  lat: number
  type_name: string
  icon: string
  color: string | null
  location_name: string | null
  country_code: string | null // "IR", "IL"… null = not set (old events)
  image_id: number | null // the photo on its card: imageUrl(id) (null = no photo)
  source: string | null // a link or a name, e.g. "US Navy"
  checked: boolean // an admin checked it and wrote its card
}

// Event types for the admin form's dropdown (GET /api/events/types).
export interface EventType {
  id: number
  name: string
  color: string | null // the pin color on the map
}

export type EventStatus = 'unverified' | 'confirmed' | 'false'

export interface NewEvent {
  title: string
  description: string
  event_type_id: number
  lat: number
  lng: number
  country_code: string // 2 letters, e.g. "IR"
  occurred_at: string // ISO date in UTC
  status: EventStatus
}

// One event in the admin list (GET /api/events/admin) — includes unverified and false ones.
export interface AdminEvent {
  id: number
  title: string
  occurred_at: string
  status: EventStatus
  type_name: string
  type_color: string | null
  country_code: string | null // null = old events with no country
  lng: number
  lat: number
  created_by_username: string
  description: string | null // its card, for the "Card" form
  image_id: number | null
  source: string | null
  checked: boolean
  war_id?: number | null // the War Room it belongs to (null = none)
}

// What the admin's "Card" form sends (PUT /api/events/:id/card). Saving it marks the event "checked".
export interface EventCardInput {
  title: string
  description: string | null
  image_id: number | null
  source: string | null
  
}