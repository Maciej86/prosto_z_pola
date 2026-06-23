import { describe, it, expect, beforeEach } from 'vitest';
import { get_admin_thread } from '../get_admin_thread';
import { send_admin_message } from '../send_admin_message';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id };
};

describe('get_admin_thread', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]);
  });

  it('zwraca null, gdy wątek nie istnieje', async () => {
    const { userId } = await ids();
    expect(await get_admin_thread(userId, 'user', null)).toBe(null);
  });

  it('zwraca wiadomości najnowsze-pierwsze i oznacza przeczytanie po stronie admina', async () => {
    const { adminId, userId } = await ids();
    await send_admin_message(userId, 'pierwsza', { adminId, userEmail: null });
    const page = await get_admin_thread(userId, 'admin', null);
    expect(page?.items.length).toBe(1);
    expect(page?.items[0].fromAdmin).toBe(true);
    const [[c]] = (await pool.query(`SELECT admin_last_read_at FROM admin_conversations WHERE user_id=?`, [userId])) as [{ admin_last_read_at: string | null }[], unknown];
    expect(c.admin_last_read_at).not.toBe(null);
  });
});
