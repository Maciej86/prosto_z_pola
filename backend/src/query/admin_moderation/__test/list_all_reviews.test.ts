import { describe, it, expect, afterEach } from 'vitest';
import { list_all_reviews } from '../list_all_reviews';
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

describe('list_all_reviews', () => {
  afterEach(cleanup);

  it('filtr widoczności i szukajka po treści komentarza', async () => {
    const farmer = await tmpUser('farmer');
    const a1 = await tmpUser('customer');
    const a2 = await tmpUser('customer');
    const admin = await seedAdminId();
    await mkReview(farmer, a1, 'up', 'XYZZYwidoczna');
    const hiddenId = await mkReview(farmer, a2, 'down', 'XYZZYukryta');
    await pool.execute(`UPDATE reviews SET moderated_by = ?, moderated_at = NOW() WHERE id = ?`, [admin, hiddenId]);

    const all = await list_all_reviews('all', 'XYZZY', null);
    expect(all.items.length).toBe(2);

    const hidden = await list_all_reviews('hidden', 'XYZZY', null);
    expect(hidden.items.length).toBe(1);
    expect(hidden.items.every((r) => r.isModerated)).toBe(true);

    const visible = await list_all_reviews('visible', 'XYZZY', null);
    expect(visible.items.length).toBe(1);
    expect(visible.items.every((r) => !r.isModerated)).toBe(true);
  });
});
