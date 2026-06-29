import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { list_reports_grouped } from '../list_reports_grouped';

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
/** Wstawia minimalną opinię (kciuk w górę, bez komentarza) i zwraca jej id. */
const tmpReview = async (farmerId: number, authorId: number, comment: string | null = null): Promise<number> => {
  const [r] = await pool.execute(
    `INSERT INTO reviews (farmer_id, author_id, rating, comment) VALUES (?, ?, 'up', ?)`,
    [farmerId, authorId, comment],
  );
  return (r as { insertId: number }).insertId;
};

const cleanup = async () => {
  await pool.execute(`DELETE FROM reports WHERE content_id IN (SELECT id FROM offers WHERE title='__b2_offer__')`);
  await pool.execute(`DELETE FROM reports WHERE content_id = 2000000000`);
  await pool.execute(`DELETE FROM offers WHERE title='__b2_offer__'`);
  // Opinie kasujemy przed użytkownikami (farmer_id CASCADE, ale reporter_id też jest b2.local).
  await pool.execute(`DELETE FROM reviews WHERE farmer_id IN (SELECT id FROM users WHERE email LIKE '%@b2.local')`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%@b2.local'`);
};

describe('list_reports_grouped', () => {
  afterEach(cleanup);

  it('grupuje per treść z licznikiem, rozkładem powodów i metadanymi', async () => {
    const seller = await tmpUser('farmer');
    const r1 = await tmpUser('customer');
    const r2 = await tmpUser('customer');
    const offerId = await tmpOffer(seller);
    await insertReport(r1, 'offer', offerId, 'fraud', 'open');
    await insertReport(r2, 'offer', offerId, 'spam', 'open');

    const page = await list_reports_grouped('open', null);
    const grp = page.items.find((g) => g.contentType === 'offer' && g.contentId === offerId);
    expect(grp).toBeTruthy();
    expect(grp!.count).toBe(2);
    expect(grp!.openCount).toBe(2);
    expect(grp!.reasons.fraud).toBe(1);
    expect(grp!.reasons.spam).toBe(1);
    expect(grp!.title).toBe('__b2_offer__');
    expect(typeof grp!.ownerName).toBe('string');
    expect(grp!.isModerated).toBe(false); // oferta aktywna, bez moderated_by
  });

  it('treść niedostępna → title/ownerName/isModerated null', async () => {
    const r1 = await tmpUser('customer');
    await insertReport(r1, 'offer', 2_000_000_000, 'spam', 'open');
    const page = await list_reports_grouped('open', null);
    const grp = page.items.find((g) => g.contentId === 2_000_000_000);
    expect(grp).toBeTruthy();
    expect(grp!.title).toBeNull();
    expect(grp!.ownerName).toBeNull();
    expect(grp!.isModerated).toBeNull();
  });

  it('oferta ukryta moderacyjnie (moderated_by ustawione) → isModerated true', async () => {
    const seller = await tmpUser('farmer');
    const reporter = await tmpUser('customer');
    const offerId = await tmpOffer(seller);
    await pool.execute(`UPDATE offers SET moderated_by = ? WHERE id = ?`, [seller, offerId]);
    await insertReport(reporter, 'offer', offerId, 'spam', 'open');

    const page = await list_reports_grouped('open', null);
    const grp = page.items.find((g) => g.contentType === 'offer' && g.contentId === offerId);
    expect(grp).toBeTruthy();
    expect(grp!.isModerated).toBe(true);
  });

  it('opinia bez komentarza (comment=NULL) → title zastępcze #<id>, NIE null', async () => {
    const farmer = await tmpUser('farmer');
    const reviewer = await tmpUser('customer');
    const reporter = await tmpUser('customer');
    const reviewId = await tmpReview(farmer, reviewer, null);
    await insertReport(reporter, 'review', reviewId, 'spam', 'open');

    const page = await list_reports_grouped('open', null);
    const grp = page.items.find((g) => g.contentType === 'review' && g.contentId === reviewId);
    expect(grp).toBeTruthy();
    expect(grp!.title).not.toBeNull();
    expect(grp!.title).toBe(`#${reviewId}`);
  });
});
