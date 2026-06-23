import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export interface AdminConversationSummary {
  userId: number;
  userDisplayName: string | null;
  userRole: 'farmer' | 'customer' | null;
  lastBody: string | null;
  lastFromAdmin: boolean | null;
  lastSenderAdminName: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

interface Row extends RowDataPacket {
  id: number;
  userId: number;
  userDisplayName: string | null;
  userRole: 'farmer' | 'customer' | null;
  lastBody: string | null;
  lastFromAdmin: number | null;
  lastSenderAdminName: string | null;
  lastMessageAt: string | Date | null;
  unreadCount: number;
}

/**
 * Lista wątków administracji (panel admina), kursor po (last_message_at, id) malejąco.
 * unreadCount = wiadomości od użytkownika (from_admin=0) nowsze niż admin_last_read_at.
 */
export const list_admin_conversations = async (
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<AdminConversationSummary>> => {
  const lim = clampLimit(limit);
  const cur = cursor
    ? { sql: ' AND (c.last_message_at < :cv OR (c.last_message_at = :cv AND c.id < :cid))', params: { cv: new Date(cursor.value), cid: cursor.id } }
    : { sql: '', params: {} as Record<string, unknown> };

  const [rows] = await pool.execute<Row[]>(
    `SELECT c.id AS id, c.user_id AS userId, u.display_name AS userDisplayName, u.role AS userRole,
            lm.body AS lastBody, lm.from_admin AS lastFromAdmin, au.display_name AS lastSenderAdminName,
            c.last_message_at AS lastMessageAt,
            (SELECT COUNT(*) FROM admin_messages m
               WHERE m.admin_conversation_id = c.id AND m.from_admin = 0
                 AND (c.admin_last_read_at IS NULL OR m.created_at > c.admin_last_read_at)) AS unreadCount
       FROM admin_conversations c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN admin_messages lm ON lm.id = (
         SELECT m2.id FROM admin_messages m2 WHERE m2.admin_conversation_id = c.id
          ORDER BY m2.created_at DESC, m2.id DESC LIMIT 1
       )
       LEFT JOIN users au ON au.id = lm.sender_admin_id
      WHERE c.last_message_at IS NOT NULL${cur.sql}
      ORDER BY (unreadCount > 0) DESC, c.last_message_at DESC, c.id DESC
      LIMIT ${lim + 1}`,
    { ...cur.params } as Record<string, string | number | boolean | Date | null>,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1] as Row | undefined;
  const items: AdminConversationSummary[] = kept.map((r) => ({
    userId: r.userId,
    userDisplayName: r.userDisplayName,
    userRole: r.userRole,
    lastBody: r.lastBody,
    lastFromAdmin: r.lastFromAdmin === null ? null : r.lastFromAdmin === 1,
    lastSenderAdminName: r.lastSenderAdminName,
    lastMessageAt: r.lastMessageAt ? new Date(r.lastMessageAt).toISOString() : null,
    unreadCount: Number(r.unreadCount),
  }));
  const nextCursor =
    hasMore && last?.lastMessageAt ? encodeCursor(new Date(last.lastMessageAt).toISOString(), last.id) : null;
  return { items, nextCursor };
};
