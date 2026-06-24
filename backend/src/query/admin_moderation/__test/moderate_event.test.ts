import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { moderate_hide_event, moderate_restore_event } from '../moderate_event';

const ctx = { adminId: 0, userEmail: null as string | null };
let createdId: number | null = null;

const adminId = async () => {
  const [[a]] = (await pool.query(`SELECT id FROM users WHERE role='admin' LIMIT 1`)) as [{ id: number }[], unknown];
  if (!a) throw new Error('Brak admina w bazie dev');
  return a.id;
};
const organizerId = async () => {
  const [[o]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  if (!o) throw new Error('Brak testera w bazie dev');
  return o.id;
};
const insertEvent = async (orgId: number, hidden: boolean) => {
  const [r] = (await pool.execute(
    `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule, hidden_at)
     VALUES (?, 'Mod ev', CURDATE(), 'loose', '[]', ${hidden ? 'NOW()' : 'NULL'})`,
    [orgId],
  )) as [{ insertId: number }, unknown];
  return r.insertId;
};
const row = async (id: number) => {
  const [[r]] = (await pool.query(`SELECT hidden_at, moderated_by, moderated_prev_hidden FROM events WHERE id=?`, [id])) as [
    { hidden_at: string | null; moderated_by: number | null; moderated_prev_hidden: number | null }[], unknown];
  return r;
};

afterEach(async () => {
  if (createdId !== null) { await pool.execute(`DELETE FROM events WHERE id=?`, [createdId]); createdId = null; }
});

describe('moderate_event', () => {
  it('hide widoczne → ukryte+moderated; restore → znów widoczne', async () => {
    ctx.adminId = await adminId();
    createdId = await insertEvent(await organizerId(), false);
    const h = await moderate_hide_event(createdId, ctx);
    expect(h.error).toBe(false);
    let r = await row(createdId);
    expect(r.hidden_at).not.toBeNull();
    expect(r.moderated_by).toBe(ctx.adminId);
    expect(r.moderated_prev_hidden).toBe(0);

    const res = await moderate_restore_event(createdId, ctx);
    expect(res.error).toBe(false);
    r = await row(createdId);
    expect(r.hidden_at).toBeNull();
    expect(r.moderated_by).toBeNull();
    expect(r.moderated_prev_hidden).toBeNull();
  });

  it('hide JUŻ ukryte przez rolnika → restore zostawia ukryte (zdejmuje tylko moderację)', async () => {
    ctx.adminId = await adminId();
    createdId = await insertEvent(await organizerId(), true);
    await moderate_hide_event(createdId, ctx);
    let r = await row(createdId);
    expect(r.moderated_prev_hidden).toBe(1);

    await moderate_restore_event(createdId, ctx);
    r = await row(createdId);
    expect(r.hidden_at).not.toBeNull();
    expect(r.moderated_by).toBeNull();
    expect(r.moderated_prev_hidden).toBeNull();
  });

  it('nieistniejące → notFound', async () => {
    ctx.adminId = await adminId();
    const env = await moderate_hide_event(999_999_999, ctx);
    expect(env.error).toBe(true);
  });
});
