import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { list_all_events } from '../list_all_events';

let createdId: number | null = null;
afterEach(async () => {
  if (createdId !== null) { await pool.execute(`DELETE FROM events WHERE id=?`, [createdId]); createdId = null; }
});

describe('list_all_events', () => {
  it('zwraca wydarzenie z polami isModerated/hidden i stronicuje', async () => {
    const [[org]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    if (!org) throw new Error('Brak testera w bazie dev');
    const [r] = (await pool.execute(
      `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule)
       VALUES (?, 'Mod list test', CURDATE(), 'loose', '[]')`,
      [org.id],
    )) as [{ insertId: number }, unknown];
    createdId = r.insertId;

    const page = await list_all_events('all', undefined, null, 20);
    expect(Array.isArray(page.items)).toBe(true);
    const found = page.items.find((e) => e.id === createdId);
    expect(found).toBeDefined();
    expect(found!.isModerated).toBe(false);
    expect(found!.hidden).toBe(false);
    expect(typeof found!.organizerName === 'string' || found!.organizerName === null).toBe(true);
  });

  it("filtr 'moderated' pomija niezamoderowane", async () => {
    const page = await list_all_events('moderated', undefined, null, 20);
    expect(page.items.every((e) => e.isModerated)).toBe(true);
  });
});
