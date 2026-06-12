import type { Response } from 'express';
import { env } from '../config/env.js';

/** Nazwa ciasteczka z refresh tokenem. Jedno miejsce prawdy dla set/clear. */
export const REFRESH_COOKIE = 'refresh_token';

/**
 * Wspólne opcje ciasteczka refresh:
 *  - httpOnly  → JS w przeglądarce go nie odczyta (ochrona przed kradzieżą przez XSS),
 *  - sameSite 'strict' → nie leci przy żądaniach z obcych stron (ochrona CSRF),
 *  - secure    → tylko po HTTPS (prod); lokalnie false, bo dev jest po http,
 *  - path '/api/auth' → ciasteczko wraca tylko do tras auth, nie do całego API.
 */
const cookieOptions = () =>
  ({
    httpOnly: true,
    // 'strict' lokalnie (front i API same-site); na prod cross-site → 'none'
    // (konfigurowalne przez COOKIE_SAMESITE). Patrz env.ts.
    sameSite: env.auth.cookieSameSite,
    secure: env.auth.cookieSecure,
    path: '/api/auth',
  });

/** Ustawia ciasteczko refresh z TTL zgodnym z konfiguracją. */
export const setRefreshCookie = (res: Response, raw: string): void => {
  res.cookie(REFRESH_COOKIE, raw, {
    ...cookieOptions(),
    maxAge: env.auth.refreshTtlDays * 24 * 60 * 60 * 1000,
  });
};

/** Czyści ciasteczko refresh (logout / nieważna sesja). */
export const clearRefreshCookie = (res: Response): void => {
  res.clearCookie(REFRESH_COOKIE, cookieOptions());
};
