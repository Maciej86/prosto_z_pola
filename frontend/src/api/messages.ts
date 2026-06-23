import { apiGet, apiPost, pageQuery } from './client';
import type {
  AdminThreadMessage,
  ConversationMeta,
  ConversationSummary,
  MentionableOffer,
  Message,
  Page,
} from '../types/models';

/** Maksymalna długość jednej wiadomości (znaki). MUSI być spójne z backendem
 *  (`sendMessageSchema.body` w `backend/src/config/schemas.ts`). */
export const MESSAGE_BODY_MAX = 500;

/** Wyślij wiadomość ze strony oferty (znajdzie/utworzy wątek, doklei link do oferty). */
export const sendMessageFromOffer = (offerId: number, body: string) =>
  apiPost<{ conversationId: number; messageId: number }>('/api/messages', { offerId, body });

/** Wyślij wiadomość w istniejącym wątku (panel). */
export const sendMessageToConversation = (conversationId: number, body: string) =>
  apiPost<{ conversationId: number; messageId: number }>('/api/messages', { conversationId, body });

/** Wyślij wiadomość do rolnika bez kontekstu oferty (strona gospodarstwa). */
export const sendMessageToFarmer = (farmerId: number, body: string) =>
  apiPost<{ conversationId: number; messageId: number }>('/api/messages', { farmerId, body });

/** Moja lista czatów (nieprzeczytane na górze). */
export const listConversations = () =>
  apiGet<ConversationSummary[]>('/api/messages/conversations');

/** Metadane wątku — tożsamość rozmówcy (do nagłówka rozmowy). */
export const getConversation = (id: number) =>
  apiGet<ConversationMeta>(`/api/messages/conversations/${id}`);

/** Historia wiadomości w wątku (paginacja kursorowa, najnowsze pierwsze). */
export const listMessages = (conversationId: number, cursor?: string, limit?: number) =>
  apiGet<Page<Message>>(`/api/messages/conversations/${conversationId}/messages${pageQuery(cursor, limit)}`);

/** Aktywne oferty rolnika z wątku — do `@`. */
export const listMentionableOffers = (conversationId: number) =>
  apiGet<MentionableOffer[]>(`/api/messages/conversations/${conversationId}/offers`);

/** Liczba nieprzeczytanych (plakietka w nawigacji). */
export const getUnreadCount = () =>
  apiGet<{ count: number }>('/api/messages/unread-count');

/** Czy zalogowany użytkownik ma wątek z administracją. */
export const getAdminThreadExists = () =>
  apiGet<{ exists: boolean }>('/api/messages/admin-thread');

/** Historia wątku administracji (strona użytkownika). */
export const listAdminThreadForUser = (cursor?: string, limit?: number) =>
  apiGet<Page<AdminThreadMessage>>(`/api/messages/admin-thread/messages${pageQuery(cursor, limit)}`);

/** Odpowiedź użytkownika w wątku administracji. */
export const replyToAdmin = (body: string) =>
  apiPost<{ conversationId: number; messageId: number }>('/api/messages/admin-thread', { body });
