import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { create_report } from '../create_report';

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
const cleanup = async () => {
  await pool.execute(`DELETE FROM reports WHERE content_id IN (SELECT id FROM offers WHERE title='__b2_offer__')`);
  await pool.execute(`DELETE FROM offers WHERE title='__b2_offer__'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%@b2.local'`);
};

describe('create_report', () => {
  afterEach(cleanup);

  it('tworzy zgłoszenie oferty przez obcego usera', async () => {
    const seller = await tmpUser('farmer');
    const reporter = await tmpUser('customer');
    const offerId = await tmpOffer(seller);
    const env = await create_report({ contentType: 'offer', contentId: offerId, reason: 'spam' }, reporter);
    expect(env.error).toBe(false);
    expect(env.data?.id).toBeGreaterThan(0);
  });

  it('blokuje zgłoszenie własnej treści', async () => {
    const seller = await tmpUser('farmer');
    const offerId = await tmpOffer(seller);
    const env = await create_report({ contentType: 'offer', contentId: offerId, reason: 'spam' }, seller);
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.reports.ownContent');
  });

  it('odrzuca nieistniejącą treść', async () => {
    const reporter = await tmpUser('customer');
    const env = await create_report({ contentType: 'offer', contentId: 2_000_000_000, reason: 'spam' }, reporter);
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.reports.contentNotFound');
  });

  it('dedup: drugie otwarte zgłoszenie tej samej treści → błąd', async () => {
    const seller = await tmpUser('farmer');
    const reporter = await tmpUser('customer');
    const offerId = await tmpOffer(seller);
    await create_report({ contentType: 'offer', contentId: offerId, reason: 'spam' }, reporter);
    const env = await create_report({ contentType: 'offer', contentId: offerId, reason: 'fraud' }, reporter);
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.reports.alreadyReported');
  });
});
