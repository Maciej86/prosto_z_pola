import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface PhotoRow extends RowDataPacket {
  offer_id: number;
  url: string;
}

/**
 * Wszystkie zdjęcia podanych ofert, zgrupowane po `offer_id` (kolejność `sort_order`,
 * [0] = główne). JEDNO zapytanie `IN (?)` — bez N+1. Wspólne dla listy rolnika i
 * publicznego katalogu, żeby logika kolejności zdjęć była w jednym miejscu.
 *
 * UWAGA: `IN (?)` z tablicą rozwija tylko `pool.query` (nie `pool.execute`).
 */
export const fetch_photos_by_offer = async (ids: number[]): Promise<Map<number, string[]>> => {
  const byOffer = new Map<number, string[]>();
  if (ids.length === 0) return byOffer;

  const [rows] = await pool.query<PhotoRow[]>(
    `SELECT offer_id, url FROM photos WHERE offer_id IN (?) ORDER BY sort_order, id`,
    [ids],
  );
  for (const p of rows) {
    const list = byOffer.get(p.offer_id);
    if (list) list.push(p.url);
    else byOffer.set(p.offer_id, [p.url]);
  }
  return byOffer;
};
