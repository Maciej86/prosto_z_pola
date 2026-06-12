import { randomBytes, createHash } from 'node:crypto';

/** SHA-256 (hex) z surowego tokenu. W bazie trzymamy wyłącznie hash. */
export const hashToken = (raw: string): string =>
  createHash('sha256').update(raw).digest('hex');

/**
 * Generuje losowy token weryfikacyjny.
 * - `raw` (64 znaki hex) trafia TYLKO do linku w mailu,
 * - `hash` (SHA-256) zapisujemy w bazie.
 */
export const createVerificationToken = (): { raw: string; hash: string } => {
  const raw = randomBytes(32).toString('hex');
  return { raw, hash: hashToken(raw) };
};

/**
 * Generuje losowy refresh token (ten sam wzorzec co token weryfikacyjny).
 * - `raw` (64 znaki hex) trafia TYLKO do ciasteczka httpOnly w przeglądarce,
 * - `hash` (SHA-256) zapisujemy w `refresh_tokens`. Wyciek bazy nie daje
 *   działających sesji — porównujemy hash, nie surowy token.
 */
export const createRefreshToken = (): { raw: string; hash: string } => {
  const raw = randomBytes(32).toString('hex');
  return { raw, hash: hashToken(raw) };
};
