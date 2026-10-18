import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { MarketingGroupInput } from '../../config/schemas.js';

export interface MarketingGroup {
  id: number;
  name: string;
  url: string;
  audience: 'sellers' | 'buyers' | 'gardens' | 'mixed';
  adminOk: boolean;
  note: string | null;
  lastPostedAt: string | null;
}

interface GroupRow extends RowDataPacket {
  id: number;
  name: string;
  url: string;
  audience: MarketingGroup['audience'];
  admin_ok: number;
  note: string | null;
  last_posted_at: Date | null;
}

const toGroup = (r: GroupRow): MarketingGroup => ({
  id: r.id,
  name: r.name,
  url: r.url,
  audience: r.audience,
  adminOk: r.admin_ok === 1,
  note: r.note,
  lastPostedAt: r.last_posted_at ? new Date(r.last_posted_at).toISOString() : null,
});

export const list_marketing_groups = async (): Promise<MarketingGroup[]> => {
  const [rows] = await pool.query<GroupRow[]>('SELECT * FROM marketing_groups ORDER BY name');
  return rows.map(toGroup);
};

export const get_marketing_group = async (id: number): Promise<MarketingGroup | null> => {
  const [rows] = await pool.query<GroupRow[]>('SELECT * FROM marketing_groups WHERE id = :id', { id });
  return rows[0] ? toGroup(rows[0]) : null;
};

export const create_marketing_group = async (input: MarketingGroupInput): Promise<number> => {
  const [res] = await pool.execute<ResultSetHeader>(
    `INSERT INTO marketing_groups (name, url, audience, admin_ok, note)
     VALUES (:name, :url, :audience, :adminOk, :note)`,
    { name: input.name, url: input.url, audience: input.audience, adminOk: input.adminOk ? 1 : 0, note: input.note ?? null },
  );
  return res.insertId;
};

export const update_marketing_group = async (id: number, input: MarketingGroupInput): Promise<boolean> => {
  const [res] = await pool.execute<ResultSetHeader>(
    `UPDATE marketing_groups SET name = :name, url = :url, audience = :audience, admin_ok = :adminOk, note = :note
     WHERE id = :id`,
    { id, name: input.name, url: input.url, audience: input.audience, adminOk: input.adminOk ? 1 : 0, note: input.note ?? null },
  );
  return res.affectedRows > 0;
};

export const delete_marketing_group = async (id: number): Promise<boolean> => {
  const [res] = await pool.execute<ResultSetHeader>('DELETE FROM marketing_groups WHERE id = :id', { id });
  return res.affectedRows > 0;
};
