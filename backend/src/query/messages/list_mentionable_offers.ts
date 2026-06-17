import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface MentionableOffer {
  id: number;
  title: string;
}

interface ConvRow extends RowDataPacket {
  customer_id: number;
  farmer_id: number;
}
interface OfferRow extends RowDataPacket {
  id: number;
  title: string;
}

/**
 * Aktywne oferty rolnika z danego wątku — do podpowiedzi `@`. Zwraca null, gdy
 * użytkownik nie jest uczestnikiem wątku (trasa → 404). Oferty należą zawsze do
 * `farmer_id` (sprzedawcy), niezależnie od tego, kto pisze.
 */
export const list_mentionable_offers = async (
  conversationId: number,
  me: number,
): Promise<MentionableOffer[] | null> => {
  const [convs] = await pool.execute<ConvRow[]>(
    `SELECT customer_id, farmer_id FROM conversations WHERE id = :id LIMIT 1`,
    { id: conversationId },
  );
  const c = convs[0];
  if (!c || (c.customer_id !== me && c.farmer_id !== me)) return null;

  const [rows] = await pool.execute<OfferRow[]>(
    `SELECT id, title FROM offers
      WHERE seller_id = :farmerId AND status = 'active'
      ORDER BY published_at DESC, id DESC
      LIMIT 50`,
    { farmerId: c.farmer_id },
  );
  return rows.map((r) => ({ id: r.id, title: r.title }));
};
