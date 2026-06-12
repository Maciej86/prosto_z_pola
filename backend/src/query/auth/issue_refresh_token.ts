import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface IssueRefreshTokenInput {
  userId: number;
  tokenHash: string;
  ttlDays: number;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Zapisuje nowy refresh token (jego hash) z wygaśnięciem NOW() + ttlDays.
 * Surowy token zna tylko przeglądarka (ciasteczko) — w bazie jest sam hash.
 * `ip`/`user_agent` zapisujemy pomocniczo (diagnostyka / przyszłe „aktywne sesje").
 */
export const issue_refresh_token = async (input: IssueRefreshTokenInput): Promise<void> => {
  await pool.execute<ResultSetHeader>(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, ip, user_agent)
     VALUES (:userId, :tokenHash, DATE_ADD(NOW(), INTERVAL :ttlDays DAY), :ip, :userAgent)`,
    {
      userId: input.userId,
      tokenHash: input.tokenHash,
      ttlDays: input.ttlDays,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
    },
  );
};
