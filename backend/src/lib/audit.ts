import type { ResultSetHeader } from 'mysql2';
import { pool } from '../db/pool.js';

/** Akcje zgodne z ENUM w tabeli audit_log. */
export type AuditAction =
  | 'create'
  | 'update'
  | 'archive'
  | 'restore'
  | 'publish'
  | 'hard_delete'
  | 'login'
  | 'logout'
  | 'register'
  | 'email_verify_sent'
  | 'email_verified'
  | 'email_verify_resent'
  | 'password_reset_requested'
  | 'password_reset'
  | 'password_change'
  | 'account_delete';

export interface AuditEntry {
  userId: number | null;
  userEmail: string | null; // zostaje po usunięciu konta (RODO: ślad zdarzeń)
  action: AuditAction;
  entityType: string; // 'user', 'offer'...
  entityId: number | null;
  dataBefore?: unknown;
  dataAfter?: unknown;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Zapisuje wpis do audit_log. Kolumny JSON dostają zserializowany obiekt
 * (mysql2 nie robi tego automatycznie dla execute()).
 */
export const writeAudit = async (entry: AuditEntry): Promise<void> => {
  await pool.execute<ResultSetHeader>(
    `INSERT INTO audit_log
       (user_id, user_email, action, entity_type, entity_id, data_before, data_after, ip, user_agent)
     VALUES
       (:userId, :userEmail, :action, :entityType, :entityId, :dataBefore, :dataAfter, :ip, :userAgent)`,
    {
      userId: entry.userId,
      userEmail: entry.userEmail,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      dataBefore: entry.dataBefore === undefined ? null : JSON.stringify(entry.dataBefore),
      dataAfter: entry.dataAfter === undefined ? null : JSON.stringify(entry.dataAfter),
      ip: entry.ip ?? null,
      userAgent: entry.userAgent ?? null,
    },
  );
};
