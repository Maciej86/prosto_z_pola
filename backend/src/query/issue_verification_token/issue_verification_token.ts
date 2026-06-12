import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface IssueTokenInput {
  userId: number;
  tokenHash: string;
  ttlHours: number;
}

/**
 * Wystawia nowy token weryfikacyjny dla użytkownika:
 *  1) oznacza wszystkie jego dotąd nieużyte tokeny jako użyte (unieważnienie),
 *  2) wstawia nowy token z wygaśnięciem NOW() + ttlHours (liczone zegarem bazy).
 * Całość w transakcji — albo oba kroki, albo żaden.
 */
export const issue_verification_token = async (input: IssueTokenInput): Promise<void> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.execute<ResultSetHeader>(
      `UPDATE email_verification_tokens
          SET consumed_at = NOW()
        WHERE user_id = :userId AND consumed_at IS NULL`,
      { userId: input.userId },
    );

    await conn.execute<ResultSetHeader>(
      `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at)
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
