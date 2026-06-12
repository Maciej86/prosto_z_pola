import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface UnitRow {
  id: number;
  name: string;
  slug: string;
  isPackage: boolean;
}

interface DbUnit extends RowDataPacket {
  id: number;
  name: string;
  slug: string;
  is_package: number;
}

/** Lista jednostek ceny (słownik), posortowana do selecta w formularzu. */
export const list_units = async (): Promise<UnitRow[]> => {
  const [rows] = await pool.query<DbUnit[]>(
    `SELECT id, name, slug, is_package FROM units ORDER BY sort_order, id`,
  );
  return rows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, isPackage: r.is_package === 1 }));
};
