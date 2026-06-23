import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';

export interface SendAdminMessageCtx {
  adminId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Wysyła wiadomość od administracji do użytkownika. Find-or-create wątku po user_id
 * (UNIQUE). Odbiorca musi istnieć i NIE być adminem (administracja nie pisze do administracji).
 * Każda wysyłka → audit_log (admin_message). Całość w transakcji.
 */
export const send_admin_message = async (
  userId: number,
  body: string,
  ctx: SendAdminMessageCtx,
): Promise<ApiEnvelope<{ conversationId: number; messageId: number }>> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [users] = await conn.execute<RowDataPacket[]>(
      `SELECT role FROM users WHERE id = :userId LIMIT 1`,
      { userId },
    );
    const target = users[0];
    if (!target) { await conn.rollback(); return fail('api.admin.userNotFound'); }
    if (target.role === 'admin') { await conn.rollback(); return fail('api.admin.cannotMessageAdmin'); }

    await conn.execute<ResultSetHeader>(
      `INSERT INTO admin_conversations (user_id) VALUES (:userId)
         ON DUPLICATE KEY UPDATE id = id`,
      { userId },
    );
    const [convs] = await conn.execute<RowDataPacket[]>(
      `SELECT id FROM admin_conversations WHERE user_id = :userId LIMIT 1`,
      { userId },
    );
    const conversationId = convs[0]!.id as number;

    const [ins] = await conn.execute<ResultSetHeader>(
      `INSERT INTO admin_messages (admin_conversation_id, from_admin, sender_admin_id, body)
         VALUES (:conversationId, 1, :adminId, :body)`,
      { conversationId, adminId: ctx.adminId, body },
    );
    await conn.execute(
      `UPDATE admin_conversations SET last_message_at = NOW() WHERE id = :conversationId`,
      { conversationId },
    );
    await conn.commit();

    await writeAudit({
      userId: ctx.adminId, userEmail: ctx.userEmail, action: 'admin_message',
      entityType: 'user', entityId: userId, ip: ctx.ip, userAgent: ctx.userAgent,
    });
    return ok('api.admin.messageSent', { conversationId, messageId: ins.insertId });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
