import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { AdminEditCtx } from './admin_update_offer.js';

interface EventMeta extends RowDataPacket {
  organizer_id: number;
  title: string;
  moderated_prev_hidden: number | null;
}

const eventMeta = async (
  eventId: number,
): Promise<{ organizerId: number; title: string; prevHidden: number | null } | null> => {
  const [rows] = await pool.execute<EventMeta[]>(
    `SELECT organizer_id, title, moderated_prev_hidden FROM events WHERE id = :eventId LIMIT 1`,
    { eventId },
  );
  const r = rows[0];
  return r ? { organizerId: r.organizer_id, title: r.title, prevHidden: r.moderated_prev_hidden } : null;
};

/** Ukrywa wydarzenie moderacyjnie: hidden_at=NOW + moderated_by=admin. Zapamiętuje, czy było już ukryte. */
export const moderate_hide_event = async (
  eventId: number,
  ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number; organizerId: number; title: string } | null>> => {
  const meta = await eventMeta(eventId);
  if (!meta) return fail('api.events.notFound');

  await pool.execute<ResultSetHeader>(
    `UPDATE events
        SET moderated_prev_hidden = (hidden_at IS NOT NULL),
            hidden_at = NOW(),
            moderated_by = :adminId
      WHERE id = :eventId`,
    { eventId, adminId: ctx.adminId },
  );

  try {
    await writeAudit({
      userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_hide',
      entityType: 'event', entityId: eventId, ip: ctx.ip, userAgent: ctx.userAgent,
    });
  } catch (e) {
    logger.error('Audyt moderate_hide_event nieudany', { err: e, eventId });
  }
  return ok('api.moderation.hidden', { id: eventId, organizerId: meta.organizerId, title: meta.title });
};

/** Przywraca: czyści moderated_by + moderated_prev_hidden; hidden_at wraca DOKŁADNIE — jeśli rolnik ukrył przed moderacją, zostaje ukryte. */
export const moderate_restore_event = async (
  eventId: number,
  ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number; organizerId: number; title: string } | null>> => {
  const meta = await eventMeta(eventId);
  if (!meta) return fail('api.events.notFound');

  await pool.execute<ResultSetHeader>(
    `UPDATE events
        SET hidden_at = IF(moderated_prev_hidden = 1, hidden_at, NULL),
            moderated_by = NULL,
            moderated_prev_hidden = NULL
      WHERE id = :eventId`,
    { eventId },
  );

  try {
    await writeAudit({
      userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_restore',
      entityType: 'event', entityId: eventId, ip: ctx.ip, userAgent: ctx.userAgent,
    });
  } catch (e) {
    logger.error('Audyt moderate_restore_event nieudany', { err: e, eventId });
  }
  return ok('api.moderation.restored', { id: eventId, organizerId: meta.organizerId, title: meta.title });
};
