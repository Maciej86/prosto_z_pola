import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { admin_delete_offer } from '../../admin_moderation/admin_delete_offer';

let seq = 0;

const tmpUser = async (role: 'farmer' | 'customer'): Promise<number> => {
  seq += 1;
  const tag = `rdet_${role}_${seq}_${Date.now()}`;
  const [r] = await pool.execute(
    `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, farm_name, email_verified_at)
     VALUES (?, 'x', ?, ?, ?, ?, NOW())`,
    [`${tag}@rdet.local`, role, tag, tag, role === 'farmer' ? `Gospodarstwo ${tag}` : null],
  );
  return (r as { insertId: number }).insertId;
};

const tmpOffer = async (sellerId: number): Promise<number> => {
  const [[cat]] = (await pool.query(`SELECT id FROM categories LIMIT 1`)) as [{ id: number }[], unknown];
  const [[unit]] = (await pool.query(`SELECT id FROM units LIMIT 1`)) as [{ id: number }[], unknown];
  const [r] = await pool.execute(
    `INSERT INTO offers (seller_id, category_id, title, unit_id, pickup_crate, pickup_self_harvest, status)
     VALUES (?, ?, '__rdet_offer__', ?, 1, 0, 'active')`,
    [sellerId, cat.id, unit.id],
  );
  return (r as { insertId: number }).insertId;
};

const insertReport = async (
  reporterId: number,
  contentType: string,
  contentId: number,
  reason: string,
  status: string,
): Promise<void> => {
  await pool.execute(
    `INSERT INTO reports (reporter_id, content_type, content_id, reason, status) VALUES (?, ?, ?, ?, ?)`,
    [reporterId, contentType, contentId, reason, status],
  );
};

const seedAdminId = async (): Promise<number> => {
  const [[u]] = (await pool.query(
    `SELECT id FROM users WHERE email='tester@prostozpola.local'`,
  )) as [{ id: number }[], unknown];
  return u.id;
};

const cleanup = async () => {
  // Usuń raporty powiązane z testerami (reporter_id wciąż istnieje w users)
  await pool.execute(
    `DELETE FROM reports WHERE reporter_id IN (SELECT id FROM users WHERE email LIKE '%@rdet.local')`,
  );
  await pool.execute(`DELETE FROM offers WHERE title='__rdet_offer__'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%@rdet.local'`);
};

describe('admin_delete_offer — auto-rozpatrzenie zgłoszeń', () => {
  afterEach(cleanup);

  it('usunięcie oferty domyka jej otwarte zgłoszenia', async () => {
    const seller = await tmpUser('farmer');
    const reporter = await tmpUser('customer');
    const admin = await seedAdminId();
    const offerId = await tmpOffer(seller);
    await insertReport(reporter, 'offer', offerId, 'spam', 'open');

    const env = await admin_delete_offer(offerId, { adminId: admin, userEmail: null });
    expect(env.error).toBe(false);

    const [[open]] = (await pool.query(
      `SELECT COUNT(*) AS c FROM reports WHERE content_type='offer' AND content_id=? AND status='open'`,
      [offerId],
    )) as [{ c: number }[], unknown];
    expect(open.c).toBe(0);
  });
});
