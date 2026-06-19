import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { CreateEventContext } from './create_event.js';

/** Twarde usunięcie własnego wydarzenia. Brak/cudze → api.events.notFound. */
export const delete_event = async (
  eventId: number,
  ctx: CreateEventContext,
): Promise<ApiEnvelope<null>> => {
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `DELETE FROM events WHERE id = :eventId AND organizer_id = :organizerId`,
      { eventId, organizerId: ctx.organizerId },
    );
    if (result.affectedRows === 0) return fail('api.events.notFound');

    try {
      await writeAudit({
        userId: ctx.organizerId, userEmail: ctx.userEmail,
        action: 'hard_delete', entityType: 'event', entityId: eventId,
        ip: ctx.ip, userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt delete_event nieudany', { err: e, eventId });
    }

    return ok('api.events.deleted');
  } catch (error) {
    logger.error('Błąd delete_event', { error });
    return fail('api.server.error');
  }
};
