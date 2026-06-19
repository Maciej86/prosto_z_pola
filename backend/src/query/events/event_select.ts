import type { RowDataPacket } from 'mysql2';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

/** Wydarzenie zwracane do frontu (kształt 1:1 z modelem Event na froncie). */
export interface EventListItem {
  id: number;
  title: string;
  description: string | null;
  startsAt: string; // 'YYYY-MM-DDTHH:MM:SS' (czas lokalny, bez konwersji TZ)
  endsAt: string | null;
  locationName: string | null;
  organizerId: number;
  organizerName: string;
  coverUrl: string | null; // miniatura w karcie panelu
  hidden: boolean; // hidden_at IS NOT NULL
  attendeeCount: number; // liczba zapisanych uczestników (event_attendees)
}

export interface EventDbRow extends RowDataPacket {
  id: number;
  title: string;
  description: string | null;
  eventDate: string; // 'YYYY-MM-DD'
  timeFrom: string | null; // 'HH:MM'
  timeTo: string | null; // 'HH:MM'
  organizerId: number;
  organizerName: string;
  coverUrl: string | null;
  hidden: 0 | 1; // mysql2 zwraca wynik (hidden_at IS NOT NULL) jako 0/1
  attendeeCount: number;
}

// Podzapytanie liczby uczestników — dołączane do listingów (alias attendeeCount).
export const ATTENDEE_COUNT_SUBQUERY =
  '(SELECT COUNT(*) FROM event_attendees ea WHERE ea.event_id = e.id) AS attendeeCount';

/** Składa startsAt/endsAt z daty + godzin (TZ-bezpiecznie, bez Date.toISOString). */
export const mapEventRow = (r: EventDbRow): EventListItem => ({
  id: r.id,
  title: r.title,
  description: r.description,
  startsAt: `${r.eventDate}T${r.timeFrom ?? '00:00'}:00`,
  endsAt: r.timeTo ? `${r.eventDate}T${r.timeTo}:00` : null,
  locationName: null,
  organizerId: r.organizerId,
  organizerName: r.organizerName,
  coverUrl: r.coverUrl,
  hidden: Boolean(r.hidden),
  attendeeCount: Number(r.attendeeCount ?? 0),
});

/** Filtr statusu listy wydarzeń (UI: wszystkie / obecne / nadchodzące / zakończone). */
export type EventStatusFilter = 'all' | 'ongoing' | 'upcoming' | 'ended';

// Granice czasowe wydarzenia liczone w SQL (spójne z frontowym eventStatus): start = dzień +
// time_from (lub 00:00), koniec = dzień + time_to (lub koniec dnia 23:59:59).
const START = `TIMESTAMP(e.event_date, COALESCE(e.time_from, '00:00:00'))`;
const END = `TIMESTAMP(e.event_date, COALESCE(e.time_to, '23:59:59'))`;

/**
 * Fragment WHERE dla filtra statusu (pusty dla 'all'). Wartość z allowlisty (typ) — bez SQL
 * injection; wszystkie wartości wstrzykiwane to literały SQL, nie dane użytkownika.
 */
export const eventStatusWhere = (status: EventStatusFilter): string => {
  switch (status) {
    case 'ongoing':
      return ` AND NOW() >= ${START} AND NOW() <= ${END}`;
    case 'upcoming':
      return ` AND NOW() < ${START}`;
    case 'ended':
      return ` AND NOW() > ${END}`;
    default:
      return '';
  }
};

/** Limit strony: 1..50, domyślnie 15 (jak w rezerwacjach). */
export const clampLimit = (limit: number): number =>
  Math.min(Math.max(Math.trunc(limit) || 15, 1), 50);

/**
 * Fragment WHERE kursora dla porządku ROSNĄCEGO (event_date ASC, id ASC) — lista wydarzeń
 * idzie „od najwcześniejszych". Kursor niesie datę (YYYY-MM-DD) ostatniego rekordu + id.
 */
export const eventCursorWhereAsc = (
  cursor: Cursor | null,
): { sql: string; params: Record<string, unknown> } => {
  if (!cursor) return { sql: '', params: {} };
  return {
    sql: ' AND (e.event_date > :cv OR (e.event_date = :cv AND e.id > :cid))',
    params: { cv: cursor.value, cid: cursor.id },
  };
};

/** Buduje stronę z (limit+1) wierszy: obcina nadmiarowy i koduje kursor z daty+id ostatniego. */
export const buildEventPage = (rows: EventDbRow[], limit: number): Page<EventListItem> => {
  const hasMore = rows.length > limit;
  const kept = hasMore ? rows.slice(0, limit) : rows;
  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(last.eventDate, last.id) : null;
  return { items: kept.map(mapEventRow), nextCursor };
};
