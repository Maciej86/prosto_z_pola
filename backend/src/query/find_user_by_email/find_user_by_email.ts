import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface UserRow extends RowDataPacket {
  id: number;
  email: string;
  displayName: string;
}

export interface BasicUser {
  id: number;
  email: string;
  displayName: string;
}

/**
 * Zwraca konto po e-mailu (niezależnie od statusu weryfikacji) — na potrzeby
 * resetu hasła. Brak konta → null. Trasa /forgot-password i tak odpowiada
 * zawsze identycznie, więc null nie zdradza, czy e-mail istnieje.
 */
export const find_user_by_email = async (email: string): Promise<BasicUser | null> => {
  const [rows] = await pool.execute<UserRow[]>(
    `SELECT id, email, display_name AS displayName
       FROM users
      WHERE email = :email
      LIMIT 1`,
    { email },
  );
  const row = rows[0];
  return row ? { id: row.id, email: row.email, displayName: row.displayName } : null;
};
