import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { UnitForms } from '../../lib/units-pl.js';

export interface UnitRow {
  id: number;
  name: string;
  slug: string;
  isPackage: boolean;
  forms: UnitForms; // formy mianownika (1/2–4/5+) — jedno źródło prawdy do odmiany
}

interface DbUnit extends RowDataPacket {
  id: number;
  name: string;
  slug: string;
  is_package: number;
  name_one: string;
  name_few: string;
  name_many: string;
}

/** Lista jednostek ceny (słownik), posortowana do selecta w formularzu. */
export const list_units = async (): Promise<UnitRow[]> => {
  const [rows] = await pool.query<DbUnit[]>(
    `SELECT id, name, slug, is_package, name_one, name_few, name_many
       FROM units ORDER BY sort_order, id`,
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    isPackage: r.is_package === 1,
    forms: { one: r.name_one, few: r.name_few, many: r.name_many },
  }));
};
