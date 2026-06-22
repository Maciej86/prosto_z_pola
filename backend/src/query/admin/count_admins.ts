import type { PoolConnection, RowDataPacket } from 'mysql2/promise';

interface CountRow extends RowDataPacket { n: number }

/** Liczba kont o roli admin (w ramach przekazanej transakcji — spójny odczyt). */
export const count_admins = async (conn: PoolConnection): Promise<number> => {
  const [rows] = await conn.execute<CountRow[]>(`SELECT COUNT(*) AS n FROM users WHERE role = 'admin'`);
  return Number(rows[0]?.n ?? 0);
};
