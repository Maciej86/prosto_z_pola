import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { deletePhotoFiles, isOwnedPhotoUrl } from '../../lib/offer-image.js';

interface UrlRow extends RowDataPacket {
  url: string;
}

/**
 * Ustawia zdjęcia oferty dokładnie na `urls` (kolejność = sort_order, [0] = główne).
 * Tylko URL-e należące do rolnika — reszta odrzucona dla bezpieczeństwa.
 * Odczyt bieżących URL-i, DELETE i INSERT idą w JEDNEJ transakcji (z `FOR UPDATE`), więc
 * równoległa edycja tej samej oferty nie zgubi ani nie osieroci plików (brak okna TOCTOU
 * między odczytem listy a przepisaniem wierszy). Pliki zdjęć usuniętych z listy kasujemy
 * z dysku dopiero PO udanym commicie. Idempotentne.
 */
export const sync_offer_photos = async (
  offerId: number,
  urls: string[],
  sellerId: number,
): Promise<void> => {
  const wanted = urls.filter((u) => isOwnedPhotoUrl(u, sellerId)).slice(0, 3);

  let removed: string[] = [];
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // FOR UPDATE blokuje wiersze zdjęć oferty na czas transakcji — serializuje równoległe syncy.
    const [rows] = await conn.execute<UrlRow[]>(
      `SELECT url FROM photos WHERE offer_id = :offerId FOR UPDATE`,
      { offerId },
    );
    removed = rows.map((r) => r.url).filter((u) => !wanted.includes(u));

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
