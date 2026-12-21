import * as layersRepository from '../repositories/layers.repository';
import * as sidesRepository from '../repositories/sides.repository';
import type { ImportLayerInput, SaveLayerInput, SaveLayerResult } from '../types/layers.types';
import { AppError } from '../utils/AppError';
import { createHash } from 'node:crypto';
import { db } from '../config/db';
import { readKmlShapes } from '../utils/kml';
import { fileIcons } from './fileIcons.service';
import { cleanShapes, type CleanShapes } from '../utils/shapes';

// ---------- The public map's layers, kept in memory ----------
// Every visitor gets the same layers, so they are read from the database ONCE and kept here as JSON text,
// with its ETag (a fingerprint of the text: the browser sends it back to ask "did it change?").
// clearLayersCache() empties it whenever an admin changes a layer, so the next visitor gets the new version.
// We keep the Promise (not the result): if 50 visitors arrive at once, they all wait for the same one read.
interface LayersCache {
  json: string;
  etag: string;
}
let cache: Promise<LayersCache> | null = null;

async function buildCache(): Promise<LayersCache> {
  const json = JSON.stringify(await layersRepository.findLatest()); // public map: without the hidden layers
  const etag = `"${createHash('sha1').update(json).digest('base64')}"`;
  return { json, etag };
}

export function getLatestLayersCached(): Promise<LayersCache> {
  if (cache === null) {
    const building = buildCache();
    cache = building;
    // A failed read is not kept: the next visitor tries the database again
    building.catch(() => {
      if (cache === building) cache = null;
    });
  }
  return cache;
}

// Called after every change to a layer (save, import, delete, hide / show)
export function clearLayersCache() {
  cache = null;
}

// The admin's map editor: every layer, hidden ones too (to list them, show them again, or edit them)
export async function getAllLatestLayers() {
  return layersRepository.findLatest(true);
}

export async function getLayerVersions() {
  return layersRepository.findVersions();
}

// Uploaded KML/KMZ file → one version of the layer
export async function importLayer(input: ImportLayerInput, adminId: number): Promise<SaveLayerResult> {
  const features = readKmlShapes(input.file, input.fileName);
  const shapes = cleanShapes(features);

  // A file that is almost only pins is a list of sites (bases, air defence…), not a frontline.
  // Here every pin would become an explosion icon, so send the admin to the right import.
  if (shapes.icons >= 30 && shapes.areas + shapes.lines < shapes.icons / 10) {
    throw AppError.badRequest(
      `This file is a list of ${shapes.icons} places (pins), not frontlines. Import it in the Bases tab instead, so each place keeps its own icon.`,
    );
  }

  // Pins with their own picture in the KMZ keep it (icon "file"). Saved only after the check above,
  // so a rejected file leaves no pictures behind.
  const icons = fileIcons(input.file, input.fileName);
  const withIcons = icons.count > 0 ? cleanShapes(await icons.markPins(db, features)) : shapes;

  return saveVersion(input.name, input.sideId, input.snapshotDate, withIcons, adminId);
}

// Shapes drawn in the map editor → one version of the layer
export async function saveLayer(input: SaveLayerInput, adminId: number): Promise<SaveLayerResult> {
  const shapes = cleanShapes(input.features);
  return saveVersion(input.name, input.sideId, input.snapshotDate, shapes, adminId);
}

// Used by both: same name + same date → replace that version. Otherwise → new version.
async function saveVersion(
  name: string,
  sideId: number,
  snapshotDate: string,
  shapes: CleanShapes,
  adminId: number,
): Promise<SaveLayerResult> {
  if (shapes.features.length === 0) throw AppError.badRequest('There are no shapes to save');

  // 1. The side must exist
  const side = await sidesRepository.findById(sideId);
  if (!side) throw AppError.badRequest('This side does not exist');

  // 2. A layer name always stays with the same side
  const nameSideId = await layersRepository.findSideIdByName(name);
  if (nameSideId !== null && nameSideId !== sideId) {
    throw AppError.conflict(`"${name}" already belongs to another side. Use a different layer name.`);
  }

  // 3. Save: replace the version with the same name + date, or add a new one
  const geojson = { type: 'FeatureCollection' as const, features: shapes.features };

  let id = await layersRepository.findIdByNameAndDate(name, snapshotDate);
  const replaced = id !== null;
  if (id !== null) {
    await layersRepository.replaceShapes(id, geojson, adminId);
  } else {
    id = await layersRepository.insert(name, sideId, snapshotDate, geojson, adminId);
  }

  clearLayersCache(); // the public map must show the new version
  return { id, replaced, areas: shapes.areas, lines: shapes.lines, icons: shapes.icons };
}

export async function deleteLayerVersion(id: number) {
  const deleted = await layersRepository.deleteById(id);
  if (deleted === 0) throw AppError.notFound('Layer version not found');
  clearLayersCache(); // an older version (or nothing) shows now
}

// Admin: hide a layer from the public map, or show it again (all its versions, by name)
export async function setLayerHidden(name: string, hidden: boolean) {
  if (!(await layersRepository.nameExists(name))) throw AppError.notFound('Layer not found');
  await layersRepository.setHidden(name, hidden);
  clearLayersCache(); // the layer appears on / disappears from the public map
}
// ---------- The timeline (‹ date ›) ----------

// "2025-03-12" → the same text if it is a real date, else null. A date after today becomes today (no future map).
export function readTimelineDate(text: unknown): string | null {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const day = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== text) return null; // e.g. 2025-02-30
  const today = new Date().toISOString().slice(0, 10);
  return text > today ? today : text;
}

// The dates the ‹ › arrows jump between
export async function getTimelineDates() {
  return layersRepository.findTimelineDates();
}

// Which version of each layer was showing on this date (no shapes)
export async function getVersionsAt(dateText: unknown) {
  const date = readTimelineDate(dateText);
  if (!date) throw AppError.badRequest('date must be a real date like 2025-03-12');
  return layersRepository.findVersionsAt(date);
}

// One version with its (lighter) shapes, in the same shape as the public map's layers, so the map draws it as usual.
// A hidden layer answers "not found", like a missing one: nobody can see it by trying ids.
export async function getPublicVersion(id: number) {
  const version = await layersRepository.findPublicVersion(id);
  if (!version) throw AppError.notFound('Layer version not found');
  const shapes = await layersRepository.findSimplifiedShapes(id);
  return {
    ...version,
    hidden: false,
    geojson: {
      type: 'FeatureCollection',
      features: shapes.map((shape) => ({ type: 'Feature', properties: shape.properties, geometry: shape.geometry })),
    },
  };
}
