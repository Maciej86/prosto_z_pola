import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface NewUserRow {
  email: string;
  passwordHash: string;
  role: 'farmer' | 'customer';
  displayName: string;
  farmName: string | null;
}

/**
 * Wstawia użytkownika do tabeli `users` i zwraca jego nowe id.
 * Duplikat e‑maila (UNIQUE) wyleci tu jako błąd `ER_DUP_ENTRY` — obsługuje go
 * warstwa service (zamienia na 409). Trzymamy tylko hash hasła, nigdy jawne.
 */
export const insertUser = async (user: NewUserRow): Promise<number> => {
  const [result] = await pool.execute<ResultSetHeader>(
    `INSERT INTO users (email, password_hash, role, display_name, farm_name)
     VALUES (:email, :passwordHash, :role, :displayName, :farmName)`,
    {
      email: user.email,
      passwordHash: user.passwordHash,
      role: user.role,
      displayName: user.displayName,
      farmName: user.farmName,
    },
  );
  return result.insertId;
};
