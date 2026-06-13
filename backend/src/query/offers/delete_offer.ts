import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { CreateOfferContext } from './create_offer.js';

/**
 * TWARDE usunięcie oferty rolnika (nieodwracalne). Tylko własna (WHERE seller_id).
 * Powiązania znikają przez FK ON DELETE CASCADE: `photos` i `reservations`.
 * `audit_log` NIE ma FK do oferty (entity_type+entity_id), więc ślad zdarzenia
 * przeżywa usunięcie — wpis 'hard_delete' zostaje. Brak/cudza → api.offers.notFound.
 */
export const delete_offer = async (
  offerId: number,
  ctx: CreateOfferContext,
): Promise<ApiEnvelope<null>> => {
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `DELETE FROM offers WHERE id = :offerId AND seller_id = :sellerId`,
      { offerId, sellerId: ctx.sellerId },
    );
    if (result.affectedRows === 0) return fail('api.offers.notFound');

    try {
      await writeAudit({
        userId: ctx.sellerId,
        userEmail: ctx.userEmail,
        action: 'hard_delete',
        entityType: 'offer',
        entityId: offerId,
        dataBefore: { id: offerId },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt delete_offer nieudany', { err: e, offerId });
    }

    return ok('api.offers.deleted', null);
  } catch (error) {
    logger.error('Błąd delete_offer', { error });
    return fail('api.server.error');
  }
};
