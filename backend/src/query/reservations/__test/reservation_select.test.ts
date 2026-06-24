import { describe, it, expect } from 'vitest';
import { deriveOfferHiddenBy } from '../reservation_select';

describe('deriveOfferHiddenBy', () => {
  it('aktywna oferta (brak moderacji, brak archiwizacji) → null', () => {
    expect(deriveOfferHiddenBy(null, null)).toBe(null);
  });

  it("ręczne 'Ukryj' rolnika (archived_reason='manual', bez moderacji) → 'farmer'", () => {
    expect(deriveOfferHiddenBy(null, 'manual')).toBe('farmer');
  });

  it('ukrycie przez admina (moderated_by ustawione) → admin', () => {
    expect(deriveOfferHiddenBy(7, null)).toBe('admin');
  });

  it('admin ma pierwszeństwo nawet przy archived_reason=manual', () => {
    expect(deriveOfferHiddenBy(7, 'manual')).toBe('admin');
  });

  it("auto-archiwizacja (expired/sold_out) → null", () => {
    expect(deriveOfferHiddenBy(null, 'expired')).toBe(null);
    expect(deriveOfferHiddenBy(null, 'sold_out')).toBe(null);
  });
});
