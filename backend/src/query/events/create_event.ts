import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { sanitizeOrNull } from '../offers/create_offer.js';
import type { CreateEventInput } from '../../config/schemas.js';

export interface CreateEventContext {
  organizerId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Tworzy wydarzenie rolnika. Opis sanityzowany; harmonogram zapisany jako JSON;
 * cover_url = pierwsze (jedyne) zdjęcie lub null. Zwraca kopertę z { id }.
 */
export const create_event = async (
  input: CreateEventInput,
  ctx: CreateEventContext,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    const description = sanitizeOrNull(input.description);
    const coverUrl = input.photos[0] ?? null;

    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO events
         (organizer_id, title, description, cover_url, event_date, time_from, time_to, schedule_mode, schedule)
       VALUES
         (:organizerId, :title, :description, :coverUrl, :eventDate, :timeFrom, :timeTo, :scheduleMode, :schedule)`,
      {
        organizerId: ctx.organizerId,
        title: input.name,
        description,
        coverUrl,
        eventDate: input.date,
        timeFrom: input.timeFrom,
        timeTo: input.timeTo,
        scheduleMode: input.scheduleMode,
        schedule: JSON.stringify(input.schedule),
      },
    );
    const eventId = result.insertId;

    try {
      await writeAudit({
        userId: ctx.organizerId,
        userEmail: ctx.userEmail,
        action: 'create',
        entityType: 'event',
        entityId: eventId,
        dataAfter: { id: eventId },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt create_event nieudany', { err: e, eventId });
    }

    return ok('api.events.created', { id: eventId });
  } catch (error) {
    logger.error('Błąd create_event', { error });
    return fail('api.server.error');
  }
};
