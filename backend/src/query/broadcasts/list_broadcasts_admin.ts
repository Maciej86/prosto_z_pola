import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export interface BroadcastAdmin {
  id: number;
  audience: 'all' | 'farmers' | 'customers';
  subject: string;
  body: string;
  createdAt: string;
  createdByName: string | null;
}

interface Row extends RowDataPacket {
  id: number;
  audience: 'all' | 'farmers' | 'customers';
  subject: string;
  body: string;
  createdAt: string | Date;
  createdByName: string | null;
}

/** Historia ogłoszeń dla panelu admina, najnowsze pierwsze, kursor po (created_at, id). */
export const list_broadcasts_admin = async (
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<BroadcastAdmin>> => {
  const lim = clampLimit(limit);
  const params: Record<string, string | number | Date> = {};
  let where = '';
  if (cursor) {
    where = ` WHERE b.created_at < :cv OR (b.created_at = :cv AND b.id < :cid)`;
    params.cv = new Date(cursor.value);
    params.cid = cursor.id;
  }
  const [rows] = await pool.execute<Row[]>(
    `SELECT b.id, b.audience, b.subject, b.body, b.created_at AS createdAt,
            u.display_name AS createdByName
       FROM broadcasts b
       LEFT JOIN users u ON u.id = b.created_by${where}
      ORDER BY b.created_at DESC, b.id DESC
      LIMIT ${lim + 1}`,
    params,
  );
  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const items: BroadcastAdmin[] = kept.map((r) => ({
    id: r.id,
    audience: r.audience,
    subject: r.subject,
    body: r.body,
    createdAt: new Date(r.createdAt).toISOString(),
    createdByName: r.createdByName,
  }));
  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), Number(last.id)) : null;
  return { items, nextCursor };
};
