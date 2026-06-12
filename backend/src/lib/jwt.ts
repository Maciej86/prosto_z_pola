import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

/** Ładunek access tokenu — tożsamość zalogowanego użytkownika. */
export interface AccessTokenPayload {
  sub: number; // id użytkownika
  role: 'farmer' | 'customer' | 'admin';
}

/**
 * Podpisuje access token (JWT) sekretem z env. Krótki TTL (np. 15 min) — po
 * wygaśnięciu front prosi o nowy przez /refresh. Token trafia do pamięci frontu,
 * NIE do ciasteczka (ochrona: nie wraca automatycznie przy każdym żądaniu).
 */
export const signAccessToken = (payload: AccessTokenPayload): string =>
  jwt.sign(payload, env.auth.accessSecret, {
    algorithm: 'HS256', // jawnie przypięty algorytm (spójny z weryfikacją)
    expiresIn: env.auth.accessTtl as jwt.SignOptions['expiresIn'],
  });

/**
 * Weryfikuje podpis i ważność access tokenu. Zwraca payload albo `null`
 * (token błędny, zmanipulowany lub wygasły) — celowo nie rzucamy, żeby
 * obsługa w middleware/trasie była prostym `if (!payload)`.
 */
export const verifyAccessToken = (token: string): AccessTokenPayload | null => {
  try {
    // Przypinamy listę algorytmów — bez tego biblioteka akceptuje też inne
    // warianty HMAC; jawne ['HS256'] to standardowe utwardzenie JWT (ochrona
    // przed atakami typu algorithm-confusion).
    const decoded = jwt.verify(token, env.auth.accessSecret, { algorithms: ['HS256'] });
    if (typeof decoded === 'string') return null;
    return { sub: Number(decoded.sub), role: decoded.role };
  } catch {
    return null;
  }
};
