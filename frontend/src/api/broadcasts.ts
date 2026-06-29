import { apiGet, apiPost, apiSend, pageQuery } from './client';
import type { Broadcast, BroadcastAudience, Page } from '../types/models';

/** Rozesłanie ogłoszenia (panel admina). Zwraca id + szacowaną liczbę odbiorców. */
export const createBroadcast = (input: { audience: BroadcastAudience; subject: string; body: string }) =>
  apiPost<{ id: number; recipients: number }>('/api/admin/broadcasts', input);

/** Historia wysłanych ogłoszeń (panel admina), paginacja kursorowa. */
export const listBroadcasts = (cursor?: string) =>
  apiGet<Page<Broadcast>>(`/api/admin/broadcasts${pageQuery(cursor)}`);

/** Twarde usunięcie ogłoszenia. */
export const deleteBroadcast = (id: number) =>
  apiSend<null>('DELETE', `/api/admin/broadcasts/${id}`);
