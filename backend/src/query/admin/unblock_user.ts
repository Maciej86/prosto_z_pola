import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { type AdminActionResult } from './guards.js';

interface TargetRow extends RowDataPacket { id: number }

/** Odblokowuje konto: czyści blocked_at. (Sesji nie przywracamy — użytkownik loguje się na nowo.) */
export const unblock_user = async (_actorId: number, targetId: number): Promise<AdminActionResult> => {
  const [rows] = await pool.execute<TargetRow[]>(`SELECT id FROM users WHERE id = :id`, { id: targetId });
  if (!rows[0]) return { error: 'api.admin.userNotFound' };
  await pool.execute(`UPDATE users SET blocked_at = NULL WHERE id = :id`, { id: targetId });
  return { error: null };
};
