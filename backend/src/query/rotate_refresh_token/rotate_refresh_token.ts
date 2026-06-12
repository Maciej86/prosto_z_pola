import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';

interface TokenRow extends RowDataPacket {
  id: number;
  user_id: number;
  revoked: number;
  is_expired: number; // 1 = wygasł (porównanie zegarem bazy)
  email: string;
  role: 'farmer' | 'customer' | 'admin';
  displayName: string;
  farmName: string | null;
}

/** Dane użytkownika po udanej rotacji (do podpisania access tokenu i zwrotu na front). */
export interface RotatedUser {
  id: number;
  email: string;
  role: 'farmer' | 'customer' | 'admin';
  displayName: string;
  farmName: string | null;
}

export interface RotateInput {
  oldHash: string;
  newHash: string;
  ttlDays: number;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Rotacja refresh tokenu w JEDNEJ transakcji (FOR UPDATE szereguje równoległe próby):
 *  - znajdź stary token po hashu; brak / revoked / wygasły → null (sesja nieważna),
 *  - oznacz stary jako `revoked = 1`,
 *  - wstaw nowy token (hash) z nowym wygaśnięciem,
 *  - zwróć dane użytkownika.
 * Dzięki rotacji skradziony stary token przestaje działać po pierwszym użyciu przez usera.
 */
export const rotate_refresh_token = async (input: RotateInput): Promise<RotatedUser | null> => {
  try {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute<TokenRow[]>(
        `SELECT t.id, t.user_id, t.revoked,
                (t.expires_at < NOW()) AS is_expired,
                u.email, u.role,
                u.display_name AS displayName,
                u.farm_name    AS farmName
           FROM refresh_tokens t
           JOIN users u ON u.id = t.user_id
          WHERE t.token_hash = :oldHash
          LIMIT 1
          FOR UPDATE`,
        { oldHash: input.oldHash },
      );

      const row = rows[0];
      if (!row || row.revoked === 1 || row.is_expired === 1) {
        await conn.rollback();
        return null;
      }

      await conn.execute<ResultSetHeader>(
        `UPDATE refresh_tokens SET revoked = 1 WHERE id = :id`,
        { id: row.id },
      );
      await conn.execute<ResultSetHeader>(
        `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, ip, user_agent)
         VALUES (:userId, :newHash, DATE_ADD(NOW(), INTERVAL :ttlDays DAY), :ip, :userAgent)`,
        {
          userId: row.user_id,
          newHash: input.newHash,
          ttlDays: input.ttlDays,
          ip: input.ip ?? null,
          userAgent: input.userAgent ?? null,
        },
      );

      await conn.commit();
      return {
        id: row.user_id,
        email: row.email,
        role: row.role,
        displayName: row.displayName,
        farmName: row.farmName,
      };
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } catch (error) {
    logger.error('Błąd zapytania rotate_refresh_token', { error });
    return null;
  }
};
