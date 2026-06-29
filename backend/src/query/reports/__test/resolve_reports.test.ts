import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { resolve_reports } from '../resolve_reports';

let seq = 0;
const tmpUser = async (role: 'farmer' | 'customer'): Promise<number> => {
  seq += 1;
  const tag = `b2_${role}_${seq}_${Date.now()}`;
  const [r] = await pool.execute(
    `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, farm_name, email_verified_at)
     VALUES (?, 'x', ?, ?, ?, ?, NOW())`,
    [`${tag}@b2.local`, role, tag, tag, role === 'farmer' ? `Gospodarstwo ${tag}` : null],
  );
  return (r as { insertId: number }).insertId;
};
/** Wstawia minimalną aktywną ofertę danego rolnika; zwraca jej id. */
const tmpOffer = async (sellerId: number): Promise<number> => {
  const [[cat]] = (await pool.query(`SELECT id FROM categories LIMIT 1`)) as [{ id: number }[], unknown];
  const [[unit]] = (await pool.query(`SELECT id FROM units LIMIT 1`)) as [{ id: number }[], unknown];
  const [r] = await pool.execute(
    `INSERT INTO offers (seller_id, category_id, title, unit_id, pickup_crate, pickup_self_harvest, status)
     VALUES (?, ?, '__b2_offer__', ?, 1, 0, 'active')`,
    [sellerId, cat.id, unit.id],
  );
  return (r as { insertId: number }).insertId;
};
const insertReport = async (
  reporterId: number | null, contentType: string, contentId: number,
  reason = 'spam', status = 'open', comment: string | null = null,
): Promise<number> => {
  const [r] = await pool.execute(
    `INSERT INTO reports (reporter_id, content_type, content_id, reason, comment, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [reporterId, contentType, contentId, reason, comment, status],
  );
  return (r as { insertId: number }).insertId;
};
const seedAdminId = async (): Promise<number> => {
  const [[u]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  return u.id;
};
const cleanup = async () => {
  await pool.execute(`DELETE FROM reports WHERE content_id IN (SELECT id FROM offers WHERE title='__b2_offer__')`);
  await pool.execute(`DELETE FROM offers WHERE title='__b2_offer__'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%@b2.local'`);
};

describe('resolve_reports', () => {
  afterEach(cleanup);

  it('domyka tylko otwarte zgłoszenia danej treści', async () => {
    const seller = await tmpUser('farmer');
    const r1 = await tmpUser('customer');
    const r2 = await tmpUser('customer');
    const admin = await seedAdminId();
    const offerId = await tmpOffer(seller);
    await insertReport(r1, 'offer', offerId, 'spam', 'open');
    await insertReport(r2, 'offer', offerId, 'fraud', 'open');
    await insertReport(r1, 'offer', offerId, 'other', 'dismissed'); // już zamknięte — nietknięte

    const env = await resolve_reports('offer', offerId, 'resolved', admin);
    expect(env.error).toBe(false);
    expect(env.data?.closed).toBe(2);

    const [[open]] = (await pool.query(
      `SELECT COUNT(*) AS c FROM reports WHERE content_type='offer' AND content_id=? AND status='open'`, [offerId],
    )) as [{ c: number }[], unknown];
    expect(open.c).toBe(0);
  });
});
