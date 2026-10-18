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

  it('UTM spoza konwencji normalizuje zamiast odrzucać zdarzenie', () => {
    const r = trackEventSchema.safeParse({ event: 'lp_view', path: '/', utmCampaign: 'Dożynki 2026!', utmSource: 'fb ads', utmMedium: 42 });
    expect(r.success).toBe(true);
    expect(r.success && r.data.utmCampaign).toBe('dozynki-2026');
    expect(r.success && r.data.utmSource).toBe('fb-ads');
    expect(r.success && r.data.utmMedium).toBeUndefined();
    const long = trackEventSchema.safeParse({ event: 'lp_view', path: '/', utmCampaign: 'x'.repeat(200) });
    expect(long.success && long.data.utmCampaign?.length).toBe(80);
  });

  it('za długi odsyłacz ucina, nie odrzuca', () => {
    const r = trackEventSchema.safeParse({ event: 'lp_view', path: '/', referrer: `https://m.facebook.com/${'a'.repeat(5000)}` });
    expect(r.success && r.data.referrer?.length).toBe(2048);
  });

  it('pusty UTM traktuje jak brak', () => {
    const r = trackEventSchema.safeParse({ event: 'lp_view', path: '/', utmSource: '' });
    expect(r.success && r.data.utmSource).toBeUndefined();
  });
});
