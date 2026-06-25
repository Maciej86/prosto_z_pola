import { describe, it, expect, afterEach } from 'vitest';
import { list_reviews_about } from '../list_reviews_about';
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

describe('list_reviews_about — ukryte opinie nie wychodzą publicznie', () => {
  afterEach(cleanup);

  it('pomija opinię ukrytą (moderated_at ustawione)', async () => {
    const farmer = await tmpUser('farmer');
    const author = await tmpUser('customer');
    const admin = await seedAdminId();
    const id = await mkReview(farmer, author, 'up', 'b1:obraźliwe');
    await pool.execute(`UPDATE reviews SET moderated_by = ?, moderated_at = NOW() WHERE id = ?`, [admin, id]);

    // Sygnatura: list_reviews_about(farmerId, cursor=null, limit=15, filter='all')
    const page = await list_reviews_about(farmer);
    expect(page.items).toHaveLength(0);
  });
});
