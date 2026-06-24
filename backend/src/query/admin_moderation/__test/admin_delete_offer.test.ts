import { describe, it, expect } from 'vitest';
import { admin_delete_offer } from '../admin_delete_offer';
import { pool } from '../../../db/pool';

describe('admin_delete_offer', () => {
  it('usuwa CUDZĄ ofertę (bez guardu) i zwraca sellerId+title', async () => {
    // utwórz tymczasową ofertę testową
    const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    const [[cat]] = (await pool.query(`SELECT id FROM categories LIMIT 1`)) as [{ id: number }[], unknown];
    const [[unit]] = (await pool.query(`SELECT id FROM units LIMIT 1`)) as [{ id: number }[], unknown];
    const [ins] = (await pool.execute(
      `INSERT INTO offers (seller_id, category_id, title, unit_id, status) VALUES (?,?,?,?,'draft')`,
      [farmer.id, cat.id, 'TmpDel', unit.id])) as [{ insertId: number }, unknown];
    const id = ins.insertId;

    const env = await admin_delete_offer(id, { adminId: farmer.id, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.title).toBe('TmpDel');
    expect(env.data?.sellerId).toBe(farmer.id);
    const [rows] = (await pool.query(`SELECT id FROM offers WHERE id=?`, [id])) as [unknown[], unknown];
    expect(rows.length).toBe(0);
  });
});
