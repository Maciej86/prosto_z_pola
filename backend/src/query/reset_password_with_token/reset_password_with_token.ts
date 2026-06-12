import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { logger } from '../../lib/logger.js';

interface TokenRow extends RowDataPacket {
  id: number;
  user_id: number;
  email: string;
  is_expired: number; // 1 = wygasł (zegar bazy)
}

export interface ResetData {
  userId: number;
  email: string;
}

/**
 * Resetuje hasło na podstawie tokenu (po jego hashu) w JEDNEJ transakcji
 * (SELECT ... FOR UPDATE szereguje równoległe próby — np. dwuklik w link):
 *  - brak wiersza (nieznany / już użyty) → fail('api.auth.resetInvalid'),
 *  - wygasł → fail('api.auth.resetExpired'),
 *  - OK → ustawia users.password_hash = nowy hash,
 *         ustawia email_verified_at = NOW() jeśli było NULL (klik w link z maila
 *           dowodzi kontroli nad skrzynką),
 *         USUWA wiersz tokenu (jednorazowość przez brak wiersza),
 *         UNIEWAŻNIA WSZYSTKIE refresh tokeny usera (wylogowanie wszystkich urządzeń),
 *         zwraca ok('api.auth.resetSuccess', { userId, email }).
 */
export const reset_password_with_token = async (
  tokenHash: string,
  newPasswordHash: string,
): Promise<ApiEnvelope<ResetData | null>> => {
  try {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute<TokenRow[]>(
        `SELECT t.id, t.user_id, u.email,
                (t.expires_at < NOW()) AS is_expired
           FROM password_reset_tokens t
           JOIN users u ON u.id = t.user_id
          WHERE t.token_hash = :tokenHash
          LIMIT 1
          FOR UPDATE`,
        { tokenHash },
      );

      const row = rows[0];
      if (!row) {
        await conn.rollback();
        return fail('api.auth.resetInvalid');
      }
      if (row.is_expired) {
        await conn.rollback();
        return fail('api.auth.resetExpired');
      }

      // Nowe hasło + (przy okazji) potwierdzenie adresu, jeśli jeszcze niezweryfikowany.
      await conn.execute<ResultSetHeader>(
        `UPDATE users
            SET password_hash = :passwordHash,
                email_verified_at = COALESCE(email_verified_at, NOW())
          WHERE id = :userId`,
        { passwordHash: newPasswordHash, userId: row.user_id },
      );
      // Jednorazowość przez usunięcie wiersza (nie soft-delete) — RODO/minimalizacja.
      await conn.execute<ResultSetHeader>(
        `DELETE FROM password_reset_tokens WHERE id = :id`,
        { id: row.id },
      );
      // Wylogowanie wszystkich sesji — po zmianie hasła stare tokeny mają przestać działać.
      await conn.execute<ResultSetHeader>(
        `UPDATE refresh_tokens SET revoked = 1 WHERE user_id = :userId AND revoked = 0`,
        { userId: row.user_id },
      );

      await conn.commit();
      return ok('api.auth.resetSuccess', { userId: row.user_id, email: row.email });
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } catch (error) {
    logger.error('Błąd zapytania reset_password_with_token', { error });
    return fail('api.server.error');
  }
};
