import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

// Mocki hoistowane przed importami (vi.hoisted jest podnoszony na górę pliku przez Vitest).
const { getMyOffer, updateOffer, getCategories, getUnits } = vi.hoisted(() => ({
  getMyOffer: vi.fn(),
  updateOffer: vi.fn(),
  getCategories: vi.fn(),
  getUnits: vi.fn(),
}));

// Wszystkie eksporty api/offers — hook importuje z tego jednego modułu.
vi.mock('../../../../api/offers', () => ({
  getMyOffer,
  updateOffer,
  createOffer: vi.fn(),
  archiveOffer: vi.fn(),
  restoreOffer: vi.fn(),
  deleteOffer: vi.fn(),
  getCategories,
  getUnits,
  getMyOffers: vi.fn(),
  getPublicOffers: vi.fn(),
  getPublicOffer: vi.fn(),
  getPublicFarmer: vi.fn(),
  getFarmerOffers: vi.fn(),
  getPublicFarmerReviews: vi.fn(),
  getPublicCategories: vi.fn(),
  geocodePublic: vi.fn(),
}));

vi.mock('../../../../api/location', () => ({
  getLocation: vi.fn().mockResolvedValue(null),
}));

// Hook korzysta z useNavigate — wystarczy stub zwracający vi.fn().
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
}));

// Hook używa useTk (wrapper na useTranslation) — mockujemy żeby uniknąć konieczności
// inicjalizacji i18next w środowisku testowym.
vi.mock('../../../../core/i18n/useTk', () => ({
  useTk: () => ({
    t: (key: string) => key,
    tk: (key: string) => key,
  }),
}));

import { useOfferForm } from '../useOfferForm';

describe('useOfferForm — tryb admin (override)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCategories.mockResolvedValue([]);
    getUnits.mockResolvedValue([]);
    getMyOffer.mockResolvedValue({
      id: 5,
      status: 'active',
      editable: true,
      title: 'Testowa oferta',
      categoryId: 1,
      unitId: 1,
      photos: [],
      pickupCrate: true,
      priceCrate: 10,
      pickupSelfHarvest: false,
      priceSelfHarvest: null,
      packageUnit: null,
      packageAmount: null,
      quantityAvailable: null,
      minPurchase: null,
      pesticideFree: false,
      description: null,
      durationDays: 14,
    });
  });

  it('submit woła onSubmitOverride zamiast updateOffer', async () => {
    const override = vi.fn().mockResolvedValue({ id: 5 });
    const { result } = renderHook(() =>
      useOfferForm(5, { onSubmitOverride: override, redirectTo: '/admin/moderacja' }),
    );
    // Czekamy aż hook załaduje dane i loading przejdzie na false (form.setValues po getMyOffer).
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.submit(false);
    });
    expect(override).toHaveBeenCalled();
    expect(updateOffer).not.toHaveBeenCalled();
  });

  it('wczytanie woła onLoadOverride zamiast getMyOffer (admin: trasa bez guardu właściciela)', async () => {
    const loadOverride = vi.fn().mockResolvedValue({
      id: 7,
      status: 'active',
      editable: true,
      title: 'Cudza oferta',
      categoryId: 2,
      unitId: 3,
      photos: [],
      pickupCrate: true,
      priceCrate: 8,
      pickupSelfHarvest: false,
      priceSelfHarvest: null,
      packageUnit: null,
      packageAmount: null,
      quantityAvailable: null,
      minPurchase: null,
      pesticideFree: false,
      description: null,
      durationDays: 14,
      isModerated: true,
    });
    const { result } = renderHook(() => useOfferForm(7, { onLoadOverride: loadOverride }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(loadOverride).toHaveBeenCalledWith(7);
    expect(getMyOffer).not.toHaveBeenCalled();
    // dane z override trafiły do formularza
    expect(result.current.form.values.title).toBe('Cudza oferta');
  });
});
