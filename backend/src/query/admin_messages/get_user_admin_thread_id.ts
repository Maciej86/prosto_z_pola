import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Czy użytkownik ma wątek z administracją (z choć jedną wiadomością). */
export const has_admin_thread = async (userId: number): Promise<boolean> => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT 1 FROM admin_conversations WHERE user_id = :userId AND last_message_at IS NOT NULL LIMIT 1`,
    { userId },
  );
  return rows.length > 0;
};
