import type { AppliedFilters } from './catalogParams';

// Stan roboczy panelu filtrów (zaznaczenia przed kliknięciem „Filtruj"). Trzymany w
// OffersPage i współdzielony przez panel desktop oraz mobilną szufladę.
export interface PendingState {
  cats: string[];
  pickupCrate: boolean;
  pickupSelfHarvest: boolean;
  km: number | null;
}

/** Zrzut zastosowanych filtrów (z URL) do stanu roboczego panelu. */
export const fromApplied = (a: AppliedFilters): PendingState => ({
  cats: a.cats,
  pickupCrate: a.pickupCrate,
  pickupSelfHarvest: a.pickupSelfHarvest,
  km: a.km,
});

/** Czy w stanie roboczym zaznaczono jakikolwiek filtr (warunek aktywności „Filtruj"). */
export const hasAnyPending = (p: PendingState): boolean =>
  p.cats.length > 0 || p.pickupCrate || p.pickupSelfHarvest || p.km !== null;
