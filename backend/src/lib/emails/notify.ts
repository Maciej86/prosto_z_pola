import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { env } from '../../config/env.js';
import { sendMail } from '../mailer.js';
import { buildReservationCreatedEmail } from './reservation-created-email.js';
import { buildReservationConfirmedEmail } from './reservation-confirmed-email.js';
import { buildReviewReceivedEmail } from './review-received-email.js';
import { formatQuantityPl, type UnitForms } from '../units-pl.js';

/**
 * Powiadomienia e-mail (rezerwacje, opinie). Każda funkcja sama dociąga potrzebne dane
 * i wysyła maila. Wołane FIRE-AND-FORGET z warstwy zapytań (`void notify…().catch(log)`),
 * żeby awaria SMTP nigdy nie wywaliła operacji biznesowej.
 */

/**
 * Składa opis ilości z odmianą jednostki, np. „8 pęczków (gotowe do odbioru)" lub
 * „2 kilogramy (gotowe do odbioru) + 3 kilogramy (samozbiór)".
 * Odpowiednik frontu: `frontend/src/pages/Account/reservations/reservationQty.ts`
 * (te same etykiety i format — zmieniasz jedno, zmień drugie).
 */
const qtySummary = (
  qtyCrate: string | null,
  qtySelfHarvest: string | null,
  unitName: string,
  forms: UnitForms,
): string => {
  const parts: string[] = [];
  if (qtyCrate != null)
    parts.push(`${formatQuantityPl(Number(qtyCrate), forms, unitName)} (gotowe do odbioru)`);
  if (qtySelfHarvest != null)
    parts.push(`${formatQuantityPl(Number(qtySelfHarvest), forms, unitName)} (samozbiór)`);
  return parts.join(' + ');
};

interface ReservationNoticeRow extends RowDataPacket {
  farmerEmail: string;
  farmerName: string;
  farmName: string;
  customerEmail: string;
  customerName: string;
  offerTitle: string;
  unitName: string;
  name_one: string;
  name_few: string;
  name_many: string;
  qty_crate: string | null;
  qty_self_harvest: string | null;
}

const fetchReservationNotice = async (reservationId: number): Promise<ReservationNoticeRow | null> => {
  const [rows] = await pool.execute<ReservationNoticeRow[]>(
    `SELECT f.email AS farmerEmail, f.display_name AS farmerName,
            COALESCE(NULLIF(f.farm_name, ''), f.display_name) AS farmName,
            cu.email AS customerEmail, cu.display_name AS customerName,
            o.title AS offerTitle, un.name AS unitName,
            un.name_one, un.name_few, un.name_many,
            r.qty_crate, r.qty_self_harvest
       FROM reservations r
       JOIN offers o  ON o.id = r.offer_id
       JOIN units un  ON un.id = o.unit_id
       JOIN users f   ON f.id = o.seller_id
       JOIN users cu  ON cu.id = r.customer_id
      WHERE r.id = :reservationId
      LIMIT 1`,
    { reservationId },
  );
  return rows[0] ?? null;
};

/** ROLNIK dostaje maila o nowej rezerwacji (kto + co zarezerwował). */
export const notifyNewReservation = async (reservationId: number): Promise<void> => {
  const r = await fetchReservationNotice(reservationId);
  if (!r) return;
  const mail = buildReservationCreatedEmail({
    farmerName: r.farmerName,
    customerName: r.customerName,
    offerTitle: r.offerTitle,
    qtySummary: qtySummary(r.qty_crate, r.qty_self_harvest, r.unitName, {
      one: r.name_one,
      few: r.name_few,
      many: r.name_many,
    }),
    url: `${env.app.url}/konto/rezerwacje`,
  });
  await sendMail({ to: r.farmerEmail, subject: mail.subject, text: mail.text, html: mail.html });
};

/** KLIENT dostaje maila o potwierdzeniu rezerwacji przez rolnika. */
export const notifyReservationConfirmed = async (reservationId: number): Promise<void> => {
  const r = await fetchReservationNotice(reservationId);
  if (!r) return;
  const mail = buildReservationConfirmedEmail({
    customerName: r.customerName,
    farmName: r.farmName,
    offerTitle: r.offerTitle,
    qtySummary: qtySummary(r.qty_crate, r.qty_self_harvest, r.unitName, {
      one: r.name_one,
      few: r.name_few,
      many: r.name_many,
    }),
    url: `${env.app.url}/konto/rezerwacje`,
  });
  await sendMail({ to: r.customerEmail, subject: mail.subject, text: mail.text, html: mail.html });
};

interface ReviewNoticeRow extends RowDataPacket {
  farmerEmail: string;
  farmerName: string;
  authorName: string;
  verdict: 'up' | 'down';
  comment: string | null;
}

/** ROLNIK dostaje maila o nowej/zaktualizowanej opinii (łapka + komentarz). */
export const notifyNewReview = async (authorId: number, farmerId: number): Promise<void> => {
  const [rows] = await pool.execute<ReviewNoticeRow[]>(
    `SELECT f.email AS farmerEmail, f.display_name AS farmerName,
            a.display_name AS authorName, rv.rating AS verdict, rv.comment
       FROM reviews rv
       JOIN users f ON f.id = rv.farmer_id
       JOIN users a ON a.id = rv.author_id
      WHERE rv.author_id = :authorId AND rv.farmer_id = :farmerId
      LIMIT 1`,
    { authorId, farmerId },
  );
  const r = rows[0];
  if (!r) return;
  const mail = buildReviewReceivedEmail({
    farmerName: r.farmerName,
    authorName: r.authorName,
    verdict: r.verdict,
    comment: r.comment,
    url: `${env.app.url}/konto/opinie`,
  });
  await sendMail({ to: r.farmerEmail, subject: mail.subject, text: mail.text, html: mail.html });
};
