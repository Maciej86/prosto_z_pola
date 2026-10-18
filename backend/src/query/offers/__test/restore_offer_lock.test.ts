import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { restore_offer } from '../restore_offer';
import { pool } from '../../../db/pool';
import { cleanupTestUsers, createTestOffer, createTestUser } from '../../__test/fixtures';

// Własny rolnik (z pinezką — wymagana przez restore_offer) i oferta. Wcześniej test pożyczał
// konto tester@ i na czas testu przestawiał mu lokalizację — teraz konta dev są nietknięte.
let farmerId = 0;
let offerId = 0;

beforeAll(async () => {
  farmerId = await createTestUser('farmer', { withLocation: true });
  offerId = await createTestOffer(farmerId, 'archived');
});

afterAll(async () => {
  await cleanupTestUsers([farmerId]);
});

describe('restore_offer — lock moderacyjny', () => {
  beforeEach(async () => {
    // Stan wyjściowy: zarchiwizowana + zamoderowana
    await pool.execute(
      `UPDATE offers SET status='archived', archived_at=NOW(), archived_reason='manual', moderated_by=? WHERE id=?`,
      [farmerId, offerId],
    );
  });

  it('rolnik NIE przywróci zamoderowanej oferty', async () => {
    const env = await restore_offer(offerId, { sellerId: farmerId, userEmail: null });
    expect(env.error).toBe(true);
  });

  it('po wyczyszczeniu moderated_by rolnik przywraca', async () => {
    await pool.execute(`UPDATE offers SET moderated_by=NULL WHERE id=?`, [offerId]);
    const env = await restore_offer(offerId, { sellerId: farmerId, userEmail: null });
    expect(env.error).toBe(false);
  });
});
