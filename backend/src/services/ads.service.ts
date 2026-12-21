import * as adsRepository from '../repositories/ads.repository';
import type { AdUnitInput } from '../types/ads.types';
import { AppError } from '../utils/AppError';

// ---------- Visitors ----------

// Read on every page view, so kept in memory for a minute. Saving in the admin empties it at once.
const CACHE_MS = 60_000;
let cache: { at: number; units: Awaited<ReturnType<typeof adsRepository.findEnabled>> } | null = null;

export async function getEnabledUnits() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.units;
  const units = await adsRepository.findEnabled();
  cache = { at: Date.now(), units };
  return units;
}

// ---------- Admin ----------

export async function getAllUnits() {
  return adsRepository.findAll();
}

export async function createUnit(input: AdUnitInput, adminId: number) {
  const id = await adsRepository.insert(input, adminId);
  cache = null;
  return adsRepository.findById(id);
}

export async function updateUnit(id: number, input: AdUnitInput) {
  if (!(await adsRepository.update(id, input))) throw AppError.notFound('Ad unit not found');
  cache = null;
  return adsRepository.findById(id);
}

export async function setUnitEnabled(id: number, enabled: boolean) {
  if (!(await adsRepository.setEnabled(id, enabled))) throw AppError.notFound('Ad unit not found');
  cache = null;
  return adsRepository.findById(id);
}

export async function deleteUnit(id: number) {
  if ((await adsRepository.deleteById(id)) === 0) throw AppError.notFound('Ad unit not found');
  cache = null;
}
