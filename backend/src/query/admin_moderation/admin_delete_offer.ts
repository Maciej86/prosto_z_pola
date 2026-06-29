import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { deletePhotoFiles } from '../../lib/offer-image.js';
import type { AdminEditCtx } from './admin_update_offer.js';
import { autoResolveReportsOnDelete } from '../reports/resolve_reports_for_deletion.js';

interface MetaRow extends RowDataPacket {
  seller_id: number;
  title: string;
}

interface PhotoUrlRow extends RowDataPacket {
  url: string;
}

/**
 * TWARDE usunięcie DOWOLNEJ oferty przez administrację (bez guardu seller_id).
 * Pobiera sellerId+title PRZED usunięciem (trasa Task 8 użyje ich do powiadomienia właściciela).
 * Kasuje pliki zdjęć z dysku analogicznie do delete_offer (FK cascade usuwa wiersze photos).
 * Audyt akcji `hard_delete`.
 */
export const admin_delete_offer = async (
  offerId: number,
  ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ sellerId: number; title: string } | null>> => {
  try {
    const [metaRows] = await pool.execute<MetaRow[]>(
      `SELECT seller_id, title FROM offers WHERE id = :offerId LIMIT 1`,
      { offerId },
    );
    const meta = metaRows[0];
    if (!meta) return fail('api.offers.notFound');

    // Pobierz URL-e zdjęć PRZED kaskadowym usunięciem (FK cascade skasuje wiersze photos).
    const [photoRows] = await pool.execute<PhotoUrlRow[]>(
      `SELECT url FROM photos WHERE offer_id = :offerId`,
      { offerId },
    );

    const [result] = await pool.execute<ResultSetHeader>(
      `DELETE FROM offers WHERE id = :offerId`,
      { offerId },
    );
    if (result.affectedRows === 0) return fail('api.offers.notFound');

    // Kasuj pliki z dysku (po udanym DELETE).
    await Promise.all(photoRows.map((p) => deletePhotoFiles(p.url))).catch((e) => {
      logger.error('Błąd kasowania plików zdjęć przy admin_delete_offer', { err: e, offerId });
    });

    try {
      await writeAudit({
        userId: ctx.adminId,
        userEmail: ctx.userEmail,
        action: 'hard_delete',
        entityType: 'offer',
        entityId: offerId,
        dataBefore: { id: offerId, seller_id: meta.seller_id, title: meta.title },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt admin_delete_offer nieudany', { err: e, offerId });
    }

    await autoResolveReportsOnDelete('offer', offerId, ctx.adminId);
    return ok('api.moderation.deleted', { sellerId: meta.seller_id, title: meta.title });
  } catch (error) {
    logger.error('Błąd admin_delete_offer', { error });
    return fail('api.server.error');
  }
};
