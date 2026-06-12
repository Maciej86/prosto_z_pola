import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface OwnerRow extends RowDataPacket {
  user_id: number;
  email: string;
}

/** Właściciel unieważnionej sesji (do wpisu audytu). */
export interface RevokedOwner {
  userId: number;
  email: string;
}

/**
 * Wylogowanie: po hashu prezentowanego refresh tokenu ustala właściciela i
 * unieważnia WSZYSTKIE jego aktywne refresh tokeny — w JEDNEJ transakcji
 * (`FOR UPDATE`). Dzięki temu nie ma wyścigu z równoległym /refresh: gdyby
 * rotacja zdążyła wydać nowy token, ten też zostaje unieważniony, więc po
 * wylogowaniu żadna sesja nie zostaje żywa.
 *
 * (MVP: jeden user = jedna sesja, więc „wszystkie tokeny" = po prostu jego sesja.
 * Gdy dojdzie obsługa wielu urządzeń, trzeba będzie unieważniać selektywnie.)
 *
 * Idempotentne: nieznany token → null (nic nie zmienia).
 */
export const revoke_refresh_token = async (tokenHash: string): Promise<RevokedOwner | null> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.execute<OwnerRow[]>(
      `SELECT t.user_id, u.email
         FROM refresh_tokens t
         JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = :tokenHash
        LIMIT 1
        FOR UPDATE`,
      { tokenHash },
    );
    const row = rows[0];
    if (!row) {
      await conn.rollback();
      return null;
    }

    await conn.execute<ResultSetHeader>(
      `UPDATE refresh_tokens SET revoked = 1 WHERE user_id = :userId AND revoked = 0`,
      { userId: row.user_id },
    );

    await conn.commit();
    return { userId: row.user_id, email: row.email };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
};
