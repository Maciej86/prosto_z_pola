import { describe, it, expect } from 'vitest';
import { admin_update_offer } from '../admin_update_offer';
import { pool } from '../../../db/pool';

const offerOf = async () => {
  const [[o]] = (await pool.query(`SELECT id, title, category_id, unit_id FROM offers LIMIT 1`)) as [{ id: number; title: string; category_id: number; unit_id: number }[], unknown];
  return o;
};

describe('admin_update_offer', () => {
  it('edytuje CUDZĄ ofertę (bez guardu właściciela)', async () => {
    const o = await offerOf();
    const newTitle = `Mod ${o.id}`;
    const env = await admin_update_offer(o.id, {
      title: newTitle, categoryId: o.category_id, unitId: o.unit_id, description: null,
      packageUnit: null, packageAmount: null, pickupCrate: true, priceCrate: 5,
      pickupSelfHarvest: false, priceSelfHarvest: null, quantityAvailable: null,
      minPurchase: null, pesticideFree: false, durationDays: null, photos: [],
    } as never, { adminId: 1, userEmail: null });
    expect(env.error).toBe(false);
    const [[row]] = (await pool.query(`SELECT title FROM offers WHERE id=?`, [o.id])) as [{ title: string }[], unknown];
    expect(row.title).toBe(newTitle);
    // przywróć
    await pool.execute(`UPDATE offers SET title=? WHERE id=?`, [o.title, o.id]);
  });
});
