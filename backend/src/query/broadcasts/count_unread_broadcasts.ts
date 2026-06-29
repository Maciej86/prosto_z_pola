import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Liczba nieprzeczytanych ogłoszeń dla roli usera — do plakietki „Ogłoszenia". */
export const count_unread_broadcasts = async (userId: number): Promise<number> => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS c
       FROM broadcasts b
       JOIN users u ON u.id = :userId
      WHERE u.blocked_at IS NULL
        AND b.created_at > COALESCE(u.announcements_read_at, u.created_at)
        AND ( (b.audience = 'all'       AND u.role IN ('farmer','customer'))
           OR (b.audience = 'farmers'   AND u.role = 'farmer')
           OR (b.audience = 'customers' AND u.role = 'customer') )`,
    { userId },
  );
  return Number((rows[0] as { c: number }).c);
};
