import { apiGet, apiPost, apiSend } from './client';
import type { Reservation, Page } from '../types/models';

/** Filtr statusu listy rezerwacji (UI: wszystkie / oczekujące / potwierdzone / odebrane / odrzucone). */
export type ReservationStatusFilter = 'all' | 'pending' | 'confirmed' | 'fulfilled' | 'rejected';

/** Buduje query-string `?cursor=&limit=&status=` (pomija puste i status='all'). */
const listQuery = (cursor?: string, limit?: number, status: ReservationStatusFilter = 'all'): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (limit) p.set('limit', String(limit));
  if (status !== 'all') p.set('status', status);
  const qs = p.toString();
  return qs ? `?${qs}` : '';
};

/** Dane wysyłane przy tworzeniu rezerwacji (ilości rozbite na sposoby odbioru). */
export interface CreateReservationInput {
  offerId: number;
  qtyCrate?: number | null;
  qtySelfHarvest?: number | null;
  message?: string;
}

/** Utwórz rezerwację odbioru z katalogu (klient lub rolnik). Zwraca kopertę z { id, code }. */
export const createReservation = (input: CreateReservationInput) =>
  apiPost<{ id: number; code: string }>('/api/reservations', input);

/** Rezerwacje zalogowanego klienta (panel klienta); opcjonalny filtr statusu. */
export const listMyReservations = (cursor?: string, limit?: number, status: ReservationStatusFilter = 'all') =>
  apiGet<Page<Reservation>>(`/api/reservations/mine${listQuery(cursor, limit, status)}`);

/** Rezerwacje od klientów do ofert zalogowanego rolnika (panel rolnika); opcjonalny filtr statusu. */
export const listIncomingReservations = (cursor?: string, limit?: number, status: ReservationStatusFilter = 'all') =>
  apiGet<Page<Reservation>>(`/api/reservations/incoming${listQuery(cursor, limit, status)}`);

/** Publiczny podgląd rezerwacji po tajnym kodzie z QR (strona skanu `/r/:code`). */
export const getReservationByCode = (code: string) =>
  apiGet<Reservation>(`/api/reservations/code/${encodeURIComponent(code)}`);

/** Rolnik potwierdza rezerwację. */
export const confirmReservation = (id: number) =>
  apiSend<null>('PATCH', `/api/reservations/${id}/confirm`);

/** Rolnik odrzuca rezerwację. */
export const rejectReservation = (id: number) =>
  apiSend<null>('PATCH', `/api/reservations/${id}/reject`);

/** Klient wycofuje własną rezerwację. */
export const cancelReservation = (id: number) =>
  apiSend<null>('PATCH', `/api/reservations/${id}/cancel`);

/** Rolnik-właściciel potwierdza odbiór po zeskanowaniu kodu QR. */
export const fulfillReservation = (code: string) =>
  apiPost<null>(`/api/reservations/code/${encodeURIComponent(code)}/fulfill`, {});
