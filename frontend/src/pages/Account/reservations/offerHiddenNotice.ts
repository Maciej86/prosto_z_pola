import type { ReservationStatus } from '../../../types/models';

/** Decyzja o nakładce „oferta ukryta" na karcie rezerwacji. null = nie pokazuj. */
export interface OfferHiddenNotice {
  kind: 'farmer' | 'admin';
  showMessageButton: boolean; // przycisk „Napisz do rolnika" tylko przy ukryciu przez rolnika
}

/**
 * Czy i jak pokazać nakładkę o ukryciu oferty. Tylko u KLIENTA, tylko dla
 * AKTYWNEJ rezerwacji (pending/confirmed) i tylko gdy oferta jest świadomie ukryta.
 */
export const offerHiddenNotice = (
  perspective: 'farmer' | 'customer',
  status: ReservationStatus,
  offerHiddenBy: 'farmer' | 'admin' | null,
): OfferHiddenNotice | null => {
  if (perspective !== 'customer') return null;
  if (status !== 'pending' && status !== 'confirmed') return null;
  if (offerHiddenBy === null) return null;
  return { kind: offerHiddenBy, showMessageButton: offerHiddenBy === 'farmer' };
};
