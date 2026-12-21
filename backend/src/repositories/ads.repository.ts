import { db } from '../config/db';
import type { AdUnit, AdUnitInput, PublicAdUnit } from '../types/ads.types';

const PUBLIC_COLUMNS = 'id, format, zone, device, code, link_text, width, height';
const ADMIN_COLUMNS = `${PUBLIC_COLUMNS}, name, network_id, enabled, sort_order, created_at, updated_at`;

// The enabled units, in the order they show inside their zone
export async function findEnabled(): Promise<PublicAdUnit[]> {
  const { rows } = await db.query<PublicAdUnit>(
    `SELECT ${PUBLIC_COLUMNS} FROM ad_units WHERE enabled ORDER BY zone, sort_order, id`,
  );
  return rows;
}

export async function findAll(): Promise<AdUnit[]> {
  const { rows } = await db.query<AdUnit>(`SELECT ${ADMIN_COLUMNS} FROM ad_units ORDER BY zone, sort_order, id`);
  return rows;
}

export async function findById(id: number): Promise<AdUnit | null> {
  const { rows } = await db.query<AdUnit>(`SELECT ${ADMIN_COLUMNS} FROM ad_units WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function insert(input: AdUnitInput, adminId: number): Promise<number> {
  const { rows } = await db.query<{ id: number }>(
    `INSERT INTO ad_units (name, format, zone, device, code, link_text, width, height, network_id, enabled, sort_order, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING id`,
    [...values(input), adminId],
  );
  return rows[0].id;
}

// false = no unit with this id
export async function update(id: number, input: AdUnitInput): Promise<boolean> {
  const result = await db.query(
    `UPDATE ad_units
        SET name = $1, format = $2, zone = $3, device = $4, code = $5, link_text = $6, width = $7, height = $8,
            network_id = $9, enabled = $10, sort_order = $11, updated_at = now()
      WHERE id = $12`,
    [...values(input), id],
  );
  return (result.rowCount ?? 0) > 0;
}

// The on/off switch of the list
export async function setEnabled(id: number, enabled: boolean): Promise<boolean> {
  const result = await db.query('UPDATE ad_units SET enabled = $1, updated_at = now() WHERE id = $2', [enabled, id]);
  return (result.rowCount ?? 0) > 0;
}

export async function deleteById(id: number): Promise<number> {
  const result = await db.query('DELETE FROM ad_units WHERE id = $1', [id]);
  return result.rowCount ?? 0;
}

// $1…$11, the same order in insert and update
function values(input: AdUnitInput) {
  return [
    input.name, input.format, input.zone, input.device, input.code, input.linkText,
    input.width, input.height, input.networkId, input.enabled, input.sortOrder,
  ];
}
