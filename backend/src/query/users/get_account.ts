import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface AccountData {
  email: string;
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  bio: string | null;
}

interface Row extends RowDataPacket {
  email: string;
  display_name: string;
  farm_name: string | null;
  avatar_url: string | null;
  bio: string | null;
}

/** Dane profilu zalogowanego usera do formularza ustawień. */
export const get_account = async (userId: number): Promise<AccountData | null> => {
  const [rows] = await pool.execute<Row[]>(
    `SELECT email, display_name, farm_name, avatar_url, bio FROM users WHERE id = :userId LIMIT 1`,
    { userId },
  );
  const r = rows[0];
  if (!r) return null;
  return {
    email: r.email,
    displayName: r.display_name,
    farmName: r.farm_name,
    avatarUrl: r.avatar_url,
    bio: r.bio,
  };
};
