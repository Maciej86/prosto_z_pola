import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';

/** Bezpieczne dane użytkownika zwracane na zewnątrz (bez hasła). */
export interface PublicUser {
  id: number;
  email: string;
  role: 'farmer' | 'customer';
  displayName: string;
  farmName: string | null;
}

export interface CreateUserInput {
  email: string;
  passwordHash: string; // hash robi route (jak we wzorcu)
  role: 'farmer' | 'customer';
  displayName: string;
  farmName: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

const isDuplicateEmail = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && (e as { code?: string }).code === 'ER_DUP_ENTRY';

/**
 * Zakłada konto: INSERT do `users` → wpis do `audit_log` → koperta { error, message, data }.
 * - duplikat e‑maila (UNIQUE) → koperta błędu `api.auth.emailTaken`,
 * - błąd audytu NIE przerywa rejestracji (tylko log),
 * - nieoczekiwany błąd → `api.server.error`.
 */
export const create_user = async (
  input: CreateUserInput,
): Promise<ApiEnvelope<{ user: PublicUser } | null>> => {
  try {
    let userId: number;
    try {
      const [result] = await pool.execute<ResultSetHeader>(
        `INSERT INTO users (email, password_hash, role, display_name, farm_name)
         VALUES (:email, :passwordHash, :role, :displayName, :farmName)`,
        {
          email: input.email,
          passwordHash: input.passwordHash,
          role: input.role,
          displayName: input.displayName,
          farmName: input.farmName,
        },
      );
      userId = result.insertId;
    } catch (e) {
      if (isDuplicateEmail(e)) return fail('api.auth.emailTaken');
      throw e;
    }

    const user: PublicUser = {
      id: userId,
      email: input.email,
      role: input.role,
      displayName: input.displayName,
      farmName: input.farmName,
    };

    try {
      await writeAudit({
        userId,
        userEmail: user.email,
        action: 'register',
        entityType: 'user',
        entityId: userId,
        dataAfter: user,
        ip: input.ip,
        userAgent: input.userAgent,
      });
    } catch (e) {
      logger.error('Nie udało się zapisać audytu rejestracji', { err: e, userId });
    }

    logger.info('Zarejestrowano użytkownika', { userId, role: user.role });
    return ok('api.auth.registerSuccess', { user });
  } catch (error) {
    logger.error('Błąd zapytania create_user', { error });
    return fail('api.server.error');
  }
};
