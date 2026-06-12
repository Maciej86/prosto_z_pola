import type { ErrorRequestHandler } from 'express';
import { HttpError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

/**
 * Centralny handler błędów — montowany jako OSTATNI middleware. Zamienia każdy
 * błąd na spójny JSON. Błędy znane (HttpError) → ich status; reszta → 500
 * i nie wyciekamy szczegółów na zewnątrz.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    // 4xx to zwykle wina klienta → warn; 5xx → error.
    const level = err.status >= 500 ? 'error' : 'warn';
    logger.log(level, `${err.name}: ${err.message}`, {
      status: err.status,
      path: req.originalUrl,
    });
    return res.status(err.status).json({ error: err.message, details: err.details });
  }

  logger.error('Nieobsłużony błąd', { err, path: req.originalUrl });
  res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
};
