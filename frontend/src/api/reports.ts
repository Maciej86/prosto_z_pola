import { apiGet, apiPost } from './client';
import type { Page, ReportContentType, ReportGroup, ReportItem, ReportReason } from '../types/models';

/** Zgłoszenie treści przez zalogowanego użytkownika. */
export const submitReport = (input: { contentType: ReportContentType; contentId: number; reason: ReportReason; comment?: string }) =>
  apiPost<{ id: number }>('/api/reports', input);

/** Kolejka zgłoszeń (panel admina), grupowana per treść. */
export const listReports = (status: string, cursor?: string) => {
  const p = new URLSearchParams();
  if (status) p.set('status', status);
  if (cursor) p.set('cursor', cursor);
  const s = p.toString();
  return apiGet<Page<ReportGroup>>(`/api/admin/reports${s ? `?${s}` : ''}`);
};

/** Zgłoszenia pojedynczej grupy (rozwinięcie). */
export const listReportsForContent = (contentType: ReportContentType, contentId: number) =>
  apiGet<ReportItem[]>(`/api/admin/reports/${contentType}/${contentId}`);

/** Domknięcie grupy. */
export const resolveReports = (input: { contentType: ReportContentType; contentId: number; status: 'resolved' | 'dismissed' }) =>
  apiPost<{ closed: number }>('/api/admin/reports/resolve', input);

/** Liczba otwartych grup (plakietka nawigacji). */
export const reportsOpenCount = () => apiGet<{ count: number }>('/api/admin/reports/open-count');
