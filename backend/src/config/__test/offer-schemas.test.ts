import { describe, it, expect } from 'vitest';
import { createOfferSchema } from '../schemas';

const base = {
  title: 'Jabłka Szampion',
  categoryId: 1,
  unitId: 1,
  description: null,
  packageUnit: null,
  packageAmount: null,
  pickupCrate: true,
  priceCrate: 2.4,
  pickupSelfHarvest: false,
  priceSelfHarvest: null,
  quantityAvailable: 100,
  minPurchase: 5,
  pesticideFree: true,
  publish: false,
};

describe('createOfferSchema', () => {
  it('akceptuje poprawną ofertę', () => {
    expect(createOfferSchema.safeParse(base).success).toBe(true);
  });

  it('odrzuca tytuł krótszy niż 2 znaki', () => {
    const r = createOfferSchema.safeParse({ ...base, title: 'a' });
    expect(r.success).toBe(false);
  });

  it('wymaga co najmniej jednego sposobu odbioru', () => {
    const r = createOfferSchema.safeParse({ ...base, pickupCrate: false, pickupSelfHarvest: false, priceCrate: null });
    expect(r.success).toBe(false);
  });

  it('wymaga ceny dla zaznaczonego odbioru w skrzynkach', () => {
    const r = createOfferSchema.safeParse({ ...base, pickupCrate: true, priceCrate: null });
    expect(r.success).toBe(false);
  });

  it('wymaga ceny dla zaznaczonego zbioru samodzielnego', () => {
    const r = createOfferSchema.safeParse({ ...base, pickupSelfHarvest: true, priceSelfHarvest: null });
    expect(r.success).toBe(false);
  });

  it('odrzuca ujemną cenę', () => {
    const r = createOfferSchema.safeParse({ ...base, priceCrate: -1 });
    expect(r.success).toBe(false);
  });

  it('akceptuje czas trwania 7/14/30', () => {
    for (const d of [7, 14, 30]) {
      expect(createOfferSchema.safeParse({ ...base, durationDays: d }).success).toBe(true);
    }
  });

  it('odrzuca czas trwania spoza 7/14/30', () => {
    expect(createOfferSchema.safeParse({ ...base, durationDays: 10 }).success).toBe(false);
  });

  it('akceptuje do 3 zdjęć', () => {
    const photos = ['/upload/1/a.webp', '/upload/1/b.webp', '/upload/1/c.webp'];
    expect(createOfferSchema.safeParse({ ...base, photos }).success).toBe(true);
  });

  it('odrzuca więcej niż 3 zdjęcia', () => {
    const photos = ['a', 'b', 'c', 'd'].map((x) => `/upload/1/${x}.webp`);
    expect(createOfferSchema.safeParse({ ...base, photos }).success).toBe(false);
  });
});
