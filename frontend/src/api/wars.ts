import { api } from './client'
import type { ActiveWar, DevelopmentInput, War, WarDay, WarDevelopment, WarEventOption, WarInput, WarPageData } from '../types/wars'

// ---------- Public ----------

// The wars going on. Several parts of a page ask (the top bar, the popup): one request serves them all for 30 s.
let activeCache: { at: number; promise: Promise<ActiveWar[]> } | null = null
export function fetchActiveWars(): Promise<ActiveWar[]> {
  if (activeCache && Date.now() - activeCache.at < 30_000) return activeCache.promise
  const promise = api.get<ActiveWar[]>('/wars/active').then((r) => r.data)
  activeCache = { at: Date.now(), promise }
  promise.catch(() => (activeCache = null)) // a failed request is asked again next time
  return promise
}

export async function fetchWarPage(slug: string): Promise<WarPageData> {
  const { data } = await api.get<WarPageData>(`/wars/${encodeURIComponent(slug)}`)
  return data
}

export async function fetchWarDay(slug: string, date: string): Promise<WarDay> {
  const { data } = await api.get<WarDay>(`/wars/${encodeURIComponent(slug)}/day`, { params: { date } })
  return data
}

// ---------- Major popups the visitor closed (kept in the browser) ----------

const DISMISSED_KEY = 'war.dismissedPopups'

export function isPopupDismissed(id: number): boolean {
  try {
    return (JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]') as number[]).includes(id)
  } catch {
    return false // storage blocked (private mode): the popup shows, and closing it hides it for this visit
  }
}

export function dismissPopup(id: number) {
  try {
    const list = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]') as number[]
    localStorage.setItem(DISMISSED_KEY, JSON.stringify([...list.filter((x) => x !== id), id].slice(-50)))
  } catch {
    // nothing to do: see isPopupDismissed
  }
}

// ---------- Admin ----------

export async function fetchWars(): Promise<War[]> {
  const { data } = await api.get<War[]>('/wars')
  return data
}

export async function createWar(input: WarInput): Promise<War> {
  const { data } = await api.post<War>('/wars', input)
  return data
}

export async function updateWar(id: number, input: WarInput): Promise<War> {
  const { data } = await api.put<War>(`/wars/${id}`, input)
  return data
}

export async function setWarEnded(id: number, ended: boolean): Promise<War> {
  const { data } = await api.patch<War>(`/wars/${id}/ended`, { ended })
  return data
}

export async function deleteWar(id: number): Promise<void> {
  await api.delete(`/wars/${id}`)
}

export async function saveSituation(id: number, situation: string, situationAr: string): Promise<War> {
  const { data } = await api.put<War>(`/wars/${id}/situation`, { situation, situation_ar: situationAr })
  return data
}

export async function fetchDevelopments(warId: number): Promise<WarDevelopment[]> {
  const { data } = await api.get<WarDevelopment[]>(`/wars/${warId}/developments`)
  return data
}

export async function createDevelopment(warId: number, input: DevelopmentInput): Promise<WarDevelopment> {
  const { data } = await api.post<WarDevelopment>(`/wars/${warId}/developments`, input)
  return data
}

export async function updateDevelopment(id: number, input: DevelopmentInput): Promise<WarDevelopment> {
  const { data } = await api.put<WarDevelopment>(`/wars/developments/${id}`, input)
  return data
}

export async function deleteDevelopment(id: number): Promise<void> {
  await api.delete(`/wars/developments/${id}`)
}

export async function fetchWarEvents(warId: number): Promise<WarEventOption[]> {
  const { data } = await api.get<WarEventOption[]>(`/wars/${warId}/events`)
  return data
}

// The event editor's "War Room" choice (null = in no war)
export async function setEventWar(eventId: number, warId: number | null): Promise<void> {
  await api.put(`/wars/event/${eventId}`, { war_id: warId })
}