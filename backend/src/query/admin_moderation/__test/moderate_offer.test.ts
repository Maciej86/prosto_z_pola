import { describe, it, expect, afterEach } from 'vitest';
import { moderate_hide_offer, moderate_restore_offer } from '../moderate_offer';
import { pool } from '../../../db/pool';

const ctx = (adminId: number) => ({ adminId, userEmail: null });

interface OfferSnapshot {
  id: number;
  status: string;
  archived_at: string | null;
  archived_reason: string | null;
  moderated_by: number | null;
  moderated_prev_status: string | null;
  published_at: string | null;
  expires_at: string | null;
}

const firstOffer = async () => {
  const [[o]] = (await pool.query(
    `SELECT id, status, archived_at, archived_reason, moderated_by, moderated_prev_status, published_at, expires_at FROM offers LIMIT 1`,
  )) as [OfferSnapshot[], unknown];
  const [[admin]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { o, adminId: admin.id };
};

describe('moderate_offer', () => {
  let restore: OfferSnapshot | null = null;

  afterEach(async () => {
    if (restore) {
      await pool.execute(
        `UPDATE offers SET status=?, archived_at=?, archived_reason=?, moderated_by=?, moderated_prev_status=?, published_at=?, expires_at=? WHERE id=?`,
        [restore.status, restore.archived_at, restore.archived_reason, restore.moderated_by, restore.moderated_prev_status, restore.published_at, restore.expires_at, restore.id],
      );
      restore = null;
    }
  });

  it('hide ustawia archived + moderated_by i zwraca sellerId+title', async () => {
    const { o, adminId } = await firstOffer(); restore = o;
    const env = await moderate_hide_offer(o.id, ctx(adminId));
    expect(env.error).toBe(false);
    expect(env.data?.sellerId).toBeGreaterThan(0);
    expect(typeof env.data?.title).toBe('string');
    const [[row]] = (await pool.query(`SELECT moderated_by, status FROM offers WHERE id=?`, [o.id])) as [{ moderated_by: number | null; status: string }[], unknown];
    expect(row.moderated_by).toBe(adminId);
    expect(row.status).toBe('archived');
  });

  it('restore czyści moderated_by', async () => {
    const { o, adminId } = await firstOffer(); restore = o;
    await moderate_hide_offer(o.id, ctx(adminId));
    const env = await moderate_restore_offer(o.id, ctx(adminId));
    expect(env.error).toBe(false);
    const [[row]] = (await pool.query(`SELECT moderated_by FROM offers WHERE id=?`, [o.id])) as [{ moderated_by: number | null }[], unknown];
    expect(row.moderated_by).toBe(null);
  });

  it('hide zapamiętuje prev_status; restore przywraca go (nie zawsze active)', async () => {
    // Tworzymy tymczasową ofertę ze statusem 'draft'
    const [[seller]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    const [[cat]] = (await pool.query(`SELECT id FROM categories LIMIT 1`)) as [{ id: number }[], unknown];
    const [[unit]] = (await pool.query(`SELECT id FROM units LIMIT 1`)) as [{ id: number }[], unknown];

    const [ins] = (await pool.execute(
      `INSERT INTO offers (seller_id, category_id, title, unit_id, pickup_crate, pickup_self_harvest, status)
        VALUES (?, ?, ?, ?, 1, 0, 'draft')`,
      [seller.id, cat.id, '__test_moderate_prev_status__', unit.id],
    )) as [{ insertId: number }, unknown];
    const tmpId = ins.insertId;

    try {
      // Hide — powinno zapamiętać 'draft' w moderated_prev_status
      const hideEnv = await moderate_hide_offer(tmpId, ctx(seller.id));
      expect(hideEnv.error).toBe(false);

      const [[afterHide]] = (await pool.query(
        `SELECT status, moderated_prev_status FROM offers WHERE id=?`, [tmpId],
      )) as [{ status: string; moderated_prev_status: string | null }[], unknown];
      expect(afterHide.status).toBe('archived');
      expect(afterHide.moderated_prev_status).toBe('draft');

      // Restore — status powinien wrócić do 'draft' (nie 'active')
      const restoreEnv = await moderate_restore_offer(tmpId, ctx(seller.id));
      expect(restoreEnv.error).toBe(false);

      const [[afterRestore]] = (await pool.query(
        `SELECT status, moderated_prev_status FROM offers WHERE id=?`, [tmpId],
      )) as [{ status: string; moderated_prev_status: string | null }[], unknown];
      expect(afterRestore.status).toBe('draft');
      expect(afterRestore.moderated_prev_status).toBeNull();
    } finally {
      await pool.execute(`DELETE FROM offers WHERE id=?`, [tmpId]);
    }
  });
});
