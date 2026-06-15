import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { notifyNewReview } from '../../lib/emails/notify.js';
import type { UpsertReviewInput } from '../../config/schemas.js';

export interface UpsertReviewContext {
  authorId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Dodaje LUB aktualizuje opinię autora o rolniku (jedna edytowalna opinia na rolnika —
 * pilnuje UNIQUE(author,farmer)). Warunek z dylematu: autor musi mieć u tego rolnika
 * rezerwację POTWIERDZONĄ lub odebraną (confirmed/fulfilled). Liczniki reputacji
 * (`users.thumbs_up/down`) przeliczamy w tej samej transakcji.
 */
export const upsert_review = async (
  input: UpsertReviewInput,
  ctx: UpsertReviewContext,
): Promise<ApiEnvelope<null>> => {
  try {
    if (input.farmerId === ctx.authorId) return fail('api.reviews.selfReview');

    // Warunek wejścia: realna, potwierdzona relacja z tym rolnikiem.
    const [eligible] = await pool.execute<RowDataPacket[]>(
      `SELECT 1
         FROM reservations r JOIN offers o ON o.id = r.offer_id
        WHERE r.customer_id = :authorId AND o.seller_id = :farmerId
          AND r.status IN ('confirmed','fulfilled')
        LIMIT 1`,
      { authorId: ctx.authorId, farmerId: input.farmerId },
    );
    if (eligible.length === 0) return fail('api.reviews.notEligible');

    const conn = await pool.getConnection();
    let created = false;
    try {
      await conn.beginTransaction();

      // Blokada wiersza rolnika serializuje równoległe oceny tego samego rolnika —
      // inaczej dwa upserty mogłyby policzyć `thumbs_*` na nieaktualnym snapshotcie
      // i rozjechać liczniki reputacji z faktyczną liczbą opinii.
      await conn.execute(`SELECT id FROM users WHERE id = :farmerId FOR UPDATE`, {
        farmerId: input.farmerId,
      });

      const [result] = await conn.execute<ResultSetHeader>(
        `INSERT INTO reviews (farmer_id, author_id, rating, comment)
         VALUES (:farmerId, :authorId, :rating, :comment)
         ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment)`,
        {
          farmerId: input.farmerId,
          authorId: ctx.authorId,
          rating: input.verdict,
          comment: input.comment?.trim() || null,
        },
      );
      // ON DUPLICATE KEY UPDATE: affectedRows 1 = wstawiono nową, 2 = zaktualizowano istniejącą.
      created = result.affectedRows === 1;

      // Przeliczamy denormalizowane liczniki reputacji rolnika z aktualnego stanu opinii.
      await conn.execute(
        `UPDATE users SET
           thumbs_up   = (SELECT COUNT(*) FROM reviews WHERE farmer_id = :farmerId AND rating = 'up'),
           thumbs_down = (SELECT COUNT(*) FROM reviews WHERE farmer_id = :farmerId AND rating = 'down')
         WHERE id = :farmerId`,
        { farmerId: input.farmerId },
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
        userId: ctx.authorId,
        userEmail: ctx.userEmail,
        action: created ? 'create' : 'update',
        entityType: 'review',
        entityId: input.farmerId, // opinia identyfikowana parą (autor, rolnik)
        dataAfter: { farmerId: input.farmerId, verdict: input.verdict },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt upsert_review nieudany', { err: e, farmerId: input.farmerId });
    }

    // Powiadomienie rolnika o opinii (nowej lub zmienionej) — fire-and-forget.
    void notifyNewReview(ctx.authorId, input.farmerId).catch((e) =>
      logger.error('notifyNewReview nieudany', { err: e, farmerId: input.farmerId }),
    );

    return ok(created ? 'api.reviews.created' : 'api.reviews.updated');
  } catch (error) {
    logger.error('Błąd upsert_review', { error });
    return fail('api.server.error');
  }
};
