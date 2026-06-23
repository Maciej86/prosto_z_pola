import { describe, it, expect, beforeEach } from 'vitest';
import { send_admin_message } from '../send_admin_message';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id }; // funkcja nie sprawdza roli nadawcy (to robi middleware)
};

describe('send_admin_message', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]); // czysty start (CASCADE czyści wiadomości)
  });

  it('tworzy wątek i wiadomość od administracji', async () => {
    const { adminId, userId } = await ids();
    const env = await send_admin_message(userId, 'Witaj', { adminId, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.conversationId).toBeGreaterThan(0);
    const [[m]] = (await pool.query(`SELECT from_admin, sender_admin_id, body FROM admin_messages WHERE id=?`, [env.data!.messageId])) as [{ from_admin: number; sender_admin_id: number; body: string }[], unknown];
    expect(m.from_admin).toBe(1);
    expect(m.sender_admin_id).toBe(adminId);
    expect(m.body).toBe('Witaj');
  });

  it('druga wysyłka NIE tworzy drugiego wątku (find-or-create)', async () => {
    const { adminId, userId } = await ids();
    const a = await send_admin_message(userId, 'pierwsza', { adminId, userEmail: null });
    const b = await send_admin_message(userId, 'druga', { adminId, userEmail: null });
    expect(b.data?.conversationId).toBe(a.data?.conversationId);
  });

  it('odmawia wysyłki do nieistniejącego usera', async () => {
    const { adminId } = await ids();
    const env = await send_admin_message(999999999, 'x', { adminId, userEmail: null });
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.admin.userNotFound');
  });
});
