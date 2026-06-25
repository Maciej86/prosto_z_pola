import { describe, it, expect, afterEach } from 'vitest';
import { moderate_hide_review, moderate_restore_review } from '../moderate_review';
import { list_reviews_about } from '../../reviews/list_reviews_about';
import { list_reviews_by } from '../../reviews/list_reviews_by';
import { recomputeReputation } from '../../reviews/recompute_reputation';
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

describe('moderate_review', () => {
  afterEach(cleanup);

  it('hide ustawia moderated_by, zeruje licznik i zwraca authorId+farmName; restore przywraca', async () => {
    const farmer = await tmpUser('farmer');
    const author = await tmpUser('customer');
    const admin = await seedAdminId();
    const id = await mkReview(farmer, author, 'up', 'b1:x');
    // licznik startowy: opinia widoczna → 1 (recompute przy hide/restore)

    const hide = await moderate_hide_review(id, { adminId: admin, userEmail: null });
    expect(hide.error).toBe(false);
    expect(hide.data?.authorId).toBe(author);
    expect(typeof hide.data?.farmName).toBe('string');
    const [[h]] = (await pool.query(`SELECT moderated_by, moderated_at FROM reviews WHERE id=?`, [id])) as [{ moderated_by: number | null; moderated_at: Date | null }[], unknown];
    expect(h.moderated_by).toBe(admin);
    expect(h.moderated_at).not.toBeNull(); // moderated_at ustawiona przy ukryciu
    const [[u1]] = (await pool.query(`SELECT thumbs_up FROM users WHERE id=?`, [farmer])) as [{ thumbs_up: number }[], unknown];
    expect(u1.thumbs_up).toBe(0); // ukryta nie liczy się

    const restore = await moderate_restore_review(id, { adminId: admin, userEmail: null });
    expect(restore.error).toBe(false);
    const [[r]] = (await pool.query(`SELECT moderated_by, moderated_at FROM reviews WHERE id=?`, [id])) as [{ moderated_by: number | null; moderated_at: Date | null }[], unknown];
    expect(r.moderated_by).toBeNull();
    expect(r.moderated_at).toBeNull(); // moderated_at wyczyszczona przy restore
    const [[u2]] = (await pool.query(`SELECT thumbs_up FROM users WHERE id=?`, [farmer])) as [{ thumbs_up: number }[], unknown];
    expect(u2.thumbs_up).toBe(1); // przywrócona znów liczy się
  });

  it('decyzja admina przeżywa usunięcie jego konta (regression: moderated_at trzyma lock)', async () => {
    const farmer = await tmpUser('farmer');
    const author = await tmpUser('customer');
    const admin = await seedAdminId();
    const id = await mkReview(farmer, author, 'up', 'b1:regresja-survival');

    // 1. Ukryj przez prawdziwe moderate_hide_review
    const hide = await moderate_hide_review(id, { adminId: admin, userEmail: null });
    expect(hide.error).toBe(false);

    // 2. Zasymuluj usunięcie konta admina: FK ON DELETE SET NULL zeruje moderated_by
    await pool.execute(`UPDATE reviews SET moderated_by = NULL WHERE id = ?`, [id]);

    // 3. Sprawdź, że moderated_at DALEJ jest ustawiona (lock niezależny od atrybucji)
    const [[row]] = (await pool.query(`SELECT moderated_by, moderated_at FROM reviews WHERE id=?`, [id])) as [{ moderated_by: number | null; moderated_at: Date | null }[], unknown];
    expect(row.moderated_by).toBeNull();  // atrybucja zniknęła
    expect(row.moderated_at).not.toBeNull(); // ale lock pozostał

    // 4. Opinia wciąż ukryta publicznie (list_reviews_about zwraca 0)
    const page = await list_reviews_about(farmer);
    expect(page.items).toHaveLength(0);

    // 5. Liczniki wciąż nie wliczają ukrytej opinii (recompute sprawdza moderated_at)
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await recomputeReputation(conn, farmer);
      await conn.commit();
    } finally {
      conn.release();
    }
    const [[u]] = (await pool.query(`SELECT thumbs_up FROM users WHERE id=?`, [farmer])) as [{ thumbs_up: number }[], unknown];
    expect(u.thumbs_up).toBe(0); // ukryta przez moderated_at, mimo braku moderated_by

    // 6. list_reviews_by autora: isModerated=true (front może pokazać autorow „ukryta")
    const byAuthor = await list_reviews_by(author, null);
    expect(byAuthor.items[0]?.isModerated).toBe(true);
  });
});
