import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { count_open_report_groups } from '../count_open_report_groups.js';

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
const cleanup = async () => {
  await pool.execute(`DELETE FROM reports WHERE content_id IN (SELECT id FROM offers WHERE title='__b2_offer__')`);
  await pool.execute(`DELETE FROM offers WHERE title='__b2_offer__'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%@b2.local'`);
};

describe('count_open_report_groups', () => {
  afterEach(cleanup);
  it('liczy różne treści z otwartymi zgłoszeniami', async () => {
    const seller = await tmpUser('farmer');
    const r1 = await tmpUser('customer');
    const r2 = await tmpUser('customer');
    const offerId = await tmpOffer(seller);
    const before = await count_open_report_groups();
    await insertReport(r1, 'offer', offerId, 'spam', 'open');
    await insertReport(r2, 'offer', offerId, 'fraud', 'open'); // ta sama treść → +1 grupa
    const after = await count_open_report_groups();
    expect(after).toBe(before + 1);
  });
});
