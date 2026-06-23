import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/**
 * Liczba nieprzeczytanych wiadomości zalogowanego użytkownika (suma po wszystkich
 * wątkach): wiadomości od drugiej strony nowsze niż mój *_last_read_at. Do plakietki w nawigacji.
 */
export const unread_count = async (me: number): Promise<number> => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS n
       FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
      WHERE m.sender_id <> :me
        AND ((c.customer_id = :me AND (c.customer_last_read_at IS NULL OR m.created_at > c.customer_last_read_at))
          OR (c.farmer_id   = :me AND (c.farmer_last_read_at   IS NULL OR m.created_at > c.farmer_last_read_at)))`,
    { me },
  );
  const [adminRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS n
       FROM admin_messages m
       JOIN admin_conversations c ON c.id = m.admin_conversation_id
      WHERE c.user_id = :me AND m.from_admin = 1
        AND (c.user_last_read_at IS NULL OR m.created_at > c.user_last_read_at)`,
    { me },
  );
  return Number(rows[0]?.n ?? 0) + Number(adminRows[0]?.n ?? 0);
};
