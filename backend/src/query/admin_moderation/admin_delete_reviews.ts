import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { recomputeReputation } from '../reviews/recompute_reputation.js';
import type { AdminEditCtx } from './admin_update_offer.js';
import { autoResolveReportsOnDelete } from '../reports/resolve_reports_for_deletion.js';

/**
 * Twarde usunięcie opinii (pojedyncze lub masowe). Usuwa wiersze o podanych id,
 * przelicza liczniki reputacji dla KAŻDEGO dotkniętego rolnika i pisze audyt
 * `hard_delete`/`review` per usuniętą opinię. Cicho — bez powiadomień (czyszczenie spamu).
 */
export const admin_delete_reviews = async (
  ids: number[], ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ deleted: number } | null>> => {
  if (ids.length === 0) return fail('api.validation.failed');

  const placeholders = ids.map((_, i) => `:id${i}`).join(', ');
  const idParams = Object.fromEntries(ids.map((id, i) => [`id${i}`, id]));

  const conn = await pool.getConnection();
  let deleted = 0;
  // Tylko id faktycznie istniejące (przed DELETE) — audytujemy wyłącznie je, żeby
  // nie tworzyć fałszywych wpisów hard_delete dla id, których nie było w bazie.
  let existingIds: number[] = [];
  try {
    await conn.beginTransaction();
    // Wiersze do usunięcia: id (do audytu) + farmer_id (do recompute po usunięciu).
    const [fr] = await conn.execute<RowDataPacket[]>(
      `SELECT id, farmer_id FROM reviews WHERE id IN (${placeholders})`, idParams,
    );
    const rows = fr as { id: number; farmer_id: number }[];
    existingIds = rows.map((r) => r.id);
    const farmerIds = [...new Set(rows.map((r) => r.farmer_id))];

    // Blokujemy wiersze rolników (serializacja liczników), posortowane dla determinizmu.
    for (const f of [...farmerIds].sort((a, b) => a - b)) {
      await conn.execute(`SELECT id FROM users WHERE id = :f FOR UPDATE`, { f });
    }

    const [res] = await conn.execute<ResultSetHeader>(
      `DELETE FROM reviews WHERE id IN (${placeholders})`, idParams,
    );
    deleted = res.affectedRows;

    for (const f of farmerIds) await recomputeReputation(conn, f);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }

  for (const id of existingIds) {
    try {
      await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'hard_delete',
        entityType: 'review', entityId: id, ip: ctx.ip, userAgent: ctx.userAgent });
    } catch (e) {
      logger.error('Audyt hard_delete review nieudany', { err: e, id });
    }
  }
  for (const id of existingIds) await autoResolveReportsOnDelete('review', id, ctx.adminId);
  return ok('api.moderation.deleted', { deleted });
};
