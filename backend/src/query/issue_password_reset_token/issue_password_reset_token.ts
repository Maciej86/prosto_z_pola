import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface IssueResetTokenInput {
  userId: number;
  tokenHash: string;
  ttlHours: number;
}

/**
 * Wystawia nowy token resetu hasła:
 *  1) usuwa wszystkie dotychczasowe tokeny usera (unieważnienie — zostaje tylko nowy),
 *  2) wstawia nowy z wygaśnięciem NOW() + ttlHours (zegar bazy).
 * Całość w transakcji — albo oba kroki, albo żaden.
 */
export const issue_password_reset_token = async (input: IssueResetTokenInput): Promise<void> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.execute<ResultSetHeader>(
      `DELETE FROM password_reset_tokens WHERE user_id = :userId`,
      { userId: input.userId },
    );

    await conn.execute<ResultSetHeader>(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES (:userId, :tokenHash, DATE_ADD(NOW(), INTERVAL :ttlHours HOUR))`,
      { userId: input.userId, tokenHash: input.tokenHash, ttlHours: input.ttlHours },
    );

    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
};
