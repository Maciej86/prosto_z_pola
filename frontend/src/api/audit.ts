import { apiGet } from './client';
import type { AuditLogFilters, AuditRow, Page } from '../types/models';

/** Buduje query-string z filtrów (pomija puste). */
const auditQuery = (f: AuditLogFilters, cursor?: string): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (f.action) p.set('action', f.action);
  if (f.entityType) p.set('entityType', f.entityType);
  if (f.q && f.q.trim()) p.set('q', f.q.trim());
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  const qs = p.toString();
  return qs ? `?${qs}` : '';
};

/** Lista wpisów audit logu (panel admina), paginacja kursorowa. */
export const listAuditLog = (filters: AuditLogFilters, cursor?: string) =>
  apiGet<Page<AuditRow>>(`/api/admin/audit${auditQuery(filters, cursor)}`);
