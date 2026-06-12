import { randomBytes, createHash } from 'node:crypto';

/** SHA-256 (hex) z surowego tokenu. W bazie trzymamy wyłącznie hash. */
export const hashToken = (raw: string): string =>
  createHash('sha256').update(raw).digest('hex');

/**
 * Generuje losowy, jednorazowy token (32 bajty → 64 znaki hex) wraz z hashem.
 * Używany dla tokenów weryfikacji e‑maila ORAZ refresh tokenów — w obu
 * przypadkach surowy `raw` trafia tylko do klienta (link w mailu / ciasteczko),
 * a w bazie trzymamy wyłącznie `hash`. Wyciek bazy nie daje działających tokenów.
 */
export const createToken = (): { raw: string; hash: string } => {
  const raw = randomBytes(32).toString('hex');
  return { raw, hash: hashToken(raw) };
};
