// Typy odwzorowujące tabele w bazie (backend/db/schema.sql).
// Współdzielone przez widoki i hooki.

export type UserRole = 'farmer' | 'customer' | 'admin';
export type OfferStatus = 'draft' | 'scheduled' | 'active' | 'archived' | 'finished';
export type OfferUnit = 'kg' | 'crate' | 'sack_15kg' | 'piece';
export type PickupMethod = 'crate' | 'self_harvest';

export interface Category {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
}

export interface Offer {
  id: number;
  sellerId: number;
  categoryId: number;
  title: string;
  description: string | null;
  variety: string | null;
  unit: OfferUnit;
  priceCrate: number | null;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  minPurchase: number | null;
  pesticideFree: boolean;
  status: OfferStatus;
  address: string | null;
  lat: number | null;
  lng: number | null;
  createdAt: string;
}
