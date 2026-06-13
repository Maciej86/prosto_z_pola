import path from 'node:path';
import winston from 'winston';
import 'winston-daily-rotate-file';
import { env, isDev } from '../config/env.js';

/**
 * Logger techniczny (winston). Pliki trzymamy w `logDir`, w podfolderach:
 *   - combined/ — wszystko (poziom info i wyżej),
 *   - error/    — tylko błędy,
 *   - access/   — log dostępu HTTP (osobny logger niżej).
 * Każdy podfolder: jeden plik na dobę (datePattern), retencja 14 dni
 * (maxFiles), po czym najstarszy plik jest kasowany automatycznie.
 */
const dailyRotate = (subfolder: string, level?: string) =>
  new winston.transports.DailyRotateFile({
    dirname: path.join(env.logDir, subfolder),
    filename: `${subfolder}-%DATE%.log`,
    datePattern: 'YYYY-MM-DD',
    maxFiles: '14d',
    level,
  });

// Format do plików: JSON z czasem i pełnym stackiem błędów (łatwo parsować).
const fileFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json(),
);

export const logger = winston.createLogger({
  level: isDev ? 'debug' : 'info',
  format: fileFormat,
  transports: [dailyRotate('combined'), dailyRotate('error', 'error')],
});

// W trybie dev dorzucamy czytelną konsolę (kolorowaną).
if (isDev) {
  logger.add(
    new winston.transports.Console({
      format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
    }),
  );
}

/** Osobny logger na log dostępu HTTP (folder access/). */
export const accessLogger = winston.createLogger({
  level: 'info',
  format: fileFormat,
  transports: [dailyRotate('access')],
});

/** Osobny logger dla zadań cyklicznych (node-cron) — pliki w folderze cron/. */
export const cronLogger = winston.createLogger({
  level: 'info',
  format: fileFormat,
  transports: [dailyRotate('cron')],
});
