import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { list_my_offers } from '../list_my_offers';
import { pool } from '../../../db/pool';
import { cleanupTestUsers, createTestOffer, createTestUser } from '../../__test/fixtures';

// Własny rolnik i oferta — test nie rusza ofert z konta tester@.
let farmerId = 0;
let offerId = 0;

beforeAll(async () => {
  farmerId = await createTestUser('farmer', { withLocation: true });
  offerId = await createTestOffer(farmerId, 'active');
});

afterAll(async () => {
  await cleanupTestUsers([farmerId]);
});

describe('list_my_offers — pole isModerated', () => {
  it('zwraca isModerated=false gdy moderated_by IS NULL', async () => {
    await pool.execute(`UPDATE offers SET moderated_by=NULL WHERE id=?`, [offerId]);
    const offers = await list_my_offers(farmerId);
    const offer = offers.find((o) => o.id === offerId);
    expect(offer).toBeDefined();
    expect(offer!.isModerated).toBe(false);
  });

  it('zwraca isModerated=true gdy moderated_by IS NOT NULL', async () => {
    await pool.execute(`UPDATE offers SET moderated_by=? WHERE id=?`, [farmerId, offerId]);
    const offers = await list_my_offers(farmerId);
    const offer = offers.find((o) => o.id === offerId);
    expect(offer).toBeDefined();
    expect(offer!.isModerated).toBe(true);
  });
});
