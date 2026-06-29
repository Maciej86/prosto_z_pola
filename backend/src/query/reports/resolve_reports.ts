import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, type ApiEnvelope } from '../../lib/response.js';

/** Domyka (ręcznie) wszystkie OTWARTE zgłoszenia danej treści: status + resolver + czas. */
export const resolve_reports = async (
  contentType: 'offer' | 'event' | 'review',
  contentId: number,
  status: 'resolved' | 'dismissed',
  adminId: number,
): Promise<ApiEnvelope<{ closed: number } | null>> => {
  const [res] = await pool.execute<ResultSetHeader>(
    `UPDATE reports
        SET status = :status, resolved_by = :adminId, resolved_at = NOW()
      WHERE content_type = :ct AND content_id = :cid AND status = 'open'`,
    { status, adminId, ct: contentType, cid: contentId },
  );
  return ok('api.reports.closed', { closed: res.affectedRows });
};
