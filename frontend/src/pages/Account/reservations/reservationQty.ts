import type { TFunction } from 'i18next';
import type { Reservation } from '../../../types/models';
import { formatQuantity } from '../../../core/format/units';

/**
 * Czytelny opis ilości rezerwacji z podziałem na sposób odbioru i odmianą jednostki,
 * np. „8 pęczków (gotowe do odbioru) + 3 pęczki (samozbiór)". Wspólne dla modalu QR,
 * modalu potwierdzenia i strony skanu (wcześniej powielone w 3 miejscach).
 */
export const formatReservationQty = (r: Reservation, t: TFunction): string =>
  [
    r.qtyCrate != null &&
      `${formatQuantity(r.qtyCrate, r.unitForms, r.unitName)} (${t('account.reservations.pickup.crate')})`,
    r.qtySelfHarvest != null &&
      `${formatQuantity(r.qtySelfHarvest, r.unitForms, r.unitName)} (${t('account.reservations.pickup.selfHarvest')})`,
  ]
    .filter(Boolean)
    .join(' + ');
