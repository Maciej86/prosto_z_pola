import type { RequestHandler } from 'express';
import { accessLogger } from '../lib/logger.js';

/**
 * Log dostępu HTTP — po zakończeniu odpowiedzi zapisuje jedną linię do
 * folderu access/: metoda, ścieżka, status, czas obsługi, IP, user-agent.
 */
export const accessLog: RequestHandler = (req, res, next) => {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    accessLogger.info('request', {
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(durationMs),
      ip: req.ip,
      userAgent: req.get('user-agent') ?? null,
    });
  });

  next();
};
