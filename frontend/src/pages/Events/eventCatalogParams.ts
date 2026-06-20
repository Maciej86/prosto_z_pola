// Czyste przekształcenia: URLSearchParams ↔ filtry katalogu wydarzeń oraz query-string do API.
// Bez Reacta — łatwe do prześledzenia i testu. Wzorzec: pages/Offers/catalogParams.ts.
import type { EventStatus } from '../Account/events/eventStatus';

export interface CatalogPoint {
  lat: number;
  lng: number;
}

export interface AppliedEventFilters {
  q: string;
  statuses: EventStatus[];
  point: CatalogPoint | null;
  loc: string; // etykieta miejscowości (do pola hero)
  km: number | null;
  from: string; // '' lub 'YYYY-MM-DD'
  to: string;
}

const STATUSES: EventStatus[] = ['ongoing', 'upcoming', 'ended'];
export const DEFAULT_STATUSES: EventStatus[] = ['ongoing', 'upcoming'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Czy zestaw statusów = domyślny (ongoing+upcoming), niezależnie od kolejności. */
export const isDefaultStatuses = (s: EventStatus[]): boolean =>
  s.length === DEFAULT_STATUSES.length && DEFAULT_STATUSES.every((d) => s.includes(d));

/** Odczyt zastosowanych filtrów z adresu (źródło prawdy). */
export const parseEventSearchParams = (sp: URLSearchParams): AppliedEventFilters => {
  const lat = Number(sp.get('lat'));
  const lng = Number(sp.get('lng'));
  const point =
    sp.get('lat') && sp.get('lng') && Number.isFinite(lat) && Number.isFinite(lng)
      ? { lat, lng }
      : null;
  const kmRaw = Number(sp.get('km'));
  const km = point && [10, 25, 50, 100].includes(kmRaw) ? kmRaw : null;

  const statusRaw = (sp.get('status') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is EventStatus => (STATUSES as string[]).includes(s));
  const statuses = statusRaw.length ? Array.from(new Set(statusRaw)) : [...DEFAULT_STATUSES];

  const from = DATE_RE.test(sp.get('from') ?? '') ? (sp.get('from') as string) : '';
  const to = DATE_RE.test(sp.get('to') ?? '') ? (sp.get('to') as string) : '';

  return { q: sp.get('q') ?? '', statuses, point, loc: sp.get('loc') ?? '', km, from, to };
};

/** Buduje query-string do GET /api/public/events (pomija puste i domyślne statusy). */
export const buildEventsQuery = (f: AppliedEventFilters, cursor?: string): string => {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (!isDefaultStatuses(f.statuses)) p.set('status', f.statuses.join(','));
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  if (f.point) {
    p.set('lat', String(f.point.lat));
    p.set('lng', String(f.point.lng));
  }
  if (f.km) p.set('km', String(f.km));
  if (cursor) p.set('cursor', cursor);
  const s = p.toString();
  return s ? `?${s}` : '';
};
