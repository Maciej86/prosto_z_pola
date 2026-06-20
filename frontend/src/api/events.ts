import { apiGet, apiPost, apiSend } from './client';
import type { AttendanceSummary, MyEvent, Page, PublicEventDetail } from '../types/models';
import type { AppliedEventFilters } from '../pages/Events/eventCatalogParams';
import { buildEventsQuery } from '../pages/Events/eventCatalogParams';

/** Filtr statusu listy „Biorę udział" (UI: wszystkie / obecne / nadchodzące / zakończone). */
export type EventStatusFilter = 'all' | 'ongoing' | 'upcoming' | 'ended';

/** Buduje query-string `?cursor=&limit=&status=` (pomija puste i status='all'). */
const listQuery = (cursor?: string, limit?: number, status: EventStatusFilter = 'all'): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (limit) p.set('limit', String(limit));
  if (status !== 'all') p.set('status', status);
  const qs = p.toString();
  return qs ? `?${qs}` : '';
};

/** Dane wysyłane przy tworzeniu wydarzenia (kształt zgodny z backendem). */
export interface EventInput {
  name: string;
  description: string;
  photos: string[];
  date: string | null;
  timeFrom: string;
  timeTo: string;
  scheduleMode: 'timed' | 'loose';
  schedule: { time: string; text: string }[];
}

/** Kształt danych edycji z backendu (zgodny z formularzem). */
export type EventEditData = EventInput;

export const createEvent = (input: EventInput) => apiPost<{ id: number }>('/api/events', input);

export const getMyEvents = () => apiGet<MyEvent[]>('/api/events/mine');

export const getMyEvent = (id: number) => apiGet<EventEditData>(`/api/events/${id}`);

export const updateEvent = (id: number, input: EventInput) =>
  apiSend<{ id: number }>('PATCH', `/api/events/${id}`, input);

export const hideEvent = (id: number) => apiSend('PATCH', `/api/events/${id}/hide`);

export const showEvent = (id: number) => apiSend('PATCH', `/api/events/${id}/show`);

export const deleteEvent = (id: number) => apiSend<null>('DELETE', `/api/events/${id}`);

export const getPublicEvent = (id: number, token?: string) =>
  apiGet<PublicEventDetail>(`/api/public/events/${id}${token ? `?token=${encodeURIComponent(token)}` : ''}`);

export const joinEvent = (id: number, token?: string) =>
  apiPost<AttendanceSummary>(`/api/public/events/${id}/attendees`, token ? { token } : {});

export const leaveEvent = (id: number, token?: string) =>
  apiSend<AttendanceSummary>('DELETE', `/api/public/events/${id}/attendees${token ? `?token=${encodeURIComponent(token)}` : ''}`);

export const getAttendingEvents = (
  cursor?: string,
  limit?: number,
  status: EventStatusFilter = 'all',
) => apiGet<Page<MyEvent>>(`/api/events/attending${listQuery(cursor, limit, status)}`);

/** Publiczny katalog wydarzeń (/wydarzenia) — filtrowany/paginowany kursorem. */
export const getPublicEvents = (filters: AppliedEventFilters, cursor?: string) =>
  apiGet<Page<MyEvent>>(`/api/public/events${buildEventsQuery(filters, cursor)}`);

/** Publiczne, widoczne wydarzenia danego rolnika (strona /gospodarstwo) — aktualne najpierw. */
export const getFarmerEvents = (farmerId: number, cursor?: string) =>
  apiGet<Page<MyEvent>>(
    `/api/public/farmers/${farmerId}/events${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
  );
