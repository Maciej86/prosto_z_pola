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

/**
 * Miękki strażnik: jeśli jest poprawny Bearer — ustawia req.user; jeśli nie ma/niepoprawny —
 * przepuszcza dalej BEZ req.user (nie zwraca 401). Dla tras dostępnych i dla anonima (np. dołączanie
 * do wydarzenia), gdzie tożsamość zmienia zachowanie, ale nie jest wymagana.
 */
export const optionalAuth = (req: Request, _res: Response, next: NextFunction): void => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = token ? verifyAccessToken(token) : null;
  if (payload) req.user = { id: payload.sub, role: payload.role };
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

/**
 * Po requireAuth: wpuszcza rolnika LUB admina. Dla tras ze słownikami referencyjnymi
 * (kategorie, jednostki), których oba panele używają w tym samym formularzu oferty —
 * admin moderuje cudze oferty i potrzebuje tych samych selectów co rolnik. Klient → 403.
 */
export const requireFarmerOrAdmin = (req: Request, res: Response, next: NextFunction): void => {
  if (req.user?.role !== 'farmer' && req.user?.role !== 'admin') {
    res.status(403).json(fail('api.auth.forbidden'));
    return;
  }
  next();
};

/** Po requireAuth: wpuszcza tylko admina. Inne role → 403. */
export const requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
  if (req.user?.role !== 'admin') {
    res.status(403).json(fail('api.auth.forbidden'));
    return;
  }
  next();
};

/**
 * Po requireAuth/optionalAuth: BLOKUJE admina (konto systemowe nie wykonuje akcji
 * „klienckich": rezerwacje, opinie, wiadomości, „Biorę udział"). Inne role oraz
 * anonim (brak req.user) → przepuszcza.
 */
export const forbidAdmin = (req: Request, res: Response, next: NextFunction): void => {
  if (req.user?.role === 'admin') {
    res.status(403).json(fail('api.auth.forbidden'));
    return;
  }
  next();
};
