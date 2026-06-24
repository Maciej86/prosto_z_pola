import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { CreateEventContext } from './create_event.js';

/** Ukrywa (hidden_at=NOW) lub pokazuje (NULL) własne wydarzenie. Brak/cudze → notFound. */
export const set_event_hidden = async (
  eventId: number,
  hidden: boolean,
  ctx: CreateEventContext,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    // Półlock: rolnik NIE odkryje (hidden=false) wydarzenia zablokowanego przez admina
    // (moderated_by != NULL). Ukrycie własne (hidden=true) pozostaje wolne.
    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE events SET hidden_at = ${hidden ? 'NOW()' : 'NULL'}
        WHERE id = :eventId AND organizer_id = :organizerId${hidden ? '' : ' AND moderated_by IS NULL'}`,
      { eventId, organizerId: ctx.organizerId },
    );
    if (result.affectedRows === 0) return fail('api.events.notFound');

    try {
      await writeAudit({
        userId: ctx.organizerId, userEmail: ctx.userEmail,
        action: hidden ? 'archive' : 'restore', entityType: 'event', entityId: eventId,
        dataAfter: { id: eventId, hidden }, ip: ctx.ip, userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt set_event_hidden nieudany', { err: e, eventId });
    }

    return ok(hidden ? 'api.events.hidden' : 'api.events.shown', { id: eventId });
  } catch (error) {
    logger.error('Błąd set_event_hidden', { error });
    return fail('api.server.error');
  }
};
