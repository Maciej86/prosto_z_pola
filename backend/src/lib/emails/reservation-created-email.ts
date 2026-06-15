import { buildLinkEmail, escapeHtml, type BuiltEmail } from './build-link-email.js';

export interface ReservationCreatedEmailParams {
  /** Rolnik — odbiorca (powitanie). */
  farmerName: string;
  /** Kto zarezerwował (nick klienta). */
  customerName: string;
  offerTitle: string;
  /** Gotowy opis ilości, np. „2 skrzynka + 3 samozbiór (za pęczek)". */
  qtySummary: string;
  /** Link do panelu rezerwacji. */
  url: string;
}

/**
 * Mail do ROLNIKA o nowej rezerwacji od klienta (kto + co). Treść klienta/oferty
 * escapujemy, bo w `intro/action` builder wstrzykuje ją do HTML bez escapowania.
 */
export const buildReservationCreatedEmail = ({
  farmerName,
  customerName,
  offerTitle,
  qtySummary,
  url,
}: ReservationCreatedEmailParams): BuiltEmail =>
  buildLinkEmail({
    subject: 'Nowa rezerwacja — Prosto z Pola',
    displayName: farmerName,
    intro: `${escapeHtml(customerName)} złożył nową rezerwację: „${escapeHtml(offerTitle)}” — ${escapeHtml(qtySummary)}.`,
    action: 'Potwierdź lub odrzuć rezerwację w panelu:',
    buttonLabel: 'Zobacz rezerwacje',
    url,
    footer: 'Otrzymujesz tę wiadomość, bo prowadzisz gospodarstwo w Prosto z Pola.',
  });
