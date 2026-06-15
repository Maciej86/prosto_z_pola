import { buildLinkEmail, escapeHtml, type BuiltEmail } from './build-link-email.js';

export interface ReservationConfirmedEmailParams {
  /** Klient — odbiorca (powitanie). */
  customerName: string;
  /** Gospodarstwo, które potwierdziło. */
  farmName: string;
  offerTitle: string;
  qtySummary: string;
  /** Link do panelu rezerwacji (tam klient pokaże kod QR). */
  url: string;
}

/** Mail do KLIENTA o potwierdzeniu rezerwacji przez rolnika. */
export const buildReservationConfirmedEmail = ({
  customerName,
  farmName,
  offerTitle,
  qtySummary,
  url,
}: ReservationConfirmedEmailParams): BuiltEmail =>
  buildLinkEmail({
    subject: 'Rezerwacja potwierdzona — Prosto z Pola',
    displayName: customerName,
    intro: `${escapeHtml(farmName)} potwierdził Twoją rezerwację: „${escapeHtml(offerTitle)}” — ${escapeHtml(qtySummary)}.`,
    action: 'Pokaż kod QR przy odbiorze — znajdziesz go w panelu, w zakładce Rezerwacje:',
    buttonLabel: 'Moje rezerwacje',
    url,
    footer: 'Płatność i odbiór ustalacie bezpośrednio z rolnikiem, na miejscu.',
  });
