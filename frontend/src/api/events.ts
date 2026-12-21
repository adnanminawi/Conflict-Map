import { api } from './client'
import type { MapEvent } from '../types'

// The last 7 days. With a date (the timeline): the 7 days up to that date.
export async function fetchEvents(date?: string): Promise<MapEvent[]> {
  const { data } = await api.get<MapEvent[]>('/events', { params: date ? { date } : undefined })
  return data
}