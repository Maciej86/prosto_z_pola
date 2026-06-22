import { apiGet, apiPost, apiSend } from './client';
import type { AdminUser, AdminUserRoleFilter, Page } from '../types/models';

/** Buduje query-string `?cursor=&limit=&role=&q=` (pomija puste i role='all'). */
const listQuery = (cursor: string | undefined, role: AdminUserRoleFilter, q: string): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (role !== 'all') p.set('role', role);
  if (q.trim()) p.set('q', q.trim());
  const qs = p.toString();
  return qs ? `?${qs}` : '';
};

/** Lista użytkowników (panel admina), strona po stronie. */
export const listUsers = (cursor: string | undefined, role: AdminUserRoleFilter, q: string) =>
  apiGet<Page<AdminUser>>(`/api/admin/users${listQuery(cursor, role, q)}`);

export const blockUser = (id: number) => apiPost<null>(`/api/admin/users/${id}/block`, {});
export const unblockUser = (id: number) => apiPost<null>(`/api/admin/users/${id}/unblock`, {});
export const promoteUser = (id: number) => apiPost<null>(`/api/admin/users/${id}/promote`, {});
export const demoteUser = (id: number) => apiPost<null>(`/api/admin/users/${id}/demote`, {});
export const deleteUser = (id: number) => apiSend<null>('DELETE', `/api/admin/users/${id}`);
