import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { ConversationSummary } from './conversation_select.js';

interface SummaryDbRow extends RowDataPacket {
  id: number;
  otherId: number | null;
  otherDisplayName: string | null;
  otherFarmName: string | null;
  otherAvatarUrl: string | null;
  otherRole: ConversationSummary['otherRole'];
  lastBody: string | null;
  lastSenderId: number | null;
  lastMessageAt: string | Date | null;
  unreadCount: number;
}

/**
 * Lista czatów zalogowanego użytkownika. Dla każdego: druga strona, podgląd ostatniej
 * wiadomości i liczba nieprzeczytanych (wiadomości od drugiej strony nowsze niż mój
 * *_last_read_at). Sort: NIEPRZECZYTANE najpierw, potem po dacie ostatniej wiadomości.
 * Bez paginacji (cap 200) — realnie wątków jest mało.
 */
export const list_conversations = async (me: number): Promise<ConversationSummary[]> => {
  const [rows] = await pool.execute<SummaryDbRow[]>(
    `SELECT
        c.id AS id,
        CASE WHEN c.customer_id = :me THEN c.farmer_id ELSE c.customer_id END AS otherId,
        ou.display_name AS otherDisplayName,
        ou.farm_name AS otherFarmName,
        ou.avatar_url AS otherAvatarUrl,
        ou.role AS otherRole,
        lm.body AS lastBody,
        lm.sender_id AS lastSenderId,
        c.last_message_at AS lastMessageAt,
        (SELECT COUNT(*) FROM messages m
           WHERE m.conversation_id = c.id
             AND m.sender_id <> :me
             AND ((c.customer_id = :me AND (c.customer_last_read_at IS NULL OR m.created_at > c.customer_last_read_at))
               OR (c.farmer_id   = :me AND (c.farmer_last_read_at   IS NULL OR m.created_at > c.farmer_last_read_at)))
        ) AS unreadCount
       FROM conversations c
       LEFT JOIN users ou ON ou.id = (CASE WHEN c.customer_id = :me THEN c.farmer_id ELSE c.customer_id END)
       LEFT JOIN messages lm ON lm.id = (
         SELECT m2.id FROM messages m2 WHERE m2.conversation_id = c.id
          ORDER BY m2.created_at DESC, m2.id DESC LIMIT 1
       )
      WHERE c.customer_id = :me OR c.farmer_id = :me
      ORDER BY (unreadCount > 0) DESC, c.last_message_at DESC, c.id DESC
      LIMIT 200`,
    { me },
  );
  return rows.map((r) => ({
    id: r.id,
    otherId: r.otherId,
    otherDisplayName: r.otherDisplayName,
    otherFarmName: r.otherFarmName,
    otherAvatarUrl: r.otherAvatarUrl,
    otherRole: r.otherRole,
    lastBody: r.lastBody,
    lastSenderId: r.lastSenderId,
    lastMessageAt: r.lastMessageAt ? new Date(r.lastMessageAt).toISOString() : null,
    unreadCount: Number(r.unreadCount),
  }));
};
