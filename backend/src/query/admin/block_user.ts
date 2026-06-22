import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { revoke_all_user_sessions } from '../auth/revoke_all_user_sessions.js';
import { selfGuard, blockGuard, type AdminActionResult } from './guards.js';

interface TargetRow extends RowDataPacket { id: number; role: string }

/** Blokuje konto: ustawia blocked_at i unieważnia sesje. Nie wolno: siebie, admina. */
export const block_user = async (actorId: number, targetId: number): Promise<AdminActionResult> => {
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
    const roleErr = blockGuard(target.role);
    if (roleErr) { await conn.rollback(); return { error: roleErr }; }
    await conn.execute(`UPDATE users SET blocked_at = NOW() WHERE id = :id`, { id: targetId });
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
