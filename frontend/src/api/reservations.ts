import { apiGet, apiPost, apiSend, pageQuery } from './client';
import type { Reservation, Page } from '../types/models';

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

/** Rezerwacje zalogowanego klienta (panel klienta). */
export const listMyReservations = (cursor?: string, limit?: number) =>
  apiGet<Page<Reservation>>(`/api/reservations/mine${pageQuery(cursor, limit)}`);

/** Rezerwacje od klientów do ofert zalogowanego rolnika (panel rolnika). */
export const listIncomingReservations = (cursor?: string, limit?: number) =>
  apiGet<Page<Reservation>>(`/api/reservations/incoming${pageQuery(cursor, limit)}`);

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
