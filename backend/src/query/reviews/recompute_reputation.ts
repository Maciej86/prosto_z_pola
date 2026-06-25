import type { PoolConnection } from 'mysql2/promise';

/**
 * Przelicza zdenormalizowane liczniki reputacji rolnika (`users.thumbs_up/down`)
 * z opinii o nim, licząc TYLKO widoczne (moderated_at IS NULL). Wołać wewnątrz
 * transakcji, po `SELECT … FOR UPDATE` na wierszu rolnika (serializacja zmian liczników).
 */
export const recomputeReputation = async (conn: PoolConnection, farmerId: number): Promise<void> => {
  await conn.execute(
    `UPDATE users SET
       thumbs_up   = (SELECT COUNT(*) FROM reviews WHERE farmer_id = :farmerId AND rating = 'up'   AND moderated_at IS NULL),
       thumbs_down = (SELECT COUNT(*) FROM reviews WHERE farmer_id = :farmerId AND rating = 'down' AND moderated_at IS NULL)
     WHERE id = :farmerId`,
    { farmerId },
  );
};
