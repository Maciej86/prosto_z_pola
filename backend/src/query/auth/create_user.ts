import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { PublicUser } from '../../lib/user.js';
import { normalizeDisplayName } from '../../lib/display-name.js';

export interface CreateUserInput {
  email: string;
  passwordHash: string; // hash robi route (jak we wzorcu)
  role: 'farmer' | 'customer';
  displayName: string;
  farmName: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

interface DbError {
  code?: string;
  sqlMessage?: string;
}

const asDbError = (e: unknown): DbError | null =>
  typeof e === 'object' && e !== null ? (e as DbError) : null;

/**
 * Z błędu MySQL o duplikacie UNIQUE wyciąga, KTÓRE pole zawiniło — żeby zwrócić
 * trafny klucz i18n. `sqlMessage` zawiera nazwę naruszonego indeksu, np.
 * „…for key 'users.uq_users_display_name_normalized'". Nie ER_DUP_ENTRY → null.
 */
const duplicateField = (e: unknown): 'email' | 'displayName' | null => {
  const err = asDbError(e);
  if (err?.code !== 'ER_DUP_ENTRY') return null;
  return err.sqlMessage?.includes('uq_users_display_name_normalized') ? 'displayName' : 'email';
};

/**
 * Zakłada konto: INSERT do `users` → wpis do `audit_log` → koperta { error, message, data }.
 * - duplikat e‑maila (UNIQUE) → koperta błędu `api.auth.emailTaken`,
 * - zajęta nazwa wyświetlana (po normalizacji, UNIQUE) → `api.auth.displayNameTaken`,
 * - błąd audytu NIE przerywa rejestracji (tylko log),
 * - nieoczekiwany błąd → `api.server.error`.
 */
export const create_user = async (
  input: CreateUserInput,
): Promise<ApiEnvelope<{ user: PublicUser } | null>> => {
  try {
    const displayNameNormalized = normalizeDisplayName(input.displayName);

    // Sprawdzenie „uprzejme": zwraca czytelny błąd ZANIM baza rzuci ER_DUP_ENTRY.
    // Ostatecznym strażnikiem i tak jest UNIQUE w bazie (catch niżej) — to chroni
    // przed wyścigiem dwóch równoczesnych rejestracji tej samej nazwy.
    const [taken] = await pool.execute<RowDataPacket[]>(
      `SELECT 1 FROM users WHERE display_name_normalized = :displayNameNormalized LIMIT 1`,
      { displayNameNormalized },
    );
    if (taken.length > 0) return fail('api.auth.displayNameTaken');

    let userId: number;
    try {
      const [result] = await pool.execute<ResultSetHeader>(
        `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, farm_name)
         VALUES (:email, :passwordHash, :role, :displayName, :displayNameNormalized, :farmName)`,
        {
          email: input.email,
          passwordHash: input.passwordHash,
          role: input.role,
          displayName: input.displayName,
          displayNameNormalized,
          farmName: input.farmName,
        },
      );
      userId = result.insertId;
    } catch (e) {
      const dup = duplicateField(e);
      if (dup === 'displayName') return fail('api.auth.displayNameTaken');
      if (dup === 'email') return fail('api.auth.emailTaken');
      throw e;
    }

    const user: PublicUser = {
      id: userId,
      email: input.email,
      role: input.role,
      displayName: input.displayName,
      farmName: input.farmName ?? null,
      avatarUrl: null,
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
