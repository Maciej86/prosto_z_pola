import { randomBytes } from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { notifyNewReservation } from '../../lib/emails/notify.js';
import type { CreateReservationInput } from '../../config/schemas.js';

interface OfferRow extends RowDataPacket {
  seller_id: number;
  status: string;
  pickup_crate: number;
  pickup_self_harvest: number;
  price_crate: string | null;
  price_self_harvest: string | null;
}

// Kod QR: 12 znaków z alfabetu bez znaków mylących (0/O, 1/I/L). Wystarczająco losowy,
// żeby był nieodgadywalny (sekret na bilecie), a unikalność dopina UNIQUE w bazie.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const generateCode = (): string =>
  Array.from(randomBytes(12), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');

export interface CreateReservationContext {
  customerId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Tworzy rezerwację odbioru z katalogu. Reguły:
 *  - oferta musi istnieć i być aktywna,
 *  - nie można rezerwować WŁASNEJ oferty,
 *  - ilość można podać tylko dla sposobu odbioru włączonego w ofercie.
 * Zwraca kopertę z { id, code }.
 */
export const create_reservation = async (
  input: CreateReservationInput,
  ctx: CreateReservationContext,
): Promise<ApiEnvelope<{ id: number; code: string } | null>> => {
  try {
    const [offers] = await pool.execute<OfferRow[]>(
      `SELECT seller_id, status, pickup_crate, pickup_self_harvest, price_crate, price_self_harvest
         FROM offers WHERE id = :offerId LIMIT 1`,
      { offerId: input.offerId },
    );
    const offer = offers[0];
    if (!offer || offer.status !== 'active') return fail('api.reservations.offerUnavailable');
    if (offer.seller_id === ctx.customerId) return fail('api.reservations.ownOffer');

    // Nie pozwalamy rezerwować sposobem, którego oferta nie udostępnia.
    if (input.qtyCrate != null && offer.pickup_crate !== 1) {
      return fail('api.reservations.methodUnavailable');
    }
    if (input.qtySelfHarvest != null && offer.pickup_self_harvest !== 1) {
      return fail('api.reservations.methodUnavailable');
    }

    // Wstawienie z ponowną próbą na wypadek (mało prawdopodobnej) kolizji kodu.
    let insertId = 0;
    let code = '';
    for (let attempt = 0; attempt < 5; attempt += 1) {
      code = generateCode();
      try {
        const [result] = await pool.execute<ResultSetHeader>(
          `INSERT INTO reservations
             (offer_id, customer_id, qty_crate, qty_self_harvest, price_crate, price_self_harvest, message, code, status)
           VALUES (:offerId, :customerId, :qtyCrate, :qtySelfHarvest, :priceCrate, :priceSelfHarvest, :message, :code, 'pending')`,
          {
            offerId: input.offerId,
            customerId: ctx.customerId,
            qtyCrate: input.qtyCrate ?? null,
            qtySelfHarvest: input.qtySelfHarvest ?? null,
            // Snapshot ceny jednostkowej z chwili rezerwacji — tylko dla wybranych sposobów.
            priceCrate: input.qtyCrate != null ? offer.price_crate : null,
            priceSelfHarvest: input.qtySelfHarvest != null ? offer.price_self_harvest : null,
            message: input.message?.trim() || null,
            code,
          },
        );
        insertId = result.insertId;
        break;
      } catch (e) {
        if ((e as { code?: string }).code === 'ER_DUP_ENTRY') continue; // kolizja kodu → losuj nowy
        throw e;
      }
    }
    if (!insertId) return fail('api.server.error');

    try {
      await writeAudit({
        userId: ctx.customerId,
        userEmail: ctx.userEmail,
        action: 'create',
        entityType: 'reservation',
        entityId: insertId,
        dataAfter: { offerId: input.offerId, status: 'pending' },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt create_reservation nieudany', { err: e, insertId });
    }

    // Powiadomienie rolnika — fire-and-forget: awaria SMTP nie może wywalić rezerwacji.
    void notifyNewReservation(insertId).catch((e) =>
      logger.error('notifyNewReservation nieudany', { err: e, insertId }),
    );

    return ok('api.reservations.created', { id: insertId, code });
  } catch (error) {
    logger.error('Błąd create_reservation', { error });
    return fail('api.server.error');
  }
};
