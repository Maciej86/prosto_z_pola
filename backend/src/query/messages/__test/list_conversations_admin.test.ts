import { describe, it, expect, beforeEach } from 'vitest';
import { list_conversations } from '../list_conversations';
import { unread_count } from '../unread_count';
import { send_admin_message } from '../../admin_messages/send_admin_message';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id };
};

describe('list_conversations + wątek administracji', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]);
  });

  it('dołącza wątek administracji z kind=admin i wlicza go do unread', async () => {
    const { adminId, userId } = await ids();
    await send_admin_message(userId, 'witaj', { adminId, userEmail: null });
    const list = await list_conversations(userId);
    const admin = list.find((c) => c.kind === 'admin');
    expect(admin).toBeTruthy();
    expect(admin!.otherRole).toBe('admin');
    expect(admin!.otherDisplayName).toBe(null);
    expect(admin!.unreadCount).toBe(1);
    expect(await unread_count(userId)).toBeGreaterThanOrEqual(1);
  });
});
