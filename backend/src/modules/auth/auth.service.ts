import bcrypt from 'bcrypt';
import { env } from '../../config/env.js';
import { ConflictError } from '../../lib/errors.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { insertUser } from './auth.repository.js';
import type { RegisterInput } from './auth.schema.js';

/** Bezpieczna reprezentacja użytkownika zwracana na zewnątrz (bez hasła). */
export interface PublicUser {
  id: number;
  email: string;
  role: 'farmer' | 'customer';
  displayName: string;
  farmName: string | null;
}

/** Kontekst żądania na potrzeby audytu (skąd przyszło). */
export interface RequestContext {
  ip?: string | null;
  userAgent?: string | null;
}

const isDuplicateEmail = (e: unknown): boolean =>
  typeof e === 'object' && e !== null && (e as { code?: string }).code === 'ER_DUP_ENTRY';

/**
 * Rejestracja: hash hasła → zapis do bazy → wpis do audit_log → zwrot usera.
 * - duplikat e‑maila → ConflictError (409),
 * - błąd audytu NIE przerywa rejestracji (tylko log do winstona).
 */
export const registerUser = async (
  input: RegisterInput,
  ctx: RequestContext,
): Promise<PublicUser> => {
  const passwordHash = await bcrypt.hash(input.password, env.bcryptRounds);
  const farmName = input.role === 'farmer' ? (input.farmName ?? null) : null;

  let userId: number;
  try {
    userId = await insertUser({
      email: input.email,
      passwordHash,
      role: input.role,
      displayName: input.displayName,
      farmName,
    });
  } catch (e) {
    if (isDuplicateEmail(e)) {
      throw new ConflictError('Ten adres e‑mail jest już zajęty');
    }
    throw e;
  }

  const user: PublicUser = {
    id: userId,
    email: input.email,
    role: input.role,
    displayName: input.displayName,
    farmName,
  };

  try {
    await writeAudit({
      userId,
      userEmail: user.email,
      action: 'register',
      entityType: 'user',
      entityId: userId,
      dataAfter: user,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });
  } catch (e) {
    logger.error('Nie udało się zapisać audytu rejestracji', { err: e, userId });
  }

  logger.info('Zarejestrowano użytkownika', { userId, role: user.role });
  return user;
};
