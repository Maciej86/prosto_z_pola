import { describe, it, expect } from 'vitest';
import { get_public_offer } from '../get_public_offer';
import { pool } from '../../../db/pool';

describe('get_public_offer', () => {
  it('zwraca sellerId zgodny z seller_id oferty', async () => {
    const [[row]] = (await pool.query(
      `SELECT id, seller_id AS sellerId FROM offers WHERE status = 'active' LIMIT 1`,
    )) as [{ id: number; sellerId: number }[], unknown];
    const offer = await get_public_offer(row.id);
    expect(offer).not.toBeNull();
    expect(offer!.seller.sellerId).toBe(row.sellerId);
  });
});
