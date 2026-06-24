import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { list_my_events } from '../list_my_events';

let createdId: number | null = null;
afterEach(async () => {
  if (createdId !== null) { await pool.execute(`DELETE FROM events WHERE id=?`, [createdId]); createdId = null; }
});

describe('list_my_events — isModerated', () => {
  it('zwraca isModerated=true dla wydarzenia z moderated_by', async () => {
    const [[org]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    const [[admin]] = (await pool.query(`SELECT id FROM users WHERE role='admin' LIMIT 1`)) as [{ id: number }[], unknown];
    if (!org || !admin) throw new Error('Brak konta w bazie dev');
    const [r] = (await pool.execute(
      `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule, hidden_at, moderated_by)
       VALUES (?, 'Zamoderowane', CURDATE(), 'loose', '[]', NOW(), ?)`,
      [org.id, admin.id],
    )) as [{ insertId: number }, unknown];
    createdId = r.insertId;

    const list = await list_my_events(org.id);
    const found = list.find((e) => e.id === createdId);
    expect(found).toBeDefined();
    expect(found!.isModerated).toBe(true);
  });
});
