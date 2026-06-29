import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool.js';
import { list_reports_for_content } from '../list_reports_for_content.js';

let seq = 0;
const tmpUser = async (role: 'farmer' | 'customer'): Promise<number> => {
  seq += 1;
  const tag = `b2b2_${role}_${seq}_${Date.now()}`;
  const [r] = await pool.execute(
    `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, farm_name, email_verified_at)
     VALUES (?, 'x', ?, ?, ?, ?, NOW())`,
    [`${tag}@b2b2.local`, role, tag, tag, role === 'farmer' ? `Gospodarstwo ${tag}` : null],
  );
  return (r as { insertId: number }).insertId;
};

const tmpOffer = async (sellerId: number): Promise<number> => {
  const [[cat]] = (await pool.query(`SELECT id FROM categories LIMIT 1`)) as [{ id: number }[], unknown];
  const [[unit]] = (await pool.query(`SELECT id FROM units LIMIT 1`)) as [{ id: number }[], unknown];
  const [r] = await pool.execute(
    `INSERT INTO offers (seller_id, category_id, title, unit_id, pickup_crate, pickup_self_harvest, status)
     VALUES (?, ?, '__b2b2_offer__', ?, 1, 0, 'active')`,
    [sellerId, cat.id, unit.id],
  );
  return (r as { insertId: number }).insertId;
};

const insertReport = async (
  reporterId: number,
  contentType: 'offer' | 'event' | 'review',
  contentId: number,
  reason: string,
  status: string,
  comment: string | null,
): Promise<void> => {
  await pool.execute(
    `INSERT INTO reports (reporter_id, content_type, content_id, reason, status, comment)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [reporterId, contentType, contentId, reason, status, comment],
  );
};

const cleanup = async () => {
  await pool.execute(`DELETE FROM reports WHERE content_id IN (SELECT id FROM offers WHERE title='__b2b2_offer__')`);
  await pool.execute(`DELETE FROM offers WHERE title='__b2b2_offer__'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%@b2b2.local'`);
};

describe('list_reports_for_content', () => {
  afterEach(cleanup);

  it('zwraca zgłoszenia treści z nazwą zgłaszającego', async () => {
    const seller = await tmpUser('farmer');
    const reporter = await tmpUser('customer');
    const offerId = await tmpOffer(seller);
    await insertReport(reporter, 'offer', offerId, 'fraud', 'open', 'oszustwo');
    const rows = await list_reports_for_content('offer', offerId);
    expect(rows.length).toBe(1);
    expect(rows[0].reason).toBe('fraud');
    expect(rows[0].comment).toBe('oszustwo');
    expect(typeof rows[0].reporterName).toBe('string');
  });
});
