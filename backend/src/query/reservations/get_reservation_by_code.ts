import { pool } from '../../db/pool.js';
import {
  RESERVATION_SELECT,
  mapReservationRows,
  type ReservationDbRow,
  type ReservationRow,
} from './reservation_select.js';

/** Pojedyncza rezerwacja po tajnym kodzie z QR (strona skanu `/r/:code`). null = brak. */
export const get_reservation_by_code = async (code: string): Promise<ReservationRow | null> => {
  const [rows] = await pool.execute<ReservationDbRow[]>(
    `${RESERVATION_SELECT}
      WHERE r.code = :code
      LIMIT 1`,
    { code },
  );
  if (rows.length === 0) return null;
  const [mapped] = await mapReservationRows(rows);
  return mapped;
};
