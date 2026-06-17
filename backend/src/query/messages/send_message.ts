import type { PoolConnection } from 'mysql2/promise';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { SendMessageInput } from '../../config/schemas.js';

export interface SendMessageContext {
  senderId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

interface OfferRow extends RowDataPacket {
  seller_id: number;
}
interface ConvRow extends RowDataPacket {
  id: number;
  customer_id: number;
  farmer_id: number;
}

/**
 * Ustala wątek dla wiadomości z OFERTY: nadawca = customer (inicjator),
 * sprzedawca oferty = farmer. Znajdź-lub-utwórz po parze (UNIQUE). Doklejamy
 * token oferty do treści. Zwraca { conversationId, body } albo kopertę błędu.
 * Działa na przekazanym połączeniu — całość jest w jednej transakcji.
 */
const resolveFromOffer = async (
  conn: PoolConnection,
  offerId: number,
  body: string,
  senderId: number,
): Promise<{ conversationId: number; body: string } | ApiEnvelope<null>> => {
  const [offers] = await conn.execute<OfferRow[]>(
    `SELECT seller_id FROM offers WHERE id = :offerId LIMIT 1`,
    { offerId },
  );
  const seller = offers[0]?.seller_id;
  if (!seller) return fail('api.messages.offerUnavailable');
  if (seller === senderId) return fail('api.messages.ownOffer');

  // INSERT ... ON DUPLICATE: gwarantuje jeden wątek na parę (customer=nadawca, farmer=sprzedawca).
  await conn.execute<ResultSetHeader>(
    `INSERT INTO conversations (customer_id, farmer_id)
       VALUES (:customerId, :farmerId)
       ON DUPLICATE KEY UPDATE id = id`,
    { customerId: senderId, farmerId: seller },
  );
  const [convs] = await conn.execute<ConvRow[]>(
    `SELECT id FROM conversations WHERE customer_id = :customerId AND farmer_id = :farmerId LIMIT 1`,
    { customerId: senderId, farmerId: seller },
  );
  const conversationId = convs[0]!.id;
  // Token oferty na początku treści (front zamieni na link z tytułem).
  return { conversationId, body: `[[offer:${offerId}]]\n${body}` };
};

/**
 * Ustala wątek dla wiadomości DO ROLNIKA (bez oferty): nadawca = customer (inicjator),
 * cel = rolnik. Znajdź-lub-utwórz po parze (UNIQUE). Bez tokenu oferty.
 */
const resolveFromFarmer = async (
  conn: PoolConnection,
  farmerId: number,
  senderId: number,
): Promise<{ conversationId: number } | ApiEnvelope<null>> => {
  if (farmerId === senderId) return fail('api.messages.ownOffer');
  const [farmers] = await conn.execute<RowDataPacket[]>(
    `SELECT id FROM users WHERE id = :farmerId AND role = 'farmer' LIMIT 1`,
    { farmerId },
  );
  if (!farmers[0]) return fail('api.farmer.notFound');

  await conn.execute<ResultSetHeader>(
    `INSERT INTO conversations (customer_id, farmer_id)
       VALUES (:customerId, :farmerId)
       ON DUPLICATE KEY UPDATE id = id`,
    { customerId: senderId, farmerId },
  );
  const [convs] = await conn.execute<ConvRow[]>(
    `SELECT id FROM conversations WHERE customer_id = :customerId AND farmer_id = :farmerId LIMIT 1`,
    { customerId: senderId, farmerId },
  );
  return { conversationId: convs[0]!.id };
};

/** Sprawdza, że nadawca jest uczestnikiem wątku z panelu. Działa na połączeniu transakcji. */
const resolveFromConversation = async (
  conn: PoolConnection,
  conversationId: number,
  senderId: number,
): Promise<{ conversationId: number } | ApiEnvelope<null>> => {
  const [convs] = await conn.execute<ConvRow[]>(
    `SELECT id, customer_id, farmer_id FROM conversations WHERE id = :id LIMIT 1`,
    { id: conversationId },
  );
  const c = convs[0];
  if (!c || (c.customer_id !== senderId && c.farmer_id !== senderId)) {
    return fail('api.messages.conversationNotFound');
  }
  return { conversationId };
};

/**
 * Wysyła wiadomość. Z oferty (`offerId`) znajduje/tworzy wątek i dokleja token oferty;
 * z panelu (`conversationId`) dopisuje do istniejącego wątku. Aktualizuje `last_message_at`.
 * Cała logika zapisu (wątek + wiadomość + last_message_at) w JEDNEJ transakcji na
 * dedykowanym połączeniu — inaczej padnięcie drugiego kroku zostawiłoby pusty wątek.
 * Zwraca kopertę z { conversationId, messageId }.
 */
export const send_message = async (
  input: SendMessageInput,
  ctx: SendMessageContext,
): Promise<ApiEnvelope<{ conversationId: number; messageId: number } | null>> => {
  try {
    const conn = await pool.getConnection();
    let conversationId: number;
    let messageId: number;
    try {
      await conn.beginTransaction();

      let body = input.body.trim();

      if (input.offerId != null) {
        const r = await resolveFromOffer(conn, input.offerId, body, ctx.senderId);
        if ('error' in r) {
          // Błąd walidacji celu — cofamy transakcję i zwracamy kopertę błędu.
          await conn.rollback();
          return r;
        }
        conversationId = r.conversationId;
        body = r.body;
      } else if (input.farmerId != null) {
        const r = await resolveFromFarmer(conn, input.farmerId, ctx.senderId);
        if ('error' in r) { await conn.rollback(); return r; }
        conversationId = r.conversationId;
      } else {
        const r = await resolveFromConversation(conn, input.conversationId!, ctx.senderId);
        if ('error' in r) {
          await conn.rollback();
          return r;
        }
        conversationId = r.conversationId;
      }

      const [result] = await conn.execute<ResultSetHeader>(
        `INSERT INTO messages (conversation_id, sender_id, body)
           VALUES (:conversationId, :senderId, :body)`,
        { conversationId, senderId: ctx.senderId, body },
      );
      messageId = result.insertId;

      await conn.execute<ResultSetHeader>(
        `UPDATE conversations SET last_message_at = NOW() WHERE id = :id`,
        { id: conversationId },
      );

      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    try {
      await writeAudit({
        userId: ctx.senderId,
        userEmail: ctx.userEmail,
        action: 'create',
        entityType: 'message',
        entityId: messageId,
        dataAfter: { conversationId }, // bez treści — minimalizacja danych
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt send_message nieudany', { err: e, messageId });
    }

    return ok('api.messages.sent', { conversationId, messageId });
  } catch (error) {
    logger.error('Błąd send_message', { error });
    return fail('api.server.error');
  }
};
