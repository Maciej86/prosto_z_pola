import { pool } from '../../db/pool.js';
import {
  RESERVATION_SELECT,
  buildReservationPage,
  reservationCursorWhere,
  reservationStatusWhere,
  clampLimit,
  type ReservationDbRow,
  type ReservationRow,
  type ReservationStatusFilter,
} from './reservation_select.js';
import type { Cursor, Page } from '../../lib/cursor.js';

/** Rezerwacje OD klientów do ofert danego ROLNIKA, najnowsze pierwsze, stronami; opcjonalny filtr statusu. */
export const list_farmer_reservations = async (
  farmerId: number,
  cursor: Cursor | null = null,
  limit = 15,
  status: ReservationStatusFilter = 'all',
): Promise<Page<ReservationRow>> => {
  const lim = clampLimit(limit);
  const cur = reservationCursorWhere(cursor);
  const [rows] = await pool.execute<ReservationDbRow[]>(
    `${RESERVATION_SELECT}
      WHERE o.seller_id = :farmerId${reservationStatusWhere(status)}${cur.sql}
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT ${lim + 1}`,
    { farmerId, ...cur.params },
  );
  return buildReservationPage(rows, lim);
};
