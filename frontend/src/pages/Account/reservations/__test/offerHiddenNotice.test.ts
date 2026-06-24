import { describe, it, expect } from 'vitest';
import { offerHiddenNotice } from '../offerHiddenNotice';

describe('offerHiddenNotice', () => {
  it('klient + aktywna (pending) + ukryta przez rolnika → wariant farmer Z przyciskiem', () => {
    expect(offerHiddenNotice('customer', 'pending', 'farmer')).toEqual({
      kind: 'farmer',
      showMessageButton: true,
    });
  });

  it('klient + aktywna (confirmed) + ukryta przez admina → wariant admin BEZ przycisku', () => {
    expect(offerHiddenNotice('customer', 'confirmed', 'admin')).toEqual({
      kind: 'admin',
      showMessageButton: false,
    });
  });

  it('oferta niewykryta jako ukryta → null', () => {
    expect(offerHiddenNotice('customer', 'pending', null)).toBe(null);
  });

  it('perspektywa rolnika → null (nakładka tylko u klienta)', () => {
    expect(offerHiddenNotice('farmer', 'pending', 'farmer')).toBe(null);
  });

  it('rezerwacja nieaktywna (fulfilled/rejected/cancelled) → null', () => {
    expect(offerHiddenNotice('customer', 'fulfilled', 'farmer')).toBe(null);
    expect(offerHiddenNotice('customer', 'rejected', 'admin')).toBe(null);
    expect(offerHiddenNotice('customer', 'cancelled', 'farmer')).toBe(null);
  });
});
