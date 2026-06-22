import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { PublicUser } from '../../lib/user.js';

/** Dane konta do logowania: publiczny kształt + pola wrażliwe (NIE wychodzą na zewnątrz). */
export interface LoginUser extends PublicUser {
  passwordHash: string;
  emailVerifiedAt: string | null;
  blockedAt: string | null;
}

// Wiersz z bazy — aliasy SQL zwracają dokładnie kształt LoginUser (camelCase),
// więc nie potrzeba ręcznego remapu pole-po-polu.
type LoginUserRow = RowDataPacket & LoginUser;

/**
 * Znajduje konto po e-mailu na potrzeby logowania. Zwraca też `passwordHash`
 * (do porównania bcrypt w trasie) oraz `emailVerifiedAt` (blokada niezweryfikowanych).
 * Brak konta → null.
 */
export const find_user_for_login = async (email: string): Promise<LoginUser | null> => {
  const [rows] = await pool.execute<LoginUserRow[]>(
    `SELECT id, email, role,
            display_name      AS displayName,
            farm_name         AS farmName,
            avatar_url        AS avatarUrl,
            password_hash     AS passwordHash,
            email_verified_at AS emailVerifiedAt,
            blocked_at        AS blockedAt
       FROM users
      WHERE email = :email
      LIMIT 1`,
    { email },
  );
  return rows[0] ?? null;
};
