import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { list_my_offers } from '../list_my_offers';
import { pool } from '../../../db/pool';

const getFarmerAndOffer = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  if (!farmer) throw new Error('Brak konta tester@prostozpola.local w bazie dev — załóż je wg CLAUDE.md');
  const [[offer]] = (await pool.query(`SELECT id FROM offers WHERE seller_id=? LIMIT 1`, [farmer.id])) as [{ id: number }[], unknown];
  if (!offer) throw new Error('Brak oferty rolnika tester@ w bazie dev — utwórz ofertę przed testem');
  return { farmerId: farmer.id, offerId: offer.id };
};

describe('list_my_offers — pole isModerated', () => {
  let saved: { moderated_by: number | null };
  let offerId = 0;
  let farmerId = 0;

  beforeEach(async () => {
    const r = await getFarmerAndOffer();
    offerId = r.offerId;
    farmerId = r.farmerId;

    const [[row]] = (await pool.query(`SELECT moderated_by FROM offers WHERE id=?`, [offerId])) as [typeof saved[], unknown];
    saved = row;
  });

  afterEach(async () => {
    await pool.execute(`UPDATE offers SET moderated_by=? WHERE id=?`, [saved.moderated_by, offerId]);
  });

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
