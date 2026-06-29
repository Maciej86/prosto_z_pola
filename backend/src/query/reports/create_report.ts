import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { CreateReportInput } from '../../config/schemas.js';

const OWNER_SQL: Record<CreateReportInput['contentType'], string> = {
  offer: 'SELECT seller_id AS owner FROM offers WHERE id = :id',
  event: 'SELECT organizer_id AS owner FROM events WHERE id = :id',
  review: 'SELECT author_id AS owner FROM reviews WHERE id = :id',
};

/**
 * Tworzy zgłoszenie treści (offer/event/review). Waliduje istnienie treści, blokuje
 * zgłoszenie własnej treści i deduplikuje (jedno OTWARTE zgłoszenie na parę reporter+treść).
 */
export const create_report = async (
  input: CreateReportInput,
  reporterId: number,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  // 1. Istnienie treści + właściciel.
  const [ownerRows] = await pool.execute<RowDataPacket[]>(OWNER_SQL[input.contentType], { id: input.contentId });
  const ownerRow = ownerRows[0] as { owner: number | null } | undefined;
  if (!ownerRow) return fail('api.reports.contentNotFound');

  // 2. Blok własnej treści.
  if (ownerRow.owner === reporterId) return fail('api.reports.ownContent');

  // 3. Dedup (otwarte zgłoszenie tej pary).
  const [dup] = await pool.execute<RowDataPacket[]>(
    `SELECT 1 FROM reports
      WHERE reporter_id = :reporterId AND content_type = :ct AND content_id = :cid AND status = 'open'
      LIMIT 1`,
    { reporterId, ct: input.contentType, cid: input.contentId },
  );
  if (dup.length > 0) return fail('api.reports.alreadyReported');

  // 4. Insert.
  const [res] = await pool.execute<ResultSetHeader>(
    `INSERT INTO reports (reporter_id, content_type, content_id, reason, comment, status)
     VALUES (:reporterId, :ct, :cid, :reason, :comment, 'open')`,
    { reporterId, ct: input.contentType, cid: input.contentId, reason: input.reason, comment: input.comment?.trim() || null },
  );
  return ok('api.reports.created', { id: res.insertId });
};
