import { describe, it, expect } from 'vitest';
import { list_all_offers } from '../list_all_offers';

describe('list_all_offers', () => {
  it('zwraca stronę ofert (bez guardu właściciela) z polami moderacji', async () => {
    const page = await list_all_offers('all', undefined, null, 5);
    expect(Array.isArray(page.items)).toBe(true);
    if (page.items.length > 0) {
      const o = page.items[0];
      expect(typeof o.id).toBe('number');
      expect(typeof o.title).toBe('string');
      expect(typeof o.isModerated).toBe('boolean');
      expect('sellerName' in o).toBe(true);
    }
  });
  it('filtr statusu archived zwraca tylko archived', async () => {
    const page = await list_all_offers('archived', undefined, null, 50);
    expect(page.items.every((o) => o.status === 'archived')).toBe(true);
  });
});
