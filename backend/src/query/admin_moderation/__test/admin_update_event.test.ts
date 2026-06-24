import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { admin_update_event } from '../admin_update_event';

let createdId: number | null = null;
afterEach(async () => {
  if (createdId !== null) { await pool.execute(`DELETE FROM events WHERE id=?`, [createdId]); createdId = null; }
});

describe('admin_update_event', () => {
  it('edytuje CUDZE wydarzenie (bez guardu organizatora)', async () => {
    const [[org]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    if (!org) throw new Error('Brak testera w bazie dev');
    const [r] = (await pool.execute(
      `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule)
       VALUES (?, 'Przed edycją', CURDATE(), 'loose', '[]')`,
      [org.id],
    )) as [{ insertId: number }, unknown];
    createdId = r.insertId;

    const env = await admin_update_event(createdId, {
      name: 'Po edycji admina', description: null, photos: [],
      date: new Date().toISOString().slice(0, 10), timeFrom: '10:00', timeTo: '',
      scheduleMode: 'loose', schedule: [],
    } as never, { adminId: 1, userEmail: null });

    expect(env.error).toBe(false);
    const [[row]] = (await pool.query(`SELECT title FROM events WHERE id=?`, [createdId])) as [{ title: string }[], unknown];
    expect(row.title).toBe('Po edycji admina');
  });
});
