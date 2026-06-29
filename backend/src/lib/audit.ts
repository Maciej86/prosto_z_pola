import type { ResultSetHeader, RowDataPacket } from 'mysql2';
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
  | 'account_delete'
  | 'block_user'
  | 'unblock_user'
  | 'promote_to_admin'
  | 'demote_from_admin'
  | 'admin_message'
  | 'moderate_hide'
  | 'moderate_restore'
  | 'admin_edit'
  | 'broadcast';

export interface AuditEntry {
  userId: number | null;
  // E-mail aktora — ZOSTAJE po usunięciu konta (RODO: ślad zdarzeń). Gdy wołający go nie
  // poda (null), a znamy `userId`, `writeAudit` sam dociągnie aktualny e-mail z `users`.
  // Trzymamy e-mail poza tokenem JWT (minimalizacja danych); podaj go jawnie tylko, gdy
  // znasz go z innego źródła niż userId (np. przy usuwaniu konta — przed anonimizacją).
  userEmail: string | null;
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
 *
 * Gdy `userEmail` nie podano (null), a mamy `userId`, dociągamy e-mail aktora z `users` —
 * dzięki temu zdarzenia mutujące (oferty, rezerwacje, opinie, lokalizacja), których token
 * JWT nie niesie e-maila, mają atrybucję, która przeżyje `ON DELETE SET NULL` na `user_id`.
 * Akcje systemowe (cron) mają `userId: null` → fetch się nie odpala, e-mail zostaje null.
 */
export const writeAudit = async (entry: AuditEntry): Promise<void> => {
  let userEmail = entry.userEmail;
  if (userEmail == null && entry.userId != null) {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT email FROM users WHERE id = :userId LIMIT 1`,
      { userId: entry.userId },
    );
    userEmail = (rows[0]?.email as string | undefined) ?? null;
  }
  await pool.execute<ResultSetHeader>(
    `INSERT INTO audit_log
       (user_id, user_email, action, entity_type, entity_id, data_before, data_after, ip, user_agent)
     VALUES
       (:userId, :userEmail, :action, :entityType, :entityId, :dataBefore, :dataAfter, :ip, :userAgent)`,
    {
      userId: entry.userId,
      userEmail,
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
