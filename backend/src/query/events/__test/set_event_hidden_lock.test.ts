import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { set_event_hidden } from '../set_event_hidden';

const ids = async () => {
  const [[org]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[admin]] = (await pool.query(`SELECT id FROM users WHERE role='admin' LIMIT 1`)) as [{ id: number }[], unknown];
  if (!org || !admin) throw new Error('Brak konta testera/admina w bazie dev');
  return { organizerId: org.id, adminId: admin.id };
};

let createdId: number | null = null;
afterEach(async () => {
  if (createdId !== null) { await pool.execute(`DELETE FROM events WHERE id=?`, [createdId]); createdId = null; }
});

const makeHiddenModerated = async (organizerId: number, adminId: number) => {
  const [r] = (await pool.execute(
    `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule, hidden_at, moderated_by)
     VALUES (?, 'Test lock', CURDATE(), 'loose', '[]', NOW(), ?)`,
    [organizerId, adminId],
  )) as [{ insertId: number }, unknown];
  return r.insertId;
};

describe('set_event_hidden — lock półlocka', () => {
  it('rolnik NIE odkryje zamoderowanego wydarzenia (moderated_by != NULL)', async () => {
    const { organizerId, adminId } = await ids();
    createdId = await makeHiddenModerated(organizerId, adminId);
    const env = await set_event_hidden(createdId, false, { organizerId, userEmail: null });
    expect(env.error).toBe(true);
    const [[row]] = (await pool.query(`SELECT hidden_at FROM events WHERE id=?`, [createdId])) as [{ hidden_at: string | null }[], unknown];
    expect(row.hidden_at).not.toBeNull();
  });

  it('rolnik ODKRYJE własne NIEzamoderowane wydarzenie', async () => {
    const { organizerId } = await ids();
    const [r] = (await pool.execute(
      `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule, hidden_at)
       VALUES (?, 'Test unlock', CURDATE(), 'loose', '[]', NOW())`,
      [organizerId],
    )) as [{ insertId: number }, unknown];
    createdId = r.insertId;
    const env = await set_event_hidden(createdId, false, { organizerId, userEmail: null });
    expect(env.error).toBe(false);
    const [[row]] = (await pool.query(`SELECT hidden_at FROM events WHERE id=?`, [createdId])) as [{ hidden_at: string | null }[], unknown];
    expect(row.hidden_at).toBeNull();
  });
});
