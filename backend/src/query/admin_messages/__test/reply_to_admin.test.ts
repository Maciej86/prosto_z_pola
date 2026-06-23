import { describe, it, expect, beforeEach } from 'vitest';
import { reply_to_admin } from '../reply_to_admin';
import { send_admin_message } from '../send_admin_message';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id };
};

describe('reply_to_admin', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]);
  });

  it('odmawia, gdy użytkownik nie ma wątku z administracją', async () => {
    const { userId } = await ids();
    const env = await reply_to_admin(userId, 'cześć');
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.messages.conversationNotFound');
  });

  it('dodaje odpowiedź użytkownika (from_admin=0) w istniejącym wątku', async () => {
    const { adminId, userId } = await ids();
    await send_admin_message(userId, 'pytanie', { adminId, userEmail: null });
    const env = await reply_to_admin(userId, 'odpowiedź');
    expect(env.error).toBe(false);
    const [[m]] = (await pool.query(`SELECT from_admin, sender_admin_id FROM admin_messages WHERE id=?`, [env.data!.messageId])) as [{ from_admin: number; sender_admin_id: number | null }[], unknown];
    expect(m.from_admin).toBe(0);
    expect(m.sender_admin_id).toBe(null);
  });
});
