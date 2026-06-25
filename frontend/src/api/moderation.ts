import { apiGet, apiPost, apiSend } from './client';
import type { ModerationEvent, ModerationOffer, ModerationReview, OfferDetail, OfferInput, Page } from '../types/models';
import type { EventInput, EventEditData } from './events';

/** Buduje query-string `?status=&q=&cursor=` (pomija puste i status='all'). */
const offersQuery = (status: string, q: string, cursor?: string): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (status !== 'all') p.set('status', status);
  if (q.trim()) p.set('q', q.trim());
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Lista ofert do moderacji (panel admina), stronicowana kursorowo. */
export const listModerationOffers = (status: string, q: string, cursor?: string) =>
  apiGet<Page<ModerationOffer>>(`/api/admin/offers${offersQuery(status, q, cursor)}`);

/** Pojedyncza oferta do formularza edycji admina (GET /api/admin/offers/:id, bez guardu właściciela). */
export const getAdminOffer = (id: number) => apiGet<OfferDetail>(`/api/admin/offers/${id}`);

/** Edycja oferty przez admina (PATCH /api/admin/offers/:id). */
export const adminUpdateOffer = (id: number, input: OfferInput) =>
  apiSend<{ id: number }>('PATCH', `/api/admin/offers/${id}`, input);

/** Ukrycie oferty przez admina (POST /api/admin/offers/:id/hide). */
export const hideOffer = (id: number, reason?: string) =>
  apiPost<{ id: number }>(`/api/admin/offers/${id}/hide`, { reason });

/** Przywrócenie ukrytej oferty przez admina (POST /api/admin/offers/:id/restore). */
export const restoreOffer = (id: number, reason?: string) =>
  apiPost<{ id: number }>(`/api/admin/offers/${id}/restore`, { reason });

/** Twarde usunięcie oferty przez admina (DELETE /api/admin/offers/:id). */
export const adminDeleteOffer = (id: number, reason?: string) =>
  apiSend<null>('DELETE', `/api/admin/offers/${id}`, { reason });

/** Buduje query-string `?visibility=&q=&cursor=` (pomija puste i visibility='all'). */
const eventsQuery = (visibility: string, q: string, cursor?: string): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (visibility !== 'all') p.set('visibility', visibility);
  if (q.trim()) p.set('q', q.trim());
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Lista wydarzeń do moderacji (panel admina), stronicowana kursorowo. */
export const listModerationEvents = (visibility: string, q: string, cursor?: string) =>
  apiGet<Page<ModerationEvent>>(`/api/admin/events${eventsQuery(visibility, q, cursor)}`);

/** Pojedyncze wydarzenie do formularza edycji admina. */
export const getAdminEvent = (id: number) => apiGet<EventEditData>(`/api/admin/events/${id}`);

/** Edycja wydarzenia przez admina. */
export const adminUpdateEvent = (id: number, input: EventInput) =>
  apiSend<{ id: number }>('PATCH', `/api/admin/events/${id}`, input);

/** Ukrycie wydarzenia przez admina. */
export const hideEventAdmin = (id: number, reason?: string) =>
  apiPost<{ id: number }>(`/api/admin/events/${id}/hide`, { reason });

/** Przywrócenie wydarzenia przez admina. */
export const restoreEventAdmin = (id: number, reason?: string) =>
  apiPost<{ id: number }>(`/api/admin/events/${id}/restore`, { reason });

/** Twarde usunięcie wydarzenia przez admina. */
export const adminDeleteEvent = (id: number, reason?: string) =>
  apiSend<null>('DELETE', `/api/admin/events/${id}`, { reason });

/** Buduje query-string `?visibility=&q=&cursor=` dla opinii (pomija puste i visibility='all'). */
const reviewsQuery = (visibility: string, q: string, cursor?: string): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (visibility !== 'all') p.set('visibility', visibility);
  if (q.trim()) p.set('q', q.trim());
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Lista opinii do moderacji (panel admina), stronicowana kursorowo. */
export const listModerationReviews = (visibility: string, q: string, cursor?: string) =>
  apiGet<Page<ModerationReview>>(`/api/admin/reviews${reviewsQuery(visibility, q, cursor)}`);

/** Ukrycie opinii przez admina (POST /api/admin/reviews/:id/hide). */
export const hideReview = (id: number, reason?: string) =>
  apiPost<{ id: number }>(`/api/admin/reviews/${id}/hide`, { reason });

/** Przywrócenie ukrytej opinii (POST /api/admin/reviews/:id/restore). */
export const restoreReview = (id: number) =>
  apiPost<{ id: number }>(`/api/admin/reviews/${id}/restore`, {});

/** Twarde usunięcie opinii — pojedyncze lub masowe (POST /api/admin/reviews/delete). */
export const adminDeleteReviews = (ids: number[]) =>
  apiPost<{ deleted: number }>(`/api/admin/reviews/delete`, { ids });
