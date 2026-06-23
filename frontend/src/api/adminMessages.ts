import { apiGet, apiPost, pageQuery } from './client';
import type { AdminConversationSummary, AdminThreadMessage, MentionableOffer, Page } from '../types/models';

/** Lista wątków administracji (panel admina), paginacja kursorowa. */
export const listAdminConversations = (cursor?: string) =>
  apiGet<Page<AdminConversationSummary>>(`/api/admin/conversations${pageQuery(cursor)}`);

/** Historia wątku z konkretnym użytkownikiem. */
export const listAdminThreadMessages = (userId: number, cursor?: string, limit?: number) =>
  apiGet<Page<AdminThreadMessage>>(`/api/admin/conversations/${userId}/messages${pageQuery(cursor, limit)}`);

/** Wyślij wiadomość od administracji (find-or-create wątku). */
export const sendAdminMessage = (userId: number, body: string) =>
  apiPost<{ conversationId: number; messageId: number }>(`/api/admin/conversations/${userId}/messages`, { body });

/** Aktywne oferty odbiorcy (gdy rolnik) — do podpowiedzi `@` w composerze admina. */
export const listAdminMentionableOffers = (userId: number) =>
  apiGet<MentionableOffer[]>(`/api/admin/conversations/${userId}/offers`);
