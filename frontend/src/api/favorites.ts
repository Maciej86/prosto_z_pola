import { apiGet } from './client';
import type { FavoriteOffer, MyEvent } from '../types/models';

/** Oferty do strony „Ulubione" po liście ID (zwraca też wycofane — z polem `status`). */
export const getPublicOffersBatch = (ids: number[]): Promise<FavoriteOffer[]> =>
  ids.length === 0
    ? Promise.resolve([])
    : apiGet<FavoriteOffer[]>(`/api/public/offers/batch?ids=${ids.join(',')}`);

/** Wydarzenia do strony „Ulubione" po liście ID (zwraca też ukryte — z polem `hidden`). */
export const getPublicEventsBatch = (ids: number[]): Promise<MyEvent[]> =>
  ids.length === 0
    ? Promise.resolve([])
    : apiGet<MyEvent[]>(`/api/public/events/batch?ids=${ids.join(',')}`);
