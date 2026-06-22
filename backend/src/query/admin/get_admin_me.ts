import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface AdminMe {
  id: number;
  email: string;
  displayName: string;
}

interface Row extends RowDataPacket {
  id: number;
  email: string;
  display_name: string;
}

/** Podstawowe dane zalogowanego admina (potwierdzenie dostępu do panelu). */
export const get_admin_me = async (userId: number): Promise<AdminMe | null> => {
  const [rows] = await pool.execute<Row[]>(
    `SELECT id, email, display_name FROM users WHERE id = :userId LIMIT 1`,
    { userId },
  );
  const r = rows[0];
  if (!r) return null;
  return { id: r.id, email: r.email, displayName: r.display_name };
};
