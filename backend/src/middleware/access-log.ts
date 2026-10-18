import type { RequestHandler } from 'express';
import { accessLogger } from '../lib/logger.js';

/**
 * Ścieżki, dla których log dostępu NIE zapisuje IP ani user-agenta. Analityka obiecuje
 * „bez IP” — gdyby log trzymał IP przy każdym zdarzeniu, dałoby się je powiązać z odwiedzinami
 * (po czasie albo przez przeliczenie skrótu). Zostają metoda, ścieżka, status i czas.
 */
const PRIVATE_PATHS = ['/api/analytics'];
export const isPrivateLogPath = (url: string): boolean => PRIVATE_PATHS.some((p) => url === p || url.startsWith(`${p}/`));

/**
 * Log dostępu HTTP — po zakończeniu odpowiedzi zapisuje jedną linię do
 * folderu access/: metoda, ścieżka, status, czas obsługi, IP, user-agent
 * (IP i user-agent — poza ścieżkami z PRIVATE_PATHS).
 */
export const accessLog: RequestHandler = (req, res, next) => {
  const startedAt = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const anonymous = isPrivateLogPath(req.originalUrl.split('?')[0]);
    accessLogger.info('request', {
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(durationMs),
      ip: anonymous ? null : req.ip,
      userAgent: anonymous ? null : (req.get('user-agent') ?? null),
    });
  });

  next();
};
