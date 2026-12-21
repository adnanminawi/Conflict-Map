// Calls for the ad units (the Ads tab of the admin, and the ad boxes of the site)
import { api } from './client'
import type { AdUnit, AdUnitInput, PublicAdUnit } from '../types'

// ---------- Visitors ----------

let enabled: Promise<PublicAdUnit[]> | null = null

// The enabled units, asked once per page load (every ad box shares the answer).
// A failure gives no ads, never a broken page.
export function fetchEnabledAds(): Promise<PublicAdUnit[]> {
  enabled ??= api
    .get<PublicAdUnit[]>('/ads')
    .then((r) => (Array.isArray(r.data) ? r.data : []))
    .catch(() => [])
  return enabled
}

// ---------- Admin ----------

export async function fetchAdminAds(): Promise<AdUnit[]> {
  const { data } = await api.get<AdUnit[]>('/ads/admin')
  return data
}

export async function createAd(input: AdUnitInput): Promise<AdUnit> {
  const { data } = await api.post<AdUnit>('/ads', input)
  return data
}

export async function updateAd(id: number, input: AdUnitInput): Promise<AdUnit> {
  const { data } = await api.put<AdUnit>(`/ads/${id}`, input)
  return data
}

export async function setAdEnabled(id: number, on: boolean): Promise<AdUnit> {
  const { data } = await api.patch<AdUnit>(`/ads/${id}/enabled`, { enabled: on })
  return data
}

export async function deleteAd(id: number): Promise<void> {
  await api.delete(`/ads/${id}`)
}
