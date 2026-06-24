import { apiGet, apiPost, apiSend } from './client';
import type { ModerationOffer, OfferDetail, OfferInput, Page } from '../types/models';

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
