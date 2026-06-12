import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface UserRow extends RowDataPacket {
  id: number;
  email: string;
  role: 'farmer' | 'customer' | 'admin';
  displayName: string;
  farmName: string | null;
  passwordHash: string;
  emailVerifiedAt: string | null;
}

/** Pełne dane konta potrzebne do logowania (z hashem hasła — NIE wychodzi na zewnątrz). */
export interface LoginUser {
  id: number;
  email: string;
  role: 'farmer' | 'customer' | 'admin';
  displayName: string;
  farmName: string | null;
  passwordHash: string;
  emailVerifiedAt: string | null;
}

/**
 * Znajduje konto po e-mailu na potrzeby logowania. Zwraca też `passwordHash`
 * (do porównania bcrypt w trasie) oraz `emailVerifiedAt` (blokada niezweryfikowanych).
 * Brak konta → null.
 */
export const find_user_for_login = async (email: string): Promise<LoginUser | null> => {
  const [rows] = await pool.execute<UserRow[]>(
    `SELECT id, email, role,
            display_name      AS displayName,
            farm_name         AS farmName,
            password_hash     AS passwordHash,
            email_verified_at AS emailVerifiedAt
       FROM users
      WHERE email = :email
      LIMIT 1`,
    { email },
  );
  const row = rows[0];
  return row
    ? {
        id: row.id,
        email: row.email,
        role: row.role,
        displayName: row.displayName,
        farmName: row.farmName,
        passwordHash: row.passwordHash,
        emailVerifiedAt: row.emailVerifiedAt,
      }
    : null;
};
