import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { deletePhotoFiles } from '../../lib/offer-image.js';

interface UrlRow extends RowDataPacket {
  url: string;
}

/**
 * Ustawia zdjęcia oferty dokładnie na `urls` (kolejność = sort_order, [0] = główne).
 * Tylko URL-e należące do rolnika (`/upload/<sellerId>/…`) — reszta odrzucona dla bezpieczeństwa.
 * Pliki zdjęć usuniętych z listy są kasowane z dysku. Idempotentne.
 */
export const sync_offer_photos = async (
  offerId: number,
  urls: string[],
  sellerId: number,
): Promise<void> => {
  const prefix = `/upload/${sellerId}/`;
  const wanted = urls.filter((u) => u.startsWith(prefix)).slice(0, 3);

  const [rows] = await pool.execute<UrlRow[]>(
    `SELECT url FROM photos WHERE offer_id = :offerId`,
    { offerId },
  );
  const current = rows.map((r) => r.url);

  const removed = current.filter((u) => !wanted.includes(u));

  // Przepisujemy wiersze w transakcji (DELETE + INSERT atomowo).
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(`DELETE FROM photos WHERE offer_id = :offerId`, { offerId });
    for (let i = 0; i < wanted.length; i++) {
      await conn.execute(
        `INSERT INTO photos (offer_id, url, sort_order) VALUES (:offerId, :url, :sortOrder)`,
        { offerId, url: wanted[i], sortOrder: i },
      );
    }
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }

  // Dopiero po udanym commit kasujemy pliki, które wypadły z listy.
  await Promise.all(removed.map((u) => deletePhotoFiles(u)));

  logger.info('sync_offer_photos', { offerId, kept: wanted.length, removed: removed.length });
};
