import { describe, it, expect } from 'vitest';
import { trackEventSchema } from '../schemas';

describe('trackEventSchema', () => {
  it('przyjmuje poprawne zdarzenie i normalizuje UTM do małych liter', () => {
    const r = trackEventSchema.safeParse({
      event: 'lp_view',
      path: '/sprzedawaj',
      props: { page: '/sprzedawaj', km: 25, gps: false },
      utmSource: 'Ulotka',
      utmMedium: 'qr',
      utmCampaign: 'kgw-2027',
    });
    expect(r.success).toBe(true);
    expect(r.success && r.data.utmSource).toBe('ulotka');
  });

  it('odrzuca nieznane zdarzenie (biała lista)', () => {
    expect(trackEventSchema.safeParse({ event: 'hack', path: '/' }).success).toBe(false);
  });

  it('odrzuca ścieżkę z query stringiem albo bez ukośnika', () => {
    expect(trackEventSchema.safeParse({ event: 'lp_view', path: '/kupuj?email=a@b.pl' }).success).toBe(false);
    expect(trackEventSchema.safeParse({ event: 'lp_view', path: 'kupuj' }).success).toBe(false);
  });

  it('odrzuca zagnieżdżone i zbyt liczne parametry', () => {
    expect(trackEventSchema.safeParse({ event: 'lp_view', path: '/', props: { a: { b: 1 } } }).success).toBe(false);
    const many = Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`k${i}`, i]));
    expect(trackEventSchema.safeParse({ event: 'lp_view', path: '/', props: many }).success).toBe(false);
  });

  it('odrzuca UTM ze znakami spoza konwencji', () => {
    expect(trackEventSchema.safeParse({ event: 'lp_view', path: '/', utmCampaign: 'kampania 2027!' }).success).toBe(false);
  });

  it('pusty UTM traktuje jak brak', () => {
    const r = trackEventSchema.safeParse({ event: 'lp_view', path: '/', utmSource: '' });
    expect(r.success && r.data.utmSource).toBeUndefined();
  });
});
