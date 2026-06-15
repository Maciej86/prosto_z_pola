// Typy odwzorowujące tabele w bazie (backend/db/schema.sql).
// Współdzielone przez widoki i hooki.

export type UserRole = 'farmer' | 'customer' | 'admin';
export type OfferStatus = 'draft' | 'scheduled' | 'active' | 'archived' | 'finished';
export type PackageUnit = 'kg' | 'piece';
export type PickupMethod = 'crate' | 'self_harvest';

export interface Unit {
  id: number;
  name: string;
  slug: string;
  isPackage: boolean;
}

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
  unitId: number;
  packageUnit: PackageUnit | null;
  packageAmount: number | null;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  minPurchase: number | null;
  pesticideFree: boolean;
  status: OfferStatus;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
}

/** Dane formularza oferty wysyłane do API (create/update). */
export interface OfferInput {
  title: string;
  categoryId: number;
  unitId: number;
  description: string | null;
  packageUnit: PackageUnit | null;
  packageAmount: number | null;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  minPurchase: number | null;
  durationDays: number | null;
  photos: string[];
}

/** Pełna oferta zwracana do edycji (GET /api/offers/:id). */
export interface OfferDetail extends OfferInput {
  id: number;
  status: OfferStatus;
}

/** Pozycja PUBLICZNEGO katalogu ofert (strona główna) — to, co widzi klient bez logowania. */
export interface PublicOffer {
  id: number;
  title: string;
  description: string | null;
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  farmName: string | null;
  publishedAt: string | null;
  photos: string[]; // wszystkie URL-e zdjęć ([0] = główne)
}

/** Pozycja listy ofert w panelu (z nazwami kategorii i jednostki do kart). */
export interface OfferListItem {
  id: number;
  title: string;
  description: string | null;
  status: OfferStatus;
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  archivedReason: 'manual' | 'expired' | 'sold_out' | null;
  expiresAt: string | null;
  createdAt: string;
  photos: string[]; // wszystkie URL-e zdjęć w kolejności ([0] = główne)
}
