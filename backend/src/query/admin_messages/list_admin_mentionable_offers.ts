import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { MentionableOffer } from '../messages/list_mentionable_offers.js';

interface OfferRow extends RowDataPacket {
  id: number;
  title: string;
}

/**
 * Aktywne oferty użytkownika — do podpowiedzi `@` w panelu admina, gdy administracja pisze
 * do rolnika. Gdy odbiorcą jest klient (brak ofert), zwraca pustą listę. Bez sprawdzania roli:
 * tylko rolnik ma wiersze w `offers`, więc filtr `seller_id` sam to rozstrzyga.
 */
export const list_admin_mentionable_offers = async (userId: number): Promise<MentionableOffer[]> => {
  const [rows] = await pool.execute<OfferRow[]>(
    `SELECT id, title FROM offers
      WHERE seller_id = :userId AND status = 'active'
      ORDER BY published_at DESC, id DESC
      LIMIT 50`,
    { userId },
  );
  return rows.map((r) => ({ id: r.id, title: r.title }));
};
