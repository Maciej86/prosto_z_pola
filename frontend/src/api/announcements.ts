import { apiGet, pageQuery } from './client';
import type { Announcement, Page } from '../types/models';

/** Ogłoszenia widoczne dla zalogowanego użytkownika (oznacza przeczytane na 1. stronie). */
export const listAnnouncements = (cursor?: string) =>
  apiGet<Page<Announcement>>(`/api/announcements${pageQuery(cursor)}`);

/** Liczba nieprzeczytanych ogłoszeń (plakietka nawigacji). */
export const announcementsUnreadCount = () =>
  apiGet<{ count: number }>('/api/announcements/unread-count');
