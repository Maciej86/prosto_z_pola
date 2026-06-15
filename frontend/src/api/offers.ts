import { apiGet, apiPost, apiSend } from './client';
import type {
  Category,
  Unit,
  OfferListItem,
  OfferInput,
  OfferDetail,
  PublicOffer,
} from '../types/models';

/** Słownik kategorii (do selecta). */
export const getCategories = () => apiGet<Category[]>('/api/categories');

/** Słownik jednostek (do selecta). */
export const getUnits = () => apiGet<Unit[]>('/api/units');

/** Moje oferty (panel rolnika). */
export const getMyOffers = () => apiGet<OfferListItem[]>('/api/offers');

/** Publiczny katalog ofert (strona główna) — bez logowania, oferty wszystkich rolników. */
export const getPublicOffers = () => apiGet<PublicOffer[]>('/api/public/offers');

/** Kategorie do filtrów katalogu (publiczne, bez logowania). */
export const getPublicCategories = () => apiGet<Category[]>('/api/public/categories');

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
