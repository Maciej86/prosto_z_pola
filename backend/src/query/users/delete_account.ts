import { pool } from '../../db/pool.js';

/**
 * Anonimizuje e-mail w audycie (RODO) i kasuje usera — ATOMOWO w transakcji.
 * Kaskada FK usuwa oferty/zdjęcia/rezerwacje/opinie/tokeny; audit_log.user_id → NULL.
 * Kasowanie plików z dysku robi trasa (poza bazą).
 */
export const delete_account = async (userId: number): Promise<void> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `UPDATE audit_log SET user_email = :anon WHERE user_id = :userId`,
      { anon: `deleted-${userId}@anon.local`, userId },
    );
    await conn.execute(`DELETE FROM users WHERE id = :userId`, { userId });
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
