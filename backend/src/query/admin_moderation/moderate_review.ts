import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { recomputeReputation } from '../reviews/recompute_reputation.js';
import type { AdminEditCtx } from './admin_update_offer.js';

interface ReviewMeta extends RowDataPacket {
  farmer_id: number;
  author_id: number | null;
  farmName: string;
}

const reviewMeta = async (reviewId: number): Promise<{ farmerId: number; authorId: number | null; farmName: string } | null> => {
  const [rows] = await pool.execute<ReviewMeta[]>(
    `SELECT rv.farmer_id, rv.author_id,
            COALESCE(NULLIF(f.farm_name, ''), f.display_name) AS farmName
       FROM reviews rv JOIN users f ON f.id = rv.farmer_id
      WHERE rv.id = :reviewId LIMIT 1`,
    { reviewId },
  );
  const r = rows[0];
  return r ? { farmerId: r.farmer_id, authorId: r.author_id, farmName: r.farmName } : null;
};

/** Ukrywa opinię moderacyjnie: moderated_by = admin, recompute liczników (wyklucza ukryte). Zwraca authorId+farmName do powiadomienia. */
export const moderate_hide_review = async (
  reviewId: number, ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number; authorId: number | null; farmName: string } | null>> => {
  const meta = await reviewMeta(reviewId);
  if (!meta) return fail('api.reviews.notFound');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(`SELECT id FROM users WHERE id = :f FOR UPDATE`, { f: meta.farmerId });
    await conn.execute<ResultSetHeader>(
      `UPDATE reviews SET moderated_by = :adminId, moderated_at = NOW() WHERE id = :reviewId`,
      { adminId: ctx.adminId, reviewId },
    );
    await recomputeReputation(conn, meta.farmerId);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }

  try {
    await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_hide',
      entityType: 'review', entityId: reviewId, ip: ctx.ip, userAgent: ctx.userAgent });
  } catch (e) {
    logger.error('Audyt moderate_hide_review nieudany', { err: e, reviewId });
  }
  return ok('api.moderation.hidden', { id: reviewId, authorId: meta.authorId, farmName: meta.farmName });
};

/** Przywraca opinię: czyści moderated_by, recompute liczników. */
export const moderate_restore_review = async (
  reviewId: number, ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  const meta = await reviewMeta(reviewId);
  if (!meta) return fail('api.reviews.notFound');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(`SELECT id FROM users WHERE id = :f FOR UPDATE`, { f: meta.farmerId });
    await conn.execute<ResultSetHeader>(
      `UPDATE reviews SET moderated_by = NULL, moderated_at = NULL WHERE id = :reviewId`,
      { reviewId },
    );
    await recomputeReputation(conn, meta.farmerId);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }

  try {
    await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_restore',
      entityType: 'review', entityId: reviewId, ip: ctx.ip, userAgent: ctx.userAgent });
  } catch (e) {
    logger.error('Audyt moderate_restore_review nieudany', { err: e, reviewId });
  }
  return ok('api.moderation.restored', { id: reviewId });
};
