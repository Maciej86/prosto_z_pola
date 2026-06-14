import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface LocationData {
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
}
interface Row extends RowDataPacket {
  loc_lat: string | null;
  loc_lng: string | null;
  loc_address: string | null;
  loc_directions: string | null;
}

/** Lokalizacja pola zalogowanego rolnika. DECIMAL z mysql2 wraca jako string → Number()/null. */
export const get_location = async (userId: number): Promise<LocationData | null> => {
  const [rows] = await pool.execute<Row[]>(
    `SELECT loc_lat, loc_lng, loc_address, loc_directions FROM users WHERE id = :userId LIMIT 1`,
    { userId },
  );
  const r = rows[0];
  if (!r) return null;
  return {
    lat: r.loc_lat === null ? null : Number(r.loc_lat),
    lng: r.loc_lng === null ? null : Number(r.loc_lng),
    address: r.loc_address,
    directions: r.loc_directions,
  };
};
