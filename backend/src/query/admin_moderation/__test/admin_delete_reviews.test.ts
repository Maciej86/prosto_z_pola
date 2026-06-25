import { describe, it, expect, afterEach } from 'vitest';
import { admin_delete_reviews } from '../admin_delete_reviews';
import { pool } from '../../../db/pool';

let seq = 0;
/** Tworzy tymczasowego usera (czyszczonego w afterEach przez email LIKE '%@b1.local'). */
const tmpUser = async (role: 'farmer' | 'customer'): Promise<number> => {
  seq += 1;
  const tag = `b1_${role}_${seq}_${Date.now()}`;
  const [r] = await pool.execute(
    `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, farm_name, email_verified_at)
     VALUES (?, 'x', ?, ?, ?, ?, NOW())`,
    [`${tag}@b1.local`, role, tag, tag, role === 'farmer' ? `Gospodarstwo ${tag}` : null],
  );
  return (r as { insertId: number }).insertId;
};
/** Wstawia opinię wprost (z pominięciem bramki kwalifikacji upsert_review). */
const mkReview = async (farmerId: number, authorId: number, rating: 'up' | 'down', comment: string | null): Promise<number> => {
  const [r] = await pool.execute(
    `INSERT INTO reviews (farmer_id, author_id, rating, comment) VALUES (?, ?, ?, ?)`,
    [farmerId, authorId, rating, comment],
  );
  return (r as { insertId: number }).insertId;
};
const seedAdminId = async (): Promise<number> => {
  const [[u]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  return u.id;
};
const cleanup = async () => { await pool.execute(`DELETE FROM users WHERE email LIKE '%@b1.local'`); };

describe('admin_delete_reviews', () => {
  afterEach(cleanup);

  it('usuwa masowo opinie u dwóch rolników i przelicza ich liczniki', async () => {
    const f1 = await tmpUser('farmer');
    const f2 = await tmpUser('farmer');
    const a1 = await tmpUser('customer');
    const a2 = await tmpUser('customer');
    const admin = await seedAdminId();
    const id1 = await mkReview(f1, a1, 'up', 'b1:s1');
    const id2 = await mkReview(f2, a2, 'up', 'b1:s2');
    // ustawiamy liczniki na 1, by sprawdzić, że recompute po usunięciu zeruje
    await pool.execute(`UPDATE users SET thumbs_up = 1 WHERE id IN (?, ?)`, [f1, f2]);

    const env = await admin_delete_reviews([id1, id2], { adminId: admin, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.deleted).toBe(2);

    const [rows] = (await pool.query(`SELECT id FROM reviews WHERE id IN (?, ?)`, [id1, id2])) as [unknown[], unknown];
    expect(rows.length).toBe(0);
    const [u] = (await pool.query(`SELECT thumbs_up FROM users WHERE id IN (?, ?)`, [f1, f2])) as [{ thumbs_up: number }[], unknown];
    expect((u as { thumbs_up: number }[]).every((x) => x.thumbs_up === 0)).toBe(true);
  });

  it('pusta lista id zwraca błąd walidacji', async () => {
    const env = await admin_delete_reviews([], { adminId: 1, userEmail: null });
    expect(env.error).toBe(true);
  });

  it('audytuje TYLKO faktycznie usunięte id (nieistniejące nie trafia do audit_log)', async () => {
    const f = await tmpUser('farmer');
    const a = await tmpUser('customer');
    const admin = await seedAdminId();
    const realId = await mkReview(f, a, 'up', 'b1:real');
    const ghostId = 2_000_000_000; // id nieistniejące w bazie

    const env = await admin_delete_reviews([realId, ghostId], { adminId: admin, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.deleted).toBe(1); // usunięto tylko realne

    const [audit] = (await pool.query(
      `SELECT entity_id FROM audit_log WHERE action='hard_delete' AND entity_type='review' AND entity_id IN (?, ?)`,
      [realId, ghostId],
    )) as [{ entity_id: number }[], unknown];
    const auditedIds = (audit as { entity_id: number }[]).map((r) => Number(r.entity_id));
    expect(auditedIds).toContain(realId);
    expect(auditedIds).not.toContain(ghostId); // brak ghost-audytu
  });
});
