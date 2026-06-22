import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { revoke_all_user_sessions } from '../auth/revoke_all_user_sessions.js';
import { selfGuard, promoteGuard, type AdminActionResult } from './guards.js';

interface TargetRow extends RowDataPacket { id: number; role: string }

/**
 * Awansuje konto KLIENTA na admina. W jednej transakcji czyści ślad aktywności klienckiej
 * (rezerwacje, uczestnictwa, wiadomości, opinie — jak przy usuwaniu konta, ale BEZ kasowania
 * konta), zmienia rolę na 'admin' i unieważnia sesje. Nie wolno: siebie, nie-klienta.
 */
export const promote_user = async (actorId: number, targetId: number): Promise<AdminActionResult> => {
  const selfErr = selfGuard(actorId, targetId);
  if (selfErr) return { error: selfErr };
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute<TargetRow[]>(
      `SELECT id, role FROM users WHERE id = :id FOR UPDATE`,
      { id: targetId },
    );
    const target = rows[0];
    if (!target) { await conn.rollback(); return { error: 'api.admin.userNotFound' }; }
    const roleErr = promoteGuard(target.role);
    if (roleErr) { await conn.rollback(); return { error: roleErr }; }

    // Rezerwacje klienta — usuń (admin nie rezerwuje).
    await conn.execute(`DELETE FROM reservations WHERE customer_id = :id`, { id: targetId });
    // Uczestnictwa „Biorę udział" — usuń.
    await conn.execute(`DELETE FROM event_attendees WHERE user_id = :id`, { id: targetId });
    // Wiadomości/rozmowy — jak w delete_account: odepnij i wyczyść (RODO + czyste konto systemowe).
    await conn.execute(
      `DELETE FROM conversations
        WHERE (customer_id = :id AND farmer_id IS NULL)
           OR (farmer_id = :id AND customer_id IS NULL)`,
      { id: targetId },
    );
    await conn.execute(`UPDATE messages SET body = '', sender_id = NULL WHERE sender_id = :id`, { id: targetId });
    await conn.execute(`UPDATE conversations SET customer_id = NULL WHERE customer_id = :id`, { id: targetId });
    await conn.execute(`UPDATE conversations SET farmer_id = NULL WHERE farmer_id = :id`, { id: targetId });
    // Opinie autorstwa klienta — anonimizuj (kciuk zostaje, liczniki rolników bez zmian).
    await conn.execute(`UPDATE reviews SET comment = NULL, author_id = NULL WHERE author_id = :id`, { id: targetId });

    // Zmiana roli + zdjęcie ewentualnej blokady + unieważnienie sesji (przeloguje się jako admin).
    // blocked_at czyścimy, bo zablokowane konto nie zaloguje się, a dla roli 'admin' UI nie
    // pokazuje już akcji odblokowania — bez tego powstałby admin trwale odcięty od logowania.
    await conn.execute(`UPDATE users SET role = 'admin', blocked_at = NULL WHERE id = :id`, { id: targetId });
    await revoke_all_user_sessions(conn, targetId);

    await conn.commit();
    return { error: null };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
