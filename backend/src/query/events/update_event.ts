import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { sanitizeOrNull } from '../offers/create_offer.js';
import type { CreateEventInput } from '../../config/schemas.js';
import type { CreateEventContext } from './create_event.js';

/** Aktualizuje własne wydarzenie (WHERE organizer_id). Brak/cudze → api.events.notFound. */
export const update_event = async (
  eventId: number,
  input: CreateEventInput,
  ctx: CreateEventContext,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    const description = sanitizeOrNull(input.description);
    const coverUrl = input.photos[0] ?? null;

    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE events SET
         title = :title, description = :description, cover_url = :coverUrl,
         event_date = :eventDate, time_from = :timeFrom, time_to = :timeTo,
         schedule_mode = :scheduleMode, schedule = :schedule
       WHERE id = :eventId AND organizer_id = :organizerId`,
      {
        title: input.name, description, coverUrl,
        eventDate: input.date, timeFrom: input.timeFrom, timeTo: input.timeTo,
        scheduleMode: input.scheduleMode, schedule: JSON.stringify(input.schedule),
        eventId, organizerId: ctx.organizerId,
      },
    );
    if (result.affectedRows === 0) return fail('api.events.notFound');

    try {
      await writeAudit({
        userId: ctx.organizerId, userEmail: ctx.userEmail,
        action: 'update', entityType: 'event', entityId: eventId,
        dataAfter: { id: eventId }, ip: ctx.ip, userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt update_event nieudany', { err: e, eventId });
    }

    return ok('api.events.updated', { id: eventId });
  } catch (error) {
    logger.error('Błąd update_event', { error });
    return fail('api.server.error');
  }
};
