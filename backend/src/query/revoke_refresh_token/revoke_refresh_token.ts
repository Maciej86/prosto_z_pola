import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface OwnerRow extends RowDataPacket {
  user_id: number;
  email: string;
}

/** Właściciel unieważnionego tokenu (do wpisu audytu). */
export interface RevokedOwner {
  userId: number;
  email: string;
}

/**
 * Unieważnia refresh token po jego hashu (logout). Idempotentne — jeśli token
 * nie istnieje albo jest już unieważniony, po prostu nic nie zmienia. Zwraca
 * właściciela (do audytu) albo null, gdy tokenu nie znaleziono.
 */
export const revoke_refresh_token = async (tokenHash: string): Promise<RevokedOwner | null> => {
  const conn = await pool.getConnection();
  try {
    // Najpierw odczytujemy właściciela (do audytu), potem unieważniamy.
    const [rows] = await conn.execute<OwnerRow[]>(
      `SELECT t.user_id, u.email
         FROM refresh_tokens t
         JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = :tokenHash
        LIMIT 1`,
      { tokenHash },
    );
    const row = rows[0];

    await conn.execute<ResultSetHeader>(
      `UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = :tokenHash`,
      { tokenHash },
    );
    return row ? { userId: row.user_id, email: row.email } : null;
  } finally {
    conn.release();
  }
};
