import { describe, it, expect, beforeEach } from 'vitest';
import { list_admin_conversations } from '../list_admin_conversations';
import { send_admin_message } from '../send_admin_message';
import { reply_to_admin } from '../reply_to_admin';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id };
};

describe('list_admin_conversations', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]);
  });

  it('zwraca wątek z podglądem ostatniej wiadomości i nickiem nadawcy-admina', async () => {
    const { adminId, userId } = await ids();
    await send_admin_message(userId, 'ostatnia', { adminId, userEmail: null });
    const page = await list_admin_conversations(null);
    const item = page.items.find((c) => c.userId === userId);
    expect(item).toBeTruthy();
    expect(item!.lastBody).toBe('ostatnia');
    expect(item!.lastFromAdmin).toBe(true);
    expect(item!.lastSenderAdminName).toBeTruthy();
  });

  it('liczy nieprzeczytane od użytkownika (from_admin=0) ponad admin_last_read_at', async () => {
    const { adminId, userId } = await ids();
    await send_admin_message(userId, 'zagadnienie', { adminId, userEmail: null }); // admin pisze (nie liczy się)
    await reply_to_admin(userId, 'odpowiedź usera');                                // user pisze (liczy się)
    const page = await list_admin_conversations(null);
    const item = page.items.find((c) => c.userId === userId);
    expect(item!.unreadCount).toBe(1);
  });
});
