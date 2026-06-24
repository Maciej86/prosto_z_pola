import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { sanitizeOrNull } from '../offers/create_offer.js';
import type { CreateEventInput } from '../../config/schemas.js';
import type { AdminEditCtx } from './admin_update_offer.js';

/**
 * Edycja wydarzenia przez administrację (BEZ guardu organizer_id — admin moderuje cudze).
 * UPDATE identyczny jak `update_event`, ale WHERE tylko po `id`. Audyt `admin_edit`.
 * Powiadomienie właściciela robi TRASA (Task 8).
 */
export const admin_update_event = async (
  eventId: number,
  input: CreateEventInput,
  ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    const description = sanitizeOrNull(input.description);
    const coverUrl = input.photos[0] ?? null;

    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE events SET
         title = :title, description = :description, cover_url = :coverUrl,
         event_date = :eventDate, time_from = :timeFrom, time_to = :timeTo,
         schedule_mode = :scheduleMode, schedule = :schedule
       WHERE id = :eventId`,
      {
        title: input.name, description, coverUrl,
        eventDate: input.date, timeFrom: input.timeFrom, timeTo: input.timeTo,
        scheduleMode: input.scheduleMode, schedule: JSON.stringify(input.schedule),
        eventId,
      },
    );
    if (result.affectedRows === 0) return fail('api.events.notFound');

    try {
      await writeAudit({
        userId: ctx.adminId, userEmail: ctx.userEmail,
        action: 'admin_edit', entityType: 'event', entityId: eventId,
        dataAfter: { id: eventId }, ip: ctx.ip, userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt admin_update_event nieudany', { err: e, eventId });
    }

    return ok('api.events.updated', { id: eventId });
  } catch (error) {
    logger.error('Błąd admin_update_event', { error });
    return fail('api.server.error');
  }
};
