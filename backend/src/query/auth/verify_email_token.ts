import type { ApiEnvelope } from '../../lib/response.js';
import { consumeSingleUseToken } from '../../lib/single-use-token.js';

export interface VerifiedData {
  userId: number;
  email: string;
}

/**
 * Potwierdza adres e-mail na podstawie tokenu (po jego hashu). Cała mechanika
 * jednorazowego tokenu (transakcja, FOR UPDATE, usunięcie wiersza, koperty) jest
 * we wspólnym `consumeSingleUseToken`; tutaj tylko efekt uboczny: ustaw
 * users.email_verified_at = NOW().
 */
export const verify_email_token = (tokenHash: string): Promise<ApiEnvelope<VerifiedData | null>> =>
  consumeSingleUseToken(
    'email_verification_tokens',
    tokenHash,
    {
      invalid: 'api.auth.verifyInvalid',
      expired: 'api.auth.verifyExpired',
      success: 'api.auth.verifySuccess',
    },
    async (conn, ctx) => {
      await conn.execute(`UPDATE users SET email_verified_at = NOW() WHERE id = :userId`, {
        userId: ctx.userId,
      });
      return {};
    },
  );
