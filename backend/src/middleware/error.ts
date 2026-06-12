import type { ErrorRequestHandler } from 'express';
import { HttpError } from '../lib/errors.js';
import { fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';

/**
 * Centralny handler błędów — montowany jako OSTATNI middleware. Zamienia każdy
 * błąd na kopertę { error, message, data }, gdzie `message` to klucz tłumaczenia.
 * Błędy znane (HttpError) → ich status; reszta → 500 (bez wycieku szczegółów).
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    // 4xx to zwykle wina klienta → warn; 5xx → error.
    const level = err.status >= 500 ? 'error' : 'warn';
    logger.log(level, `${err.name}: ${err.message}`, {
      status: err.status,
      path: req.originalUrl,
    });
    return res.status(err.status).json(fail(err.message, err.data));
  }

  logger.error('Nieobsłużony błąd', { err, path: req.originalUrl });
  res.status(500).json(fail('api.server.error'));
};
