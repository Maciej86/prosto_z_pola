import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';

/**
 * Odpowiedź użytkownika w wątku administracji. Wątek MUSI już istnieć (użytkownik nie
 * inicjuje rozmowy z administracją). Wiadomość: from_admin=0, sender_admin_id=NULL.
 */
export const reply_to_admin = async (
  userId: number,
  body: string,
): Promise<ApiEnvelope<{ conversationId: number; messageId: number }>> => {
  const [convs] = await pool.execute<RowDataPacket[]>(
    `SELECT id FROM admin_conversations WHERE user_id = :userId LIMIT 1`,
    { userId },
  );
  const conv = convs[0];
  if (!conv) return fail('api.messages.conversationNotFound');
  const conversationId = conv.id as number;

  const [ins] = await pool.execute<ResultSetHeader>(
    `INSERT INTO admin_messages (admin_conversation_id, from_admin, sender_admin_id, body)
       VALUES (:conversationId, 0, NULL, :body)`,
    { conversationId, body },
  );
  await pool.execute(
    `UPDATE admin_conversations SET last_message_at = NOW() WHERE id = :conversationId`,
    { conversationId },
  );
  return ok('api.messages.sent', { conversationId, messageId: ins.insertId });
};
