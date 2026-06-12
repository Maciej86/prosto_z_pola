import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../db/pool.js';
import { ok, fail, type ApiEnvelope } from './response.js';
import { logger } from './logger.js';

/**
 * Wspólny mechanizm jednorazowych tokenów z TTL (weryfikacja e-maila, reset hasła).
 * Surowy token zna tylko klient (link w mailu), w bazie jest sam hash. Jednorazowość
 * realizujemy przez USUNIĘCIE wiersza po użyciu (nie soft-delete) — brak wiersza =
 * token nieznany/zużyty. Tabela jest UNIĄ literałów (nie wejściem użytkownika), więc
 * interpolacja nazwy do SQL jest bezpieczna.
 */
export type SingleUseTokenTable = 'email_verification_tokens' | 'password_reset_tokens';

export interface IssueSingleUseTokenInput {
  userId: number;
  tokenHash: string;
  ttlHours: number;
}

/**
 * Wystawia nowy token dla użytkownika:
 *  1) usuwa wszystkie jego dotychczasowe tokeny tej kategorii (zostaje tylko nowy),
 *  2) wstawia nowy z wygaśnięciem NOW() + ttlHours.
 * Całość w transakcji.
 */
export const issueSingleUseToken = async (
  table: SingleUseTokenTable,
  input: IssueSingleUseTokenInput,
): Promise<void> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute<ResultSetHeader>(`DELETE FROM ${table} WHERE user_id = :userId`, {
      userId: input.userId,
    });
    await conn.execute<ResultSetHeader>(
      `INSERT INTO ${table} (user_id, token_hash, expires_at)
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

/** Kontekst ważnego tokenu przekazywany do efektu ubocznego (onValid). */
export interface ValidTokenContext {
  userId: number;
  email: string;
  emailVerifiedAt: string | null;
}

/** Klucze i18n koperty dla danej kategorii tokenu. */
export interface ConsumeKeys {
  invalid: string; // brak / już użyty
  expired: string; // po TTL
  success: string;
}

interface TokenRow extends RowDataPacket {
  id: number;
  user_id: number;
  email: string;
  emailVerifiedAt: string | null;
  is_expired: number; // 1 = wygasł (zegar bazy)
}

/**
 * Konsumuje token (po jego hashu) w JEDNEJ transakcji (SELECT ... FOR UPDATE
 * szereguje równoległe próby — np. dwuklik w link):
 *  - brak wiersza → fail(keys.invalid),
 *  - wygasł → fail(keys.expired),
 *  - OK → uruchamia `onValid(conn, ctx)` (efekt uboczny w tej samej transakcji),
 *         USUWA wiersz tokenu, commit, zwraca ok(keys.success, { userId, email, ...extra }).
 * `onValid` może zwrócić dodatkowe pola dołączane do `data` (np. emailJustVerified).
 */
export const consumeSingleUseToken = async <T extends object>(
  table: SingleUseTokenTable,
  tokenHash: string,
  keys: ConsumeKeys,
  onValid: (conn: PoolConnection, ctx: ValidTokenContext) => Promise<T>,
): Promise<ApiEnvelope<({ userId: number; email: string } & T) | null>> => {
  try {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute<TokenRow[]>(
        `SELECT t.id, t.user_id, u.email,
                u.email_verified_at AS emailVerifiedAt,
                (t.expires_at < NOW()) AS is_expired
           FROM ${table} t
           JOIN users u ON u.id = t.user_id
          WHERE t.token_hash = :tokenHash
          LIMIT 1
          FOR UPDATE`,
        { tokenHash },
      );

      const row = rows[0];
      if (!row) {
        await conn.rollback();
        return fail(keys.invalid);
      }
      if (row.is_expired) {
        await conn.rollback();
        return fail(keys.expired);
      }

      const ctx: ValidTokenContext = {
        userId: row.user_id,
        email: row.email,
        emailVerifiedAt: row.emailVerifiedAt,
      };
      const extra = await onValid(conn, ctx);

      await conn.execute<ResultSetHeader>(`DELETE FROM ${table} WHERE id = :id`, { id: row.id });

      await conn.commit();
      return ok(keys.success, { userId: ctx.userId, email: ctx.email, ...extra });
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  } catch (error) {
    logger.error('Błąd konsumpcji tokenu jednorazowego', { table, error });
    return fail('api.server.error');
  }
};
