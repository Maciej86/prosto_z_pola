import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface Row extends RowDataPacket {
  loc_lat: string | null;
  loc_lng: string | null;
}

/** True, gdy rolnik ma ustawioną lokalizację pola (oba loc_lat i loc_lng niepuste). */
export const has_location = async (userId: number): Promise<boolean> => {
  const [rows] = await pool.execute<Row[]>(
    `SELECT loc_lat, loc_lng FROM users WHERE id = :userId LIMIT 1`,
    { userId },
  );
  const r = rows[0];
  return !!r && r.loc_lat !== null && r.loc_lng !== null;
};
