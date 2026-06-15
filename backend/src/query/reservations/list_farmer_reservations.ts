import { pool } from '../../db/pool.js';
import {
  RESERVATION_SELECT,
  mapReservationRows,
  type ReservationDbRow,
  type ReservationRow,
} from './reservation_select.js';

/** Rezerwacje OD klientów do ofert danego ROLNIKA (panel rolnika), najnowsze pierwsze. */
export const list_farmer_reservations = async (farmerId: number): Promise<ReservationRow[]> => {
  const [rows] = await pool.execute<ReservationDbRow[]>(
    `${RESERVATION_SELECT}
      WHERE o.seller_id = :farmerId
      ORDER BY r.created_at DESC, r.id DESC`,
    { farmerId },
  );
  return mapReservationRows(rows);
};
