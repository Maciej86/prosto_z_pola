import type { RowDataPacket } from 'mysql2';
import { pool } from '../../../db/pool.js';
import { logger } from '../../../lib/logger.js';

export interface AdminStatsSummary {
  users: { farmer: number; customer: number; admin: number; blocked: number };
  offers: { draft: number; scheduled: number; active: number; archived: number; finished: number };
  reservations: { pending: number; confirmed: number; rejected: number; cancelled: number; fulfilled: number };
  events: { upcoming: number; past: number; hidden: number };
  reviews: { up: number; down: number; hidden: number };
  reports: { open: number };
}

interface CountRow extends RowDataPacket { k: string; c: number }
interface SingleRow extends RowDataPacket { c: number }
interface EventsRow extends RowDataPacket { upcoming: number | null; past: number | null; hidden: number | null }

/**
 * Zamienia wiersze {k, c} na obiekt, zachowując zera z `base` dla brakujących kluczy.
 * Klucz spoza `base` (np. nowa wartość ENUM dodana do schematu) jest POMIJANY, ale logowany —
 * inaczej wiersze zniknęłyby z sumy po cichu (`label` wskazuje, której agregacji dotyczy).
 */
const foldCounts = <T extends Record<string, number>>(label: string, base: T, rows: CountRow[]): T => {
  const out = { ...base };
  for (const row of rows) {
    if (row.k in out) (out as Record<string, number>)[row.k] = Number(row.c);
    else logger.warn('Statystyki: nieznany klucz agregacji (pominięty w sumie)', { label, key: row.k });
  }
  return out;
};

/** Zbiorcze liczby „stan teraz" dla panelu admina. Bez paginacji, bez filtrów. */
export const getStatsSummary = async (): Promise<AdminStatsSummary> => {
  // Zapytania są wzajemnie niezależne — odpalamy je równolegle (koszt = najwolniejsze, nie suma).
  const [
    [users],
    [blocked],
    [offers],
    [reservations],
    [reviews],
    [reviewsHidden],
    [events],
    [reports],
  ] = await Promise.all([
    pool.query<CountRow[]>('SELECT role AS k, COUNT(*) AS c FROM users GROUP BY role'),
    pool.query<SingleRow[]>('SELECT COUNT(*) AS c FROM users WHERE blocked_at IS NOT NULL'),
    pool.query<CountRow[]>('SELECT status AS k, COUNT(*) AS c FROM offers GROUP BY status'),
    pool.query<CountRow[]>('SELECT status AS k, COUNT(*) AS c FROM reservations GROUP BY status'),
    pool.query<CountRow[]>("SELECT rating AS k, COUNT(*) AS c FROM reviews GROUP BY rating"),
    pool.query<SingleRow[]>('SELECT COUNT(*) AS c FROM reviews WHERE moderated_at IS NOT NULL'),
    pool.query<EventsRow[]>(
      `SELECT
          SUM(event_date >= CURDATE()) AS upcoming,
          SUM(event_date <  CURDATE()) AS past,
          SUM(hidden_at IS NOT NULL)   AS hidden
       FROM events`,
    ),
    // „Otwarte zgłoszenia" liczymy jako różne treści (content_type, content_id) z ≥1 otwartym
    // zgłoszeniem — spójnie z plakietką nav (count_open_report_groups) i kolejką (list_reports_grouped),
    // które też grupują. Liczenie surowych wierszy zawyżałoby liczbę przy wielu zgłoszeniach na tę samą treść.
    pool.query<SingleRow[]>(
      `SELECT COUNT(*) AS c FROM (
         SELECT 1 FROM reports WHERE status = 'open' GROUP BY content_type, content_id
       ) g`,
    ),
  ]);

  const ev = events[0];
  return {
    users: {
      ...foldCounts('users.role', { farmer: 0, customer: 0, admin: 0 }, users),
      blocked: Number(blocked[0]?.c ?? 0),
    },
    offers: foldCounts('offers.status', { draft: 0, scheduled: 0, active: 0, archived: 0, finished: 0 }, offers),
    reservations: foldCounts('reservations.status', { pending: 0, confirmed: 0, rejected: 0, cancelled: 0, fulfilled: 0 }, reservations),
    events: {
      upcoming: Number(ev?.upcoming ?? 0),
      past: Number(ev?.past ?? 0),
      hidden: Number(ev?.hidden ?? 0),
    },
    reviews: {
      ...foldCounts('reviews.rating', { up: 0, down: 0 }, reviews),
      hidden: Number(reviewsHidden[0]?.c ?? 0),
    },
    reports: { open: Number(reports[0]?.c ?? 0) },
  };
};
