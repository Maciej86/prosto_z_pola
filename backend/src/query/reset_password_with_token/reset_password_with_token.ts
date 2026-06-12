import type { ApiEnvelope } from '../../lib/response.js';
import { consumeSingleUseToken } from '../../lib/single-use-token.js';
import { revoke_all_user_sessions } from '../revoke_all_user_sessions/revoke_all_user_sessions.js';

export interface ResetData {
  userId: number;
  email: string;
  /** true, jeśli konto było niezweryfikowane i reset właśnie potwierdził adres. */
  emailJustVerified: boolean;
}

/**
 * Ustawia nowe hasło na podstawie tokenu resetu (po jego hashu). Mechanika
 * jednorazowego tokenu we wspólnym `consumeSingleUseToken`; tutaj efekt uboczny:
 *  - users.password_hash = nowy hash,
 *  - email_verified_at = NOW() jeśli było NULL (klik w link z maila dowodzi kontroli
 *    nad skrzynką) — zwracamy `emailJustVerified`, by trasa dopisała audyt 'email_verified',
 *  - unieważnienie WSZYSTKICH sesji usera (race-safe — patrz revoke_all_user_sessions).
 */
export const reset_password_with_token = (
  tokenHash: string,
  newPasswordHash: string,
): Promise<ApiEnvelope<ResetData | null>> =>
  consumeSingleUseToken(
    'password_reset_tokens',
    tokenHash,
    {
      invalid: 'api.auth.resetInvalid',
      expired: 'api.auth.resetExpired',
      success: 'api.auth.resetSuccess',
    },
    async (conn, ctx) => {
      const emailJustVerified = ctx.emailVerifiedAt === null;
      await conn.execute(
        `UPDATE users
            SET password_hash = :passwordHash,
                email_verified_at = COALESCE(email_verified_at, NOW())
          WHERE id = :userId`,
        { passwordHash: newPasswordHash, userId: ctx.userId },
      );
      await revoke_all_user_sessions(conn, ctx.userId);
      return { emailJustVerified };
    },
  );
