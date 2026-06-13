import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { CreateOfferContext } from './create_offer.js';

/**
 * „Ukrywa" ofertę rolnika — status 'archived' + archived_at=teraz. Archiwizacja
 * jest PRZYWRACALNA (twarde usunięcie to osobna operacja). Tylko własna oferta
 * (WHERE seller_id). Brak/cudza → api.offers.notFound.
 */
export const archive_offer = async (
  offerId: number,
  ctx: CreateOfferContext,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE offers SET status = 'archived', archived_at = NOW(), archived_reason = 'manual'
        WHERE id = :offerId AND seller_id = :sellerId`,
      { offerId, sellerId: ctx.sellerId },
    );
    if (result.affectedRows === 0) return fail('api.offers.notFound');

    try {
      await writeAudit({
        userId: ctx.sellerId,
        userEmail: ctx.userEmail,
        action: 'archive',
        entityType: 'offer',
        entityId: offerId,
        dataAfter: { id: offerId, status: 'archived' },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt archive_offer nieudany', { err: e, offerId });
    }

    return ok('api.offers.archived', { id: offerId });
  } catch (error) {
    logger.error('Błąd archive_offer', { error });
    return fail('api.server.error');
  }
};
