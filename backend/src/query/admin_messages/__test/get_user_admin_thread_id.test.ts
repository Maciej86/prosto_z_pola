import { describe, it, expect, beforeEach } from 'vitest';
import { has_admin_thread } from '../get_user_admin_thread_id';
import { send_admin_message } from '../send_admin_message';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id };
};

describe('has_admin_thread', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]);
  });
  it('false bez wątku, true po wysłaniu', async () => {
    const { adminId, userId } = await ids();
    expect(await has_admin_thread(userId)).toBe(false);
    await send_admin_message(userId, 'x', { adminId, userEmail: null });
    expect(await has_admin_thread(userId)).toBe(true);
  });
});
