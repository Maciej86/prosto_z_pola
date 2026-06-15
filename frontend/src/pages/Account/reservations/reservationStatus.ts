import type { ReservationStatus } from '../../../types/models';

/**
 * Prezentacja statusu rezerwacji: kolor Mantine (do pillów/akcentów) + klucz i18n
 * etykiety. Trzymane w jednym miejscu, bo używają tego boks, strona skanu i Przegląd.
 */
interface StatusMeta {
  color: string; // nazwa koloru z motywu (forest/tomato/honey) lub Mantine (gray)
  labelKey: string;
}

export const RESERVATION_STATUS_META: Record<ReservationStatus, StatusMeta> = {
  pending: { color: 'honey', labelKey: 'account.reservations.status.pending' },
  confirmed: { color: 'forest', labelKey: 'account.reservations.status.confirmed' },
  fulfilled: { color: 'gray', labelKey: 'account.reservations.status.fulfilled' },
  cancelled: { color: 'gray', labelKey: 'account.reservations.status.cancelled' },
  rejected: { color: 'tomato', labelKey: 'account.reservations.status.rejected' },
};
