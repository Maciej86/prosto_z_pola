import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { ConversationSummary } from './conversation_select.js';

/** Metadane wątku z perspektywy `me` — tylko tożsamość drugiej strony (bez podglądu/licznika). */
export type ConversationMeta = Pick<
  ConversationSummary,
  'id' | 'otherId' | 'otherDisplayName' | 'otherFarmName' | 'otherAvatarUrl' | 'otherRole'
>;

interface MetaDbRow extends RowDataPacket {
  id: number;
  otherId: number | null;
  otherDisplayName: string | null;
  otherFarmName: string | null;
  otherAvatarUrl: string | null;
  otherRole: ConversationSummary['otherRole'];
}

/**
 * Metadane jednego wątku (tożsamość rozmówcy) z perspektywy `me`. Druga strona wyznaczana
 * CASE jak w `list_conversations`. Zwraca null, gdy wątek nie istnieje lub użytkownik nie jest
 * uczestnikiem (guard jak w `get_messages`; trasa → 404).
 */
export const get_conversation_meta = async (
  conversationId: number,
  me: number,
): Promise<ConversationMeta | null> => {
  const [rows] = await pool.execute<MetaDbRow[]>(
    `SELECT
        c.id AS id,
        CASE WHEN c.customer_id = :me THEN c.farmer_id ELSE c.customer_id END AS otherId,
        ou.display_name AS otherDisplayName,
        ou.farm_name AS otherFarmName,
        ou.avatar_url AS otherAvatarUrl,
        ou.role AS otherRole
       FROM conversations c
       LEFT JOIN users ou ON ou.id = (CASE WHEN c.customer_id = :me THEN c.farmer_id ELSE c.customer_id END)
      WHERE c.id = :id AND (c.customer_id = :me OR c.farmer_id = :me)
      LIMIT 1`,
    { id: conversationId, me },
  );
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    otherId: r.otherId,
    otherDisplayName: r.otherDisplayName,
    otherFarmName: r.otherFarmName,
    otherAvatarUrl: r.otherAvatarUrl,
    otherRole: r.otherRole,
  };
};
