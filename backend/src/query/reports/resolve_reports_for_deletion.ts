import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';

/**
 * Best-effort: po twardym usunięciu treści domyka jej OTWARTE zgłoszenia (status 'resolved').
 * Łyka błędy (treść i tak usunięta) — nie wolno wywrócić akcji usunięcia.
 */
export const autoResolveReportsOnDelete = async (
  contentType: 'offer' | 'event' | 'review',
  contentId: number,
  adminId: number,
): Promise<void> => {
  try {
    await pool.execute<ResultSetHeader>(
      `UPDATE reports SET status = 'resolved', resolved_by = :adminId, resolved_at = NOW()
       WHERE content_type = :ct AND content_id = :cid AND status = 'open'`,
      { adminId, ct: contentType, cid: contentId },
    );
  } catch (e) {
    logger.error('autoResolveReportsOnDelete nieudane', { err: e, contentType, contentId });
  }
};
