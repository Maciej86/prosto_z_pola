import { describe, it, expect } from 'vitest';
import { pool } from '../../../db/pool';
import { send_admin_message } from '../../admin_messages/send_admin_message';
import { delete_account } from '../delete_account';

describe('delete_account — wątek administracji (CASCADE)', () => {
  it('usuwa admin_conversations i admin_messages skasowanego użytkownika', async () => {
    // utwórz jednorazowego usera-klienta
    const [r] = await pool.execute(
      `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, email_verified_at)
       VALUES ('tmp-del@prostozpola.local','x','customer','TmpDel','tmpdel', NOW())`,
    );
    const userId = (r as { insertId: number }).insertId;
    const [[admin]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    await send_admin_message(userId, 'hej', { adminId: admin.id, userEmail: null });

    await delete_account(userId);

    const [conv] = (await pool.query(`SELECT id FROM admin_conversations WHERE user_id=?`, [userId])) as [unknown[], unknown];
    expect(conv.length).toBe(0);
  });
});
