import { apiGet, apiPost, apiSend } from './client';
import type {
  Category,
  Unit,
  OfferListItem,
  OfferInput,
  OfferDetail,
  PublicOffer,
  PublicOfferDetail,
  PublicFarmer,
  Page,
  Review,
} from '../types/models';
import type { GeocodeResult } from './location';
import type { AppliedFilters, CatalogSort } from '../pages/Offers/catalogParams';
import { buildOffersQuery } from '../pages/Offers/catalogParams';

/** Słownik kategorii (do selecta). */
export const getCategories = () => apiGet<Category[]>('/api/categories');

/** Słownik jednostek (do selecta). */
export const getUnits = () => apiGet<Unit[]>('/api/units');

/** Moje oferty (panel rolnika). */
export const getMyOffers = () => apiGet<OfferListItem[]>('/api/offers');

/** Publiczny katalog ofert (strona główna) — filtrowany/sortowany/paginowany kursorem. */
export const getPublicOffers = (filters: AppliedFilters, cursor?: string) =>
  apiGet<Page<PublicOffer>>(`/api/public/offers${buildOffersQuery(filters, cursor)}`);

/** Szczegóły pojedynczej publicznej oferty (strona /oferta/:id). */
export const getPublicOffer = (id: number) =>
  apiGet<PublicOfferDetail>(`/api/public/offers/${id}`);

/** Publiczny profil gospodarstwa (strona /gospodarstwo/:id). */
export const getPublicFarmer = (id: number) =>
  apiGet<PublicFarmer>(`/api/public/farmers/${id}`);

/** Aktywne oferty danego gospodarstwa — reużywa katalog z filtrem ?seller=. */
export const getFarmerOffers = (farmerId: number, sort: CatalogSort, cursor?: string) => {
  const p = new URLSearchParams({ seller: String(farmerId) });
  if (sort !== 'newest') p.set('sort', sort);
  if (cursor) p.set('cursor', cursor);
  return apiGet<Page<PublicOffer>>(`/api/public/offers?${p.toString()}`);
};

/** Opinie o gospodarstwie (paginacja kursorowa). */
export const getPublicFarmerReviews = (farmerId: number, cursor?: string) =>
  apiGet<Page<Review>>(
    `/api/public/farmers/${farmerId}/reviews${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
  );

/** Kategorie do filtrów katalogu (publiczne, bez logowania). */
export const getPublicCategories = () => apiGet<Category[]>('/api/public/categories');

/** Publiczne geokodowanie miejscowości (bez logowania) — do filtra odległości. */
export const geocodePublic = (q: string) =>
  apiGet<GeocodeResult[]>(`/api/public/geocode?q=${encodeURIComponent(q)}`);

/** Oferta do edycji. */
export const getMyOffer = (id: number) => apiGet<OfferDetail>(`/api/offers/${id}`);

/** Utwórz ofertę (publish=true → publikacja, false → szkic). `photosFailed` = oferta zapisana, ale zdjęcia nie. */
export const createOffer = (input: OfferInput, publish: boolean) =>
  apiPost<{ id: number; photosFailed?: boolean }>('/api/offers', { ...input, publish });

/** Edytuj ofertę. `photosFailed` = oferta zapisana, ale zdjęcia nie. */
export const updateOffer = (id: number, input: OfferInput) =>
  apiSend<{ id: number; photosFailed?: boolean }>('PATCH', `/api/offers/${id}`, input);

/** „Ukryj" = archiwizuj ofertę (przywracalne). */
export const archiveOffer = (id: number) =>
  apiSend<{ id: number }>('PATCH', `/api/offers/${id}/archive`);

/** „Przywróć" = odarchiwizuj ofertę (→ aktywna). */
export const restoreOffer = (id: number) =>
  apiSend<{ id: number }>('PATCH', `/api/offers/${id}/restore`);

/** Twarde usunięcie oferty (kaskadowo usuwa powiązania). */
export const deleteOffer = (id: number) => apiSend<null>('DELETE', `/api/offers/${id}`);
