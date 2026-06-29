import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { writeAudit } from '../../lib/audit.js';
import type { BroadcastCtx } from './create_broadcast.js';

/** Twarde usunięcie ogłoszenia. Audyt 'hard_delete'. */
export const delete_broadcast = async (
  id: number,
  ctx: BroadcastCtx,
): Promise<ApiEnvelope<null>> => {
  const [res] = await pool.execute<ResultSetHeader>(`DELETE FROM broadcasts WHERE id = :id`, { id });
  if (res.affectedRows === 0) return fail('api.broadcasts.notFound');
  await writeAudit({
    userId: ctx.adminId, userEmail: ctx.userEmail, action: 'hard_delete',
    entityType: 'broadcast', entityId: id, dataBefore: { id },
    ip: ctx.ip, userAgent: ctx.userAgent,
  });
  return ok('api.broadcasts.deleted');
};
