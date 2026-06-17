import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { list_reviews_about } from '../reviews/list_reviews_about.js';
import type { ReviewRow } from '../reviews/review_select.js';
import type { Cursor, Page } from '../../lib/cursor.js';

interface SellerIdRow extends RowDataPacket {
  sellerId: number;
}

/**
 * Opinie o sprzedawcy danej AKTYWNEJ oferty (publiczny odczyt). Ustala seller_id
 * z oferty, po czym reużywa `list_reviews_about`. Zwraca `null`, gdy oferta nie
 * istnieje lub nie jest aktywna (trasa → 404).
 */
export const list_reviews_for_offer = async (
  offerId: number,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<ReviewRow> | null> => {
  const [rows] = await pool.execute<SellerIdRow[]>(
    `SELECT seller_id AS sellerId FROM offers WHERE id = :offerId AND status = 'active' LIMIT 1`,
    { offerId },
  );
  const sellerId = rows[0]?.sellerId;
  if (sellerId == null) return null;
  return list_reviews_about(sellerId, cursor, limit);
};
