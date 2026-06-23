import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';
import { collectMentionIds, fetchOfferTitles } from '../messages/conversation_select.js';
import { mapAdminMessageRows, type AdminMessageDbRow, type AdminThreadMessage } from './admin_thread_select.js';

export type ThreadSide = 'admin' | 'user';

/**
 * Historia wątku administracji danego użytkownika (najnowsze pierwsze, kursor po created_at,id).
 * Zwraca null, gdy wątek nie istnieje. Read-mark TYLKO przy najnowszej stronie (cursor === null):
 * strona 'admin' → admin_last_read_at, 'user' → user_last_read_at.
 */
export const get_admin_thread = async (
  userId: number,
  side: ThreadSide,
  cursor: Cursor | null = null,
  limit = 30,
): Promise<Page<AdminThreadMessage> | null> => {
  const [convs] = await pool.execute<RowDataPacket[]>(
    `SELECT id FROM admin_conversations WHERE user_id = :userId LIMIT 1`,
    { userId },
  );
  const conv = convs[0];
  if (!conv) return null;
  const conversationId = conv.id as number;

  const lim = clampLimit(limit);
  const cur = cursor
    ? { sql: ' AND (m.created_at < :cv OR (m.created_at = :cv AND m.id < :cid))', params: { cv: new Date(cursor.value), cid: cursor.id } }
    : { sql: '', params: {} as Record<string, unknown> };

  const [rows] = await pool.execute<AdminMessageDbRow[]>(
    `SELECT m.id AS id, m.from_admin AS fromAdmin, m.sender_admin_id AS senderAdminId,
            au.display_name AS senderAdminName, m.body AS body, m.created_at AS createdAt
       FROM admin_messages m
       LEFT JOIN users au ON au.id = m.sender_admin_id
      WHERE m.admin_conversation_id = :conversationId${cur.sql}
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ${lim + 1}`,
    { conversationId, ...cur.params },
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const titles = await fetchOfferTitles(collectMentionIds(kept.map((r) => r.body)));
  const items = mapAdminMessageRows(kept, side === 'admin', titles);
  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), last.id) : null;

  if (cursor === null) {
    const column = side === 'admin' ? 'admin_last_read_at' : 'user_last_read_at';
    await pool.execute<ResultSetHeader>(
      `UPDATE admin_conversations SET ${column} = NOW() WHERE id = :conversationId`,
      { conversationId },
    );
  }
  return { items, nextCursor };
};
