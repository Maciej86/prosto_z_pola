import { eventStatusesWhere, type EventStatus } from './event_select.js';

export interface CatalogPoint {
  lat: number;
  lng: number;
}

/** Filtry katalogu wydarzeń po walidacji/normalizacji (czysty wynik parsera). */
export interface EventCatalogFilters {
  q: string | null;
  statuses: EventStatus[];
  point: CatalogPoint | null;
  km: number | null; // 10|25|50 (100 = bez limitu → null); bez punktu zawsze null
  from: string | null; // 'YYYY-MM-DD'
  to: string | null; // 'YYYY-MM-DD'
}

const STATUSES: EventStatus[] = ['ongoing', 'upcoming', 'ended'];
const DEFAULT_STATUSES: EventStatus[] = ['ongoing', 'upcoming'];
const KM_VALUES = [10, 25, 50, 100];
const KM_NO_LIMIT = 100;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Czyta i NORMALIZUJE filtry z `req.query` (allowlisty, fallbacki). Czysta funkcja — cała
 * walidacja w jednym, testowalnym miejscu. Pusty/niepoprawny status → domyślne
 * [ongoing, upcoming]. Brak punktu ⇒ km ignorowane. from>to ⇒ zamiana (defensywnie).
 */
export const parseEventCatalogQuery = (query: Record<string, unknown>): EventCatalogFilters => {
  const str = (v: unknown): string => (typeof v === 'string' ? v : '');

  const q = str(query.q).trim().slice(0, 100) || null;

  const statusRaw = str(query.status)
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is EventStatus => (STATUSES as string[]).includes(s));
  const statuses = statusRaw.length ? Array.from(new Set(statusRaw)) : [...DEFAULT_STATUSES];

  const latStr = str(query.lat);
  const lngStr = str(query.lng);
  const lat = Number(latStr);
  const lng = Number(lngStr);
  const inRange = lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  const point =
    latStr !== '' && lngStr !== '' && Number.isFinite(lat) && Number.isFinite(lng) && inRange
      ? { lat, lng }
      : null;

  const kmRaw = Number(query.km);
  const km = point && KM_VALUES.includes(kmRaw) && kmRaw < KM_NO_LIMIT ? kmRaw : null;

  let from = DATE_RE.test(str(query.from)) ? str(query.from) : null;
  let to = DATE_RE.test(str(query.to)) ? str(query.to) : null;
  if (from && to && from > to) [from, to] = [to, from];

  return { q, statuses, point, km, from, to };
};

/**
 * Dystans w km (Haversine) do lokalizacji ORGANIZATORA. :lat/:lng = punkt odniesienia,
 * u = JOIN users po organizer_id. LEAST chroni ACOS przed >1.
 */
export const EVENT_HAVERSINE_KM = `(6371 * ACOS(LEAST(1, COS(RADIANS(:lat)) * COS(RADIANS(u.loc_lat)) * COS(RADIANS(u.loc_lng) - RADIANS(:lng)) + SIN(RADIANS(:lat)) * SIN(RADIANS(u.loc_lat)))))`;

/** Dystans z NULL-ami (brak współrzędnych organizatora) zepchniętymi na koniec. */
export const EVENT_DIST = `COALESCE(${EVENT_HAVERSINE_KM}, 999999)`;

/**
 * WHERE filtrów katalogu (fraza/data/odległość) + fragment statusów. Status dokładany przez
 * współdzielony `eventStatusesWhere` (zwraca już prefiks ` AND (...)` lub '').
 */
export const buildEventCatalogWhere = (
  f: EventCatalogFilters,
): { sql: string; params: Record<string, unknown> } => {
  const parts: string[] = [];
  const params: Record<string, unknown> = {};

  if (f.q) {
    parts.push(
      "(e.title LIKE :q OR e.description LIKE :q OR COALESCE(NULLIF(u.farm_name, ''), u.display_name) LIKE :q)",
    );
    params.q = `%${f.q}%`;
  }

  if (f.from) {
    parts.push('e.event_date >= :from');
    params.from = f.from;
  }
  if (f.to) {
    parts.push('e.event_date <= :to');
    params.to = f.to;
  }

  if (f.point && f.km) {
    parts.push(`${EVENT_DIST} <= :km`);
    params.lat = f.point.lat;
    params.lng = f.point.lng;
    params.km = f.km;
  }

  const base = parts.length ? ` AND ${parts.join(' AND ')}` : '';
  return { sql: base + eventStatusesWhere(f.statuses), params };
};
