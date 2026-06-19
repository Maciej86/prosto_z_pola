import { apiGet, apiPost } from './client';
import type { Event } from '../types/models';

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

export const createEvent = (input: EventInput) => apiPost<{ id: number }>('/api/events', input);

export const getMyEvents = () => apiGet<Event[]>('/api/events/mine');
