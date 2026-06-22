import type { PoolConnection, RowDataPacket } from 'mysql2/promise';

interface CountRow extends RowDataPacket { n: number }

/**
 * Liczba kont o roli admin — w ramach przekazanej transakcji, z `FOR UPDATE`.
 * Locking read blokuje wiersze adminów do końca transakcji wołającego, dzięki czemu
 * dwie równoległe degradacje/usunięcia nie zejdą wspólnie poniżej „ostatniego admina"
 * (bez locka każda transakcja liczyłaby starą wartość i obie by przeszły).
 */
export const count_admins = async (conn: PoolConnection): Promise<number> => {
  const [rows] = await conn.execute<CountRow[]>(`SELECT COUNT(*) AS n FROM users WHERE role = 'admin' FOR UPDATE`);
  return Number(rows[0]?.n ?? 0);
};
