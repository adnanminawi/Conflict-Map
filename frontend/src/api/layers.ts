import { api } from './client'
import type { MapLayer, TimelineDate, TimelineVersion } from '../types'

// Frontlines and areas for the public map (newest version of each layer)
export async function fetchLayers(): Promise<MapLayer[]> {
  const { data } = await api.get<MapLayer[]>('/layers')
  return data
}

// ---------- The timeline (‹ date ›) ----------

// The dates on which a layer changed (the ‹ › arrows jump between them)
export async function fetchTimelineDates(): Promise<TimelineDate[]> {
  const { data } = await api.get<TimelineDate[]>('/layers/dates')
  return data
}

// The frontlines as they were on a date: which version of each layer was showing, then the shapes of each.
// A version's shapes never change for the same id + stamp, so they are kept here (no new request while
// the page is open) and in the browser for a year (the backend says so): going back to a date costs nothing.
const versions = new Map<string, Promise<MapLayer>>() // "12:1734567890" → its shapes

function fetchLayerVersion(v: TimelineVersion): Promise<MapLayer> {
  const key = `${v.id}:${v.stamp}`
  let version = versions.get(key)
  if (!version) {
    version = api.get<MapLayer>(`/layers/version/${v.id}`, { params: { v: v.stamp } }).then((r) => r.data)
    version.catch(() => versions.delete(key)) // a failed download is tried again next time
    versions.set(key, version)
  }
  return version
}

export async function fetchLayersAt(date: string): Promise<MapLayer[]> {
  const { data } = await api.get<TimelineVersion[]>('/layers/at', { params: { date } })
  return Promise.all(data.map(fetchLayerVersion)) // the versions download at the same time
}
