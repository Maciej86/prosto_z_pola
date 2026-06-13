import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../db/pool.js';
import { writeAudit } from '../lib/audit.js';
import { cronLogger } from '../lib/logger.js';

interface ToCloseRow extends RowDataPacket {
  id: number;
  seller_id: number;
  reason: 'expired' | 'sold_out';
}

export interface ClosedItem {
  offerId: number;
  sellerId: number;
  reason: 'expired' | 'sold_out';
}

/**
 * Domyka aktywne oferty, którym minął czas (`expires_at<=NOW()`) LUB spadła dostępna
 * ilość do 0. Zamknięcie = archiwizacja (status 'archived' + powód) — przywracalne,
 * tak jak ręczne „Ukryj". Loguje wynik do `cronLogger` (logs/cron/), a każdą zamkniętą
 * ofertę audytuje jako akcję SYSTEMOWĄ (`user_id = NULL`). Wpis logu zawiera pary
 * { offerId, sellerId, reason }, żeby było wiadomo czyja oferta i dlaczego.
 */
export const close_expired_offers = async (): Promise<{ closed: number; items: ClosedItem[] }> => {
  const startedAt = Date.now();
  try {
    const [rows] = await pool.query<ToCloseRow[]>(
      `SELECT id, seller_id,
              CASE WHEN quantity_available IS NOT NULL AND quantity_available <= 0
                   THEN 'sold_out' ELSE 'expired' END AS reason
         FROM offers
        WHERE status = 'active'
          AND (expires_at <= NOW() OR (quantity_available IS NOT NULL AND quantity_available <= 0))`,
    );

    const items: ClosedItem[] = [];
    for (const r of rows) {
      const [res] = await pool.execute<ResultSetHeader>(
        `UPDATE offers SET status = 'archived', archived_at = NOW(), archived_reason = :reason
          WHERE id = :id AND status = 'active'`,
        { id: r.id, reason: r.reason },
      );
      if (res.affectedRows === 0) continue; // ktoś zdążył zmienić status w międzyczasie
      items.push({ offerId: r.id, sellerId: r.seller_id, reason: r.reason });
      try {
        await writeAudit({
          userId: null,
          userEmail: null,
          action: 'archive',
          entityType: 'offer',
          entityId: r.id,
          dataAfter: { status: 'archived', reason: r.reason, auto: true },
        });
      } catch (e) {
        cronLogger.error('Audyt auto-archiwizacji nieudany', { offerId: r.id, err: e });
      }
    }

    cronLogger.info('close_expired_offers', {
      closed: items.length,
      items,
      ms: Date.now() - startedAt,
    });
    return { closed: items.length, items };
  } catch (error) {
    cronLogger.error('close_expired_offers — błąd', { err: error, ms: Date.now() - startedAt });
    return { closed: 0, items: [] };
  }
};
