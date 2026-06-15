import { pool } from '../../db/pool.js';
import {
  RESERVATION_SELECT,
  mapReservationRows,
  type ReservationDbRow,
  type ReservationRow,
} from './reservation_select.js';

/** Rezerwacje złożone przez danego KLIENTA (panel klienta), najnowsze pierwsze. */
export const list_customer_reservations = async (customerId: number): Promise<ReservationRow[]> => {
  const [rows] = await pool.execute<ReservationDbRow[]>(
    `${RESERVATION_SELECT}
      WHERE r.customer_id = :customerId
      ORDER BY r.created_at DESC, r.id DESC`,
    { customerId },
  );
  return mapReservationRows(rows);
};
