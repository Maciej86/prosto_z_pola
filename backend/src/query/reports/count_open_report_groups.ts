import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Liczba różnych treści (content_type+content_id) z ≥1 otwartym zgłoszeniem — do plakietki nawigacji. */
export const count_open_report_groups = async (): Promise<number> => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS c FROM (
       SELECT 1 FROM reports WHERE status = 'open' GROUP BY content_type, content_id
     ) g`,
  );
  return Number((rows[0] as { c: number }).c);
};
