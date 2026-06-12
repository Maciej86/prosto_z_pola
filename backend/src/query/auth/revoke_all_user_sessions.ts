import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

/**
 * Unieważnia WSZYSTKIE aktywne refresh tokeny użytkownika — wykonywane W RAMACH
 * przekazanej transakcji (`conn`), bo wołający (logout, reset hasła) ma już otwartą
 * transakcję i własne efekty uboczne.
 *
 * Najpierw `SELECT ... FOR UPDATE` blokuje wszystkie aktywne tokeny usera — dzięki
 * temu równoległy `/refresh` (rotacja) zostaje zaszeregowany: nie zdąży wstawić
 * świeżego tokenu, który przeżyłby unieważnienie (po commit zobaczy swój token jako
 * revoked i `rotate_refresh_token` zwróci null). Zamyka wyścig logout/reset vs rotacja.
 */
export const revoke_all_user_sessions = async (
  conn: PoolConnection,
  userId: number,
): Promise<void> => {
  await conn.execute<RowDataPacket[]>(
    `SELECT id FROM refresh_tokens WHERE user_id = :userId AND revoked = 0 FOR UPDATE`,
    { userId },
  );
  await conn.execute<ResultSetHeader>(
    `UPDATE refresh_tokens SET revoked = 1 WHERE user_id = :userId AND revoked = 0`,
    { userId },
  );
};
