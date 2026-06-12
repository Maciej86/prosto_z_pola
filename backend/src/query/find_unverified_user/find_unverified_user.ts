import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface UserRow extends RowDataPacket {
  id: number;
  email: string;
  displayName: string;
}

export interface UnverifiedUser {
  id: number;
  email: string;
  displayName: string;
}

/**
 * Zwraca konto po e-mailu TYLKO gdy istnieje i jest niezweryfikowane.
 * W innym wypadku null (konto nie istnieje LUB już zweryfikowane) — dzięki temu
 * trasa /resend-verification reaguje tak samo i nie zdradza, czy e-mail jest w bazie.
 */
export const find_unverified_user = async (email: string): Promise<UnverifiedUser | null> => {
  const [rows] = await pool.execute<UserRow[]>(
    `SELECT id, email, display_name AS displayName
       FROM users
      WHERE email = :email AND email_verified_at IS NULL
      LIMIT 1`,
    { email },
  );
  const row = rows[0];
  return row ? { id: row.id, email: row.email, displayName: row.displayName } : null;
};
