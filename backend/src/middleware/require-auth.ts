import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../lib/jwt.js';
import { fail } from '../lib/response.js';

/**
 * Strażnik tras „za logowaniem". Czyta `Authorization: Bearer <access>`,
 * weryfikuje token i ustawia `req.user`. Brak/niepoprawny/wygasły → 401.
 */
export const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = token ? verifyAccessToken(token) : null;
  if (!payload) {
    res.status(401).json(fail('api.auth.unauthorized'));
    return;
  }
  req.user = { id: payload.sub, role: payload.role };
  next();
};

/** Po requireAuth: wpuszcza tylko rolnika. Inne role → 403. */
export const requireFarmer = (req: Request, res: Response, next: NextFunction): void => {
  if (req.user?.role !== 'farmer') {
    res.status(403).json(fail('api.auth.forbidden'));
    return;
  }
  next();
};
