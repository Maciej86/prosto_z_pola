import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';
import {
  collectMentionIds,
  fetchOfferTitles,
  mapMessageRows,
  type MessageDbRow,
  type MessageRow,
} from './conversation_select.js';

interface ConvRow extends RowDataPacket {
  customer_id: number;
  farmer_id: number;
}

/**
 * Historia czatu, najnowsze pierwsze, stronami (kursor po created_at,id). Tylko uczestnik.
 * Skutek uboczny: ustawia mój *_last_read_at = NOW() — ale TYLKO przy pobieraniu pierwszej
 * (najnowszej) strony, czyli `cursor === null`. Doładowanie starszych (`loadOlder`, cursor≠null)
 * NIE oznacza przeczytania, inaczej skasowałoby nieprzeczytane, których user jeszcze nie zobaczył.
 * Zwraca null, gdy wątek nie istnieje lub użytkownik nie jest uczestnikiem (trasa → 404).
 */
export const get_messages = async (
  conversationId: number,
  me: number,
  cursor: Cursor | null = null,
  limit = 30,
): Promise<Page<MessageRow> | null> => {
  const [convs] = await pool.execute<ConvRow[]>(
    `SELECT customer_id, farmer_id FROM conversations WHERE id = :id LIMIT 1`,
    { id: conversationId },
  );
  const c = convs[0];
  if (!c || (c.customer_id !== me && c.farmer_id !== me)) return null;

  const lim = clampLimit(limit);
  const cur = cursor
    ? {
        sql: ' AND (m.created_at < :cv OR (m.created_at = :cv AND m.id < :cid))',
        params: { cv: new Date(cursor.value), cid: cursor.id },
      }
    : { sql: '', params: {} as Record<string, unknown> };

  const [rows] = await pool.execute<MessageDbRow[]>(
    `SELECT m.id AS id, m.conversation_id AS conversationId, m.sender_id AS senderId,
            m.body AS body, m.created_at AS createdAt
       FROM messages m
      WHERE m.conversation_id = :conversationId${cur.sql}
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ${lim + 1}`,
    { conversationId, ...cur.params },
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const titles = await fetchOfferTitles(collectMentionIds(kept.map((r) => r.body)));
  const items = mapMessageRows(kept, titles);
  const last = kept[kept.length - 1];
  const nextCursor =
    hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), last.id) : null;

  // Oznacz jako przeczytane TYLKO przy najnowszej stronie (cursor === null). Przy doładowaniu
  // starszych nie ruszamy last_read — inaczej skasowalibyśmy nieprzeczytane nowsze wiadomości.
  if (cursor === null) {
    const column = c.customer_id === me ? 'customer_last_read_at' : 'farmer_last_read_at';
    await pool.execute<ResultSetHeader>(
      `UPDATE conversations SET ${column} = NOW() WHERE id = :id`,
      { id: conversationId },
    );
  }

  return { items, nextCursor };
};
