import { describe, it, expect } from 'vitest';
import { admin_get_offer } from '../admin_get_offer';
import { pool } from '../../../db/pool';

const anyOfferId = async () => {
  const [[o]] = (await pool.query(`SELECT id FROM offers LIMIT 1`)) as [{ id: number }[], unknown];
  return o?.id ?? null;
};

describe('admin_get_offer', () => {
  it('wczytuje CUDZĄ ofertę po samym id (bez guardu właściciela) i zwraca isModerated', async () => {
    const id = await anyOfferId();
    if (id === null) return; // pusta baza — pomijamy
    const offer = await admin_get_offer(id);
    expect(offer).not.toBeNull();
    expect(offer!.id).toBe(id);
    // pełny kształt formularza
    expect(typeof offer!.title).toBe('string');
    expect(typeof offer!.categoryId).toBe('number');
    expect(typeof offer!.unitId).toBe('number');
    expect(Array.isArray(offer!.photos)).toBe(true);
    expect(typeof offer!.editable).toBe('boolean');
    expect(typeof offer!.isModerated).toBe('boolean');
  });

  it('zwraca null dla nieistniejącej oferty', async () => {
    expect(await admin_get_offer(999_999_999)).toBeNull();
  });

  it('isModerated=true gdy oferta ma ustawione moderated_by', async () => {
    const id = await anyOfferId();
    if (id === null) return;
    // realny user (FK) — seller oferty zawsze istnieje
    const [[row]] = (await pool.query(`SELECT seller_id, moderated_by FROM offers WHERE id=?`, [id])) as [
      { seller_id: number; moderated_by: number | null }[],
      unknown,
    ];
    await pool.execute(`UPDATE offers SET moderated_by=? WHERE id=?`, [row.seller_id, id]);
    try {
      const offer = await admin_get_offer(id);
      expect(offer!.isModerated).toBe(true);
    } finally {
      await pool.execute(`UPDATE offers SET moderated_by=? WHERE id=?`, [row.moderated_by, id]);
    }
  });
});
