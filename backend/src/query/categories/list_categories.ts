import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface CategoryRow {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
}

interface DbCategory extends RowDataPacket, CategoryRow {}

/** Lista kategorii (słownik) do selecta w formularzu oferty. */
export const list_categories = async (): Promise<CategoryRow[]> => {
  const [rows] = await pool.query<DbCategory[]>(
    `SELECT id, name, slug, icon FROM categories ORDER BY sort_order, id`,
  );
  return rows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, icon: r.icon }));
};
