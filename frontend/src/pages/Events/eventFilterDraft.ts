import type { EventStatus } from '../Account/events/eventStatus';
import { isDefaultStatuses, type AppliedEventFilters } from './eventCatalogParams';

// Stan roboczy panelu filtrów (zaznaczenia przed „Filtruj"). Trzymany w EventsPage i
// współdzielony przez panel desktop oraz mobilną szufladę.
export interface EventPendingState {
  statuses: EventStatus[];
  km: number | null;
  from: string;
  to: string;
}

/** Zrzut zastosowanych filtrów (z URL) do stanu roboczego panelu. */
export const fromAppliedEvents = (a: AppliedEventFilters): EventPendingState => ({
  statuses: a.statuses,
  km: a.km,
  from: a.from,
  to: a.to,
});

/** Czy w buforze jest jakikolwiek NIEDOMYŚLNY filtr (warunek aktywności „Filtruj"/„Wyczyść"). */
export const hasAnyEventFilter = (p: EventPendingState): boolean =>
  !isDefaultStatuses(p.statuses) || p.km !== null || p.from !== '' || p.to !== '';
