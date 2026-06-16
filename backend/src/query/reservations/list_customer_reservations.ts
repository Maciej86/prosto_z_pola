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

/** Rezerwacje danego KLIENTA (panel klienta), najnowsze pierwsze, stronami; opcjonalny filtr statusu. */
export const list_customer_reservations = async (
  customerId: number,
  cursor: Cursor | null = null,
  limit = 15,
  status: ReservationStatusFilter = 'all',
): Promise<Page<ReservationRow>> => {
  const lim = clampLimit(limit);
  const cur = reservationCursorWhere(cursor);
  const [rows] = await pool.execute<ReservationDbRow[]>(
    `${RESERVATION_SELECT}
      WHERE r.customer_id = :customerId${reservationStatusWhere(status)}${cur.sql}
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT ${lim + 1}`,
    { customerId, ...cur.params },
  );
  return buildReservationPage(rows, lim);
};
