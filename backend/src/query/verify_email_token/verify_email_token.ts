import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { logger } from '../../lib/logger.js';

interface TokenRow extends RowDataPacket {
  id: number;
  user_id: number;
  email: string;
  is_expired: number; // 1 = wygasł (porównanie zegarem bazy)
}

export interface VerifiedData {
  userId: number;
  email: string;
}

/**
 * Weryfikuje token (po jego hashu) w JEDNEJ transakcji:
 *  - SELECT ... FOR UPDATE blokuje wiersz tokenu, więc równoległe próby
 *    (np. dwuklik w link, prefetch klienta poczty) są szeregowane — druga
 *    nie znajdzie już wiersza (został usunięty) i dostanie verifyInvalid.
 *  - brak wiersza (nieznany / już użyty) → fail('api.auth.verifyInvalid'),
 *  - wygasł → fail('api.auth.verifyExpired'),
 *  - OK → ustawia users.email_verified_at = NOW(), USUWA wiersz tokenu
 *         (jednorazowość przez brak wiersza), zwraca ok(..., { userId, email }).
 */
export const verify_email_token = async (
  tokenHash: string,
): Promise<ApiEnvelope<VerifiedData | null>> => {
  try {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute<TokenRow[]>(
        `SELECT t.id, t.user_id, u.email,
                (t.expires_at < NOW()) AS is_expired
           FROM email_verification_tokens t
           JOIN users u ON u.id = t.user_id
          WHERE t.token_hash = :tokenHash
          LIMIT 1
          FOR UPDATE`,
        { tokenHash },
      );

      const row = rows[0];
      if (!row) {
        await conn.rollback();
        return fail('api.auth.verifyInvalid');
      }
      if (row.is_expired) {
        await conn.rollback();
        return fail('api.auth.verifyExpired');
      }

      await conn.execute<ResultSetHeader>(
        `UPDATE users SET email_verified_at = NOW() WHERE id = :userId`,
        { userId: row.user_id },
      );
      // Jednorazowość przez usunięcie wiersza (nie soft-delete) — RODO/minimalizacja.
      await conn.execute<ResultSetHeader>(
        `DELETE FROM email_verification_tokens WHERE id = :id`,
        { id: row.id },
      );

      await conn.commit();
      return ok('api.auth.verifySuccess', { userId: row.user_id, email: row.email });
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } catch (error) {
    logger.error('Błąd zapytania verify_email_token', { error });
    return fail('api.server.error');
  }
};
