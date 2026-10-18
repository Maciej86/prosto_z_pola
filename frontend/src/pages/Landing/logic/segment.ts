// Grupa sprzedających na /sprzedawaj — z parametru `?dla=` (kampanie linkują wprost).

export const SELLER_SEGMENTS = ['gospodarstwo', 'wytworca', 'ogrodek'] as const;
export type SellerSegment = (typeof SELLER_SEGMENTS)[number];

export const DEFAULT_SEGMENT: SellerSegment = 'gospodarstwo';

export const parseSegment = (raw: string | null): SellerSegment =>
  SELLER_SEGMENTS.includes(raw as SellerSegment) ? (raw as SellerSegment) : DEFAULT_SEGMENT;
