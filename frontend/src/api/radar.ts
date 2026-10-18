import { apiGet, apiPost, apiSend } from './client';
import type { OwnEvent, RadarItem, RadarItemStatus, RadarRunResult, RadarSource, RadarSourceInput } from '../types/models';

const BASE = '/api/admin/marketing/radar';

export const listRadarSources = () => apiGet<RadarSource[]>(`${BASE}/sources`);
export const createRadarSource = (input: RadarSourceInput) => apiPost<{ id: number }>(`${BASE}/sources`, input);
export const updateRadarSource = (id: number, input: RadarSourceInput) => apiSend<null>('PUT', `${BASE}/sources/${id}`, input);
export const deleteRadarSource = (id: number) => apiSend<null>('DELETE', `${BASE}/sources/${id}`);
/** Pobiera źródła teraz (wszystkie włączone albo jedno). Może potrwać — każde źródło to pobranie + AI. */
export const fetchRadar = (sourceId?: number) =>
  apiPost<RadarRunResult[]>(`${BASE}/fetch${sourceId ? `?sourceId=${sourceId}` : ''}`, {});
export const listRadarItems = (status: RadarItemStatus) => apiGet<RadarItem[]>(`${BASE}/items?status=${status}`);
export const setRadarItemStatus = (id: number, status: RadarItemStatus) =>
  apiSend<null>('PATCH', `${BASE}/items/${id}`, { status });
export const createPostFromRadarItem = (id: number) => apiPost<{ id: number }>(`${BASE}/items/${id}/post`, {});
export const listOwnEvents = () => apiGet<OwnEvent[]>(`${BASE}/own-events`);
