import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { restore_offer } from '../restore_offer';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  if (!farmer) throw new Error('Brak konta tester@prostozpola.local w bazie dev — załóż je wg CLAUDE.md');
  const [[offer]] = (await pool.query(`SELECT id FROM offers WHERE seller_id=? LIMIT 1`, [farmer.id])) as [{ id: number }[], unknown];
  if (!offer) throw new Error('Brak oferty rolnika tester@ w bazie dev — utwórz ofertę przed testem');
  return { farmerId: farmer.id, offerId: offer.id };
};

describe('restore_offer — lock moderacyjny', () => {
  let saved: { status: string; archived_at: string | null; archived_reason: string | null; moderated_by: number | null };
  let savedLoc: { loc_lat: string | null; loc_lng: string | null };
  let offerId = 0; let farmerId = 0;

  beforeEach(async () => {
    const r = await ids(); offerId = r.offerId; farmerId = r.farmerId;

    // Zapisz stan oferty
    const [[row]] = (await pool.query(`SELECT status, archived_at, archived_reason, moderated_by FROM offers WHERE id=?`, [offerId])) as [typeof saved[], unknown];
    saved = row;

    // Zapisz i ustaw lokalizację rolnika (wymagana przez restore_offer)
    const [[locRow]] = (await pool.query(`SELECT loc_lat, loc_lng FROM users WHERE id=?`, [farmerId])) as [typeof savedLoc[], unknown];
    savedLoc = locRow;
    await pool.execute(`UPDATE users SET loc_lat='52.2297', loc_lng='21.0122' WHERE id=?`, [farmerId]);

    // Ustaw stan: zarchiwizowana + zamoderowana
    await pool.execute(`UPDATE offers SET status='archived', archived_at=NOW(), archived_reason='manual', moderated_by=? WHERE id=?`, [farmerId, offerId]);
  });

  afterEach(async () => {
    await pool.execute(`UPDATE offers SET status=?, archived_at=?, archived_reason=?, moderated_by=? WHERE id=?`,
      [saved.status, saved.archived_at, saved.archived_reason, saved.moderated_by, offerId]);
    await pool.execute(`UPDATE users SET loc_lat=?, loc_lng=? WHERE id=?`,
      [savedLoc.loc_lat, savedLoc.loc_lng, farmerId]);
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
