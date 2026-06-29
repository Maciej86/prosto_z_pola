import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { AdminEditCtx } from './admin_update_offer.js';
import { autoResolveReportsOnDelete } from '../reports/resolve_reports_for_deletion.js';

interface MetaRow extends RowDataPacket {
  organizer_id: number;
  title: string;
}

/**
 * TWARDE usunięcie DOWOLNEGO wydarzenia przez administrację (bez guardu organizer_id).
 * Pobiera organizerId+title PRZED usunięciem (trasa użyje ich do powiadomienia).
 * Pliku cover NIE kasuje (spójnie z `delete_event`). Audyt `hard_delete`.
 */
export const admin_delete_event = async (
  eventId: number,
  ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ organizerId: number; title: string } | null>> => {
  try {
    const [metaRows] = await pool.execute<MetaRow[]>(
      `SELECT organizer_id, title FROM events WHERE id = :eventId LIMIT 1`,
      { eventId },
    );
    const meta = metaRows[0];
    if (!meta) return fail('api.events.notFound');

    const [result] = await pool.execute<ResultSetHeader>(
      `DELETE FROM events WHERE id = :eventId`,
      { eventId },
    );
    if (result.affectedRows === 0) return fail('api.events.notFound');

    try {
      await writeAudit({
        userId: ctx.adminId, userEmail: ctx.userEmail, action: 'hard_delete',
        entityType: 'event', entityId: eventId,
        dataBefore: { id: eventId, organizer_id: meta.organizer_id, title: meta.title },
        ip: ctx.ip, userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt admin_delete_event nieudany', { err: e, eventId });
    }

    await autoResolveReportsOnDelete('event', eventId, ctx.adminId);
    return ok('api.moderation.deleted', { organizerId: meta.organizer_id, title: meta.title });
  } catch (error) {
    logger.error('Błąd admin_delete_event', { error });
    return fail('api.server.error');
  }
};
