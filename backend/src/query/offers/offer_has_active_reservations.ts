import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface BlockedRow extends RowDataPacket {
  blocked: number;
}

/**
 * Czy oferta ma rezerwację „w toku" (pending/confirmed) — taka blokuje edycję.
 * fulfilled/rejected/cancelled NIE blokują. Zwraca boolean.
 */
export const offer_has_active_reservations = async (offerId: number): Promise<boolean> => {
  const [rows] = await pool.execute<BlockedRow[]>(
    `SELECT EXISTS(
        SELECT 1 FROM reservations
         WHERE offer_id = :offerId AND status IN ('pending','confirmed')
      ) AS blocked`,
    { offerId },
  );
  return rows[0]?.blocked === 1;
};
