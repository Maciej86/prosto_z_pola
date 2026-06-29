import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface ReportRow {
  id: number;
  reporterName: string | null;
  reason: string;
  comment: string | null;
  status: string;
  createdAt: string;
}

interface DbRow extends RowDataPacket {
  id: number;
  reporterName: string | null;
  reason: string;
  comment: string | null;
  status: string;
  createdAt: string | Date;
}

/** Pojedyncze zgłoszenia danej treści (do rozwinięcia w kolejce), najnowsze pierwsze. */
export const list_reports_for_content = async (
  contentType: 'offer' | 'event' | 'review',
  contentId: number,
): Promise<ReportRow[]> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT r.id, u.display_name AS reporterName, r.reason, r.comment, r.status, r.created_at AS createdAt
       FROM reports r LEFT JOIN users u ON u.id = r.reporter_id
      WHERE r.content_type = :ct AND r.content_id = :cid
      ORDER BY r.created_at DESC, r.id DESC`,
    { ct: contentType, cid: contentId },
  );
  return rows.map((r) => ({
    id: r.id,
    reporterName: r.reporterName,
    reason: r.reason,
    comment: r.comment,
    status: r.status,
    createdAt: new Date(r.createdAt).toISOString(),
  }));
};
