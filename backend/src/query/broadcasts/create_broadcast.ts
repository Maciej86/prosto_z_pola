import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, type ApiEnvelope } from '../../lib/response.js';
import { writeAudit } from '../../lib/audit.js';
import type { CreateBroadcastInput } from '../../config/schemas.js';

export interface BroadcastCtx {
  adminId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/** Predykat „user pasuje do audience" — admin wykluczony (all = tylko farmer/customer). */
const RECIPIENTS_SQL = `
  SELECT COUNT(*) AS c FROM users
   WHERE blocked_at IS NULL
     AND ( (:audience = 'all'       AND role IN ('farmer','customer'))
        OR (:audience = 'farmers'   AND role = 'farmer')
        OR (:audience = 'customers' AND role = 'customer') )`;

/**
 * Tworzy ogłoszenie systemowe (broadcast). Zwraca id + szacunek odbiorców (informacyjnie do toastu).
 * Odbiorcy NIE są zapisywani — dostarczenie liczone przy odczycie u usera.
 */
export const create_broadcast = async (
  input: CreateBroadcastInput,
  ctx: BroadcastCtx,
): Promise<ApiEnvelope<{ id: number; recipients: number }>> => {
  const [res] = await pool.execute<ResultSetHeader>(
    `INSERT INTO broadcasts (audience, subject, body, created_by)
     VALUES (:audience, :subject, :body, :adminId)`,
    { audience: input.audience, subject: input.subject.trim(), body: input.body.trim(), adminId: ctx.adminId },
  );
  const id = res.insertId;

  const [cntRows] = await pool.execute<RowDataPacket[]>(RECIPIENTS_SQL, { audience: input.audience });
  const recipients = Number((cntRows[0] as { c: number }).c);

  await writeAudit({
    userId: ctx.adminId, userEmail: ctx.userEmail, action: 'broadcast',
    entityType: 'broadcast', entityId: id,
    dataAfter: { audience: input.audience, subject: input.subject.trim() },
    ip: ctx.ip, userAgent: ctx.userAgent,
  });

  return ok('api.broadcasts.sent', { id, recipients });
};
