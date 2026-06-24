import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { CreateOfferContext } from './create_offer.js';
import { has_location } from '../users/has_location.js';

/**
 * Przywraca ukrytą (zarchiwizowaną) ofertę → status 'active', czyści archived_at.
 * `published_at` ustawiamy, jeśli go nie było (oferta wraca do katalogu „od teraz").
 * Działa tylko na własnej ofercie W STANIE 'archived' — inaczej api.offers.notFound.
 */
export const restore_offer = async (
  offerId: number,
  ctx: CreateOfferContext,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    // Przywrócenie z archiwum ponownie upublicznia ofertę → wymaga lokalizacji.
    if (!(await has_location(ctx.sellerId))) {
      return fail('api.offers.locationRequired');
    }

    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE offers
          SET status = 'active', archived_at = NULL, archived_reason = NULL,
              published_at = COALESCE(published_at, NOW()),
              expires_at = CASE
                WHEN duration_days IS NOT NULL THEN DATE_ADD(NOW(), INTERVAL duration_days DAY)
                ELSE expires_at
              END
        WHERE id = :offerId AND seller_id = :sellerId AND status = 'archived' AND moderated_by IS NULL`,
      { offerId, sellerId: ctx.sellerId },
    );
    if (result.affectedRows === 0) return fail('api.offers.notFound');

    try {
      await writeAudit({
        userId: ctx.sellerId,
        userEmail: ctx.userEmail,
        action: 'restore',
        entityType: 'offer',
        entityId: offerId,
        dataAfter: { id: offerId, status: 'active' },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt restore_offer nieudany', { err: e, offerId });
    }

    return ok('api.offers.restored', { id: offerId });
  } catch (error) {
    logger.error('Błąd restore_offer', { error });
    return fail('api.server.error');
  }
};
