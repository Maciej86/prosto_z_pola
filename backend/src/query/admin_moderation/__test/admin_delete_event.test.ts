import { describe, it, expect } from 'vitest';
import { pool } from '../../../db/pool';
import { admin_delete_event } from '../admin_delete_event';

describe('admin_delete_event', () => {
  it('usuwa CUDZE wydarzenie i zwraca organizerId+title', async () => {
    const [[org]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    if (!org) throw new Error('Brak testera w bazie dev');
    const [r] = (await pool.execute(
      `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule)
       VALUES (?, 'Do usunięcia', CURDATE(), 'loose', '[]')`,
      [org.id],
    )) as [{ insertId: number }, unknown];
    const id = r.insertId;

    const env = await admin_delete_event(id, { adminId: 1, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.organizerId).toBe(org.id);
    expect(env.data?.title).toBe('Do usunięcia');
    const [[gone]] = (await pool.query(`SELECT id FROM events WHERE id=?`, [id])) as [{ id: number }[], unknown];
    expect(gone).toBeUndefined();
  });

  it('nieistniejące → notFound', async () => {
    const env = await admin_delete_event(999_999_999, { adminId: 1, userEmail: null });
    expect(env.error).toBe(true);
  });
});
