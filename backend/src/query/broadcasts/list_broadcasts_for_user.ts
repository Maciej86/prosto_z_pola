import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export interface AnnouncementItem {
  id: number;
  subject: string;
  body: string;
  createdAt: string;
  isUnread: boolean;
}

interface Row extends RowDataPacket {
  id: number;
  subject: string;
  body: string;
  createdAt: string | Date;
}

/**
 * Ogłoszenia widoczne dla usera: dopasowanie roli↔audience ORAZ created_at >= users.created_at.
 * isUnread liczone względem announcements_read_at SPRZED aktualizacji; pierwsza strona oznacza przeczytane.
 */
export const list_broadcasts_for_user = async (
  userId: number,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<AnnouncementItem>> => {
  const lim = clampLimit(limit);

  // 1. Dane usera: rola, rejestracja, dotychczasowy znacznik odczytu.
  const [uRows] = await pool.execute<RowDataPacket[]>(
    `SELECT role, created_at AS createdAt, announcements_read_at AS readAt
       FROM users WHERE id = :userId AND blocked_at IS NULL`,
    { userId },
  );
  const u = uRows[0] as { role: string; createdAt: string | Date; readAt: string | Date | null } | undefined;
  if (!u) return { items: [], nextCursor: null };
  const readAt = u.readAt ? new Date(u.readAt) : new Date(u.createdAt); // brak odczytu → próg = rejestracja
  const regCutoff = new Date(u.createdAt);

  // 2. Lista ogłoszeń (rola↔audience + cutoff rejestracji + kursor).
  const params: Record<string, string | number | Date> = { role: u.role, reg: regCutoff };
  let cursorWhere = '';
  if (cursor) {
    cursorWhere = ` AND (b.created_at < :cv OR (b.created_at = :cv AND b.id < :cid))`;
    params.cv = new Date(cursor.value);
    params.cid = cursor.id;
  }
  const [rows] = await pool.execute<Row[]>(
    `SELECT b.id, b.subject, b.body, b.created_at AS createdAt
       FROM broadcasts b
      WHERE b.created_at >= :reg
        AND ( (b.audience = 'all'       AND :role IN ('farmer','customer'))
           OR (b.audience = 'farmers'   AND :role = 'farmer')
           OR (b.audience = 'customers' AND :role = 'customer') )${cursorWhere}
      ORDER BY b.created_at DESC, b.id DESC
      LIMIT ${lim + 1}`,
    params,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const items: AnnouncementItem[] = kept.map((r) => ({
    id: r.id,
    subject: r.subject,
    body: r.body,
    createdAt: new Date(r.createdAt).toISOString(),
    isUnread: new Date(r.createdAt) > readAt,
  }));

  // 3. Pierwsza strona = oznacz przeczytane (po policzeniu isUnread).
  if (cursor === null) {
    await pool.execute<ResultSetHeader>(
      `UPDATE users SET announcements_read_at = NOW() WHERE id = :userId`,
      { userId },
    );
  }

  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), Number(last.id)) : null;
  return { items, nextCursor };
};
