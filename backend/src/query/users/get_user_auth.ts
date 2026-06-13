import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface Row extends RowDataPacket {
  password_hash: string;
  email: string;
}

/** password_hash + email zalogowanego usera (weryfikacja bieżącego hasła, audyt). */
export const get_user_auth = async (
  userId: number,
): Promise<{ passwordHash: string; email: string } | null> => {
  const [rows] = await pool.execute<Row[]>(
    `SELECT password_hash, email FROM users WHERE id = :userId LIMIT 1`,
    { userId },
  );
  const r = rows[0];
  return r ? { passwordHash: r.password_hash, email: r.email } : null;
};
