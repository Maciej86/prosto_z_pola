import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { has_location } from '../users/has_location.js';
import type { AdminEditCtx } from './admin_update_offer.js';

interface OfferMeta extends RowDataPacket {
  seller_id: number;
  title: string;
  moderated_prev_status: string | null;
}

const offerMeta = async (offerId: number): Promise<{ sellerId: number; title: string; moderatedPrevStatus: string | null } | null> => {
  const [rows] = await pool.execute<OfferMeta[]>(
    `SELECT seller_id, title, moderated_prev_status FROM offers WHERE id = :offerId LIMIT 1`, { offerId });
  const r = rows[0];
  return r ? { sellerId: r.seller_id, title: r.title, moderatedPrevStatus: r.moderated_prev_status } : null;
};

/** Ukrywa ofertę moderacyjnie: archived + moderated_by = admin. Zapamiętuje bieżący status w moderated_prev_status. Zwraca sellerId+title do powiadomienia. */
export const moderate_hide_offer = async (
  offerId: number, ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number; sellerId: number; title: string } | null>> => {
  const meta = await offerMeta(offerId);
  if (!meta) return fail('api.offers.notFound');
  await pool.execute<ResultSetHeader>(
    `UPDATE offers
        SET moderated_prev_status = status, status = 'archived',
            archived_at = NOW(), archived_reason = 'manual', moderated_by = :adminId
      WHERE id = :offerId`,
    { offerId, adminId: ctx.adminId });
  try {
    await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_hide',
      entityType: 'offer', entityId: offerId, ip: ctx.ip, userAgent: ctx.userAgent });
  } catch (e) {
    logger.error('Audyt moderate_hide_offer nieudany', { err: e, offerId });
  }
  return ok('api.moderation.hidden', { id: offerId, sellerId: meta.sellerId, title: meta.title });
};

/** Przywraca ofertę: czyści moderated_by i moderated_prev_status, przywraca poprzedni status (lub 'active' jako fallback).
 *  Jeśli target = 'active' — sprawdza lokalizację rolnika (mirror restore_offer). */
export const moderate_restore_offer = async (
  offerId: number, ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number; sellerId: number; title: string } | null>> => {
  const meta = await offerMeta(offerId);
  if (!meta) return fail('api.offers.notFound');

  const target = meta.moderatedPrevStatus ?? 'active';

  if (target === 'active') {
    if (!(await has_location(meta.sellerId))) {
      return fail('api.offers.locationRequired');
    }
  }

  if (target === 'active') {
    await pool.execute<ResultSetHeader>(
      `UPDATE offers
          SET status = 'active',
              moderated_by = NULL, moderated_prev_status = NULL,
              archived_at = NULL, archived_reason = NULL,
              published_at = COALESCE(published_at, NOW()),
              expires_at = CASE
                WHEN duration_days IS NOT NULL THEN DATE_ADD(NOW(), INTERVAL duration_days DAY)
                ELSE expires_at
              END
        WHERE id = :offerId`,
      { offerId });
  } else {
    await pool.execute<ResultSetHeader>(
      `UPDATE offers
          SET status = :target,
              moderated_by = NULL, moderated_prev_status = NULL,
              archived_at = NULL, archived_reason = NULL
        WHERE id = :offerId`,
      { offerId, target });
  }

  try {
    await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_restore',
      entityType: 'offer', entityId: offerId, ip: ctx.ip, userAgent: ctx.userAgent });
  } catch (e) {
    logger.error('Audyt moderate_restore_offer nieudany', { err: e, offerId });
  }
  return ok('api.moderation.restored', { id: offerId, sellerId: meta.sellerId, title: meta.title });
};
