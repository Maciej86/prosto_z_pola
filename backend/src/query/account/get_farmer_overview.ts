import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Skróty liczbowe panelu rolnika: aktywne oferty, oczekujące rezerwacje, liczniki reputacji. */
export interface FarmerOverview {
  activeOffers: number;
  pendingReservations: number;
  reviewsUp: number;
  reviewsDown: number;
}

interface OverviewRow extends RowDataPacket {
  activeOffers: number;
  pendingReservations: number;
  reviewsUp: number;
  reviewsDown: number;
}

/** Jedno zapytanie: dwa podzapytania COUNT + denormalizowane liczniki z `users`. */
export const get_farmer_overview = async (farmerId: number): Promise<FarmerOverview> => {
  const [rows] = await pool.execute<OverviewRow[]>(
    `SELECT
       (SELECT COUNT(*) FROM offers WHERE seller_id = :id AND status = 'active') AS activeOffers,
       (SELECT COUNT(*) FROM reservations r JOIN offers o ON o.id = r.offer_id
          WHERE o.seller_id = :id AND r.status = 'pending') AS pendingReservations,
       u.thumbs_up   AS reviewsUp,
       u.thumbs_down AS reviewsDown
     FROM users u WHERE u.id = :id`,
    { id: farmerId },
  );
  const r = rows[0];
  return {
    activeOffers: Number(r?.activeOffers ?? 0),
    pendingReservations: Number(r?.pendingReservations ?? 0),
    reviewsUp: Number(r?.reviewsUp ?? 0),
    reviewsDown: Number(r?.reviewsDown ?? 0),
  };
};
