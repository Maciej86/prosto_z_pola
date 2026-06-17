import { describe, it, expect } from 'vitest';
import { get_public_farmer } from '../get_public_farmer';
import { pool } from '../../../db/pool';

describe('get_public_farmer', () => {
  it('zwraca profil dla istniejącego rolnika', async () => {
    const [[farmer]] = (await pool.query(
      `SELECT id FROM users WHERE email = 'tester@prostozpola.local'`,
    )) as [{ id: number }[], unknown];
    const profile = await get_public_farmer(farmer.id);
    expect(profile).not.toBeNull();
    expect(profile!.sellerId).toBe(farmer.id);
    expect(typeof profile!.displayName).toBe('string');
    expect(typeof profile!.activeOffers).toBe('number');
  });

  it('zwraca null dla nieistniejącego id', async () => {
    expect(await get_public_farmer(99999999)).toBeNull();
  });

  it('zwraca null dla konta nie-rolnika (klient)', async () => {
    const [[customer]] = (await pool.query(
      `SELECT id FROM users WHERE email = 'klient@prostozpola.local'`,
    )) as [{ id: number }[], unknown];
    expect(await get_public_farmer(customer.id)).toBeNull();
  });
});
