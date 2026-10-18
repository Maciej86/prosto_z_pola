import cron from 'node-cron';
import { cronLogger } from '../lib/logger.js';
import { close_expired_offers } from './close_expired_offers.js';
import { cleanup_orphan_photos } from './cleanup_orphan_photos.js';
import { purge_analytics } from './purge_analytics.js';
import { runRadar } from '../lib/radar/run.js';

/**
 * Uruchamia zadania cykliczne (node-cron). Wołane raz przy starcie serwera.
 * Na razie jedno zadanie: domykanie przeterminowanych/wyprzedanych ofert co 15 min.
 * Ten sam scheduler obsłuży w przyszłości auto-publikację ofert zaplanowanych.
 */
export const startScheduler = (): void => {
  cron.schedule('*/15 * * * *', () => {
    void close_expired_offers();
  });
  // Codziennie o 3:00 w nocy — sprzątanie plików zdjęć bez rekordu w photos.
  cron.schedule('0 3 * * *', () => {
    void cleanup_orphan_photos();
  });
  // Codziennie 0:05 — kasowanie wczorajszej soli analityki i zdarzeń starszych niż retencja.
  cron.schedule('5 0 * * *', () => {
    void purge_analytics();
  });
  // Codziennie 6:30 — Radar wydarzeń: pobranie włączonych źródeł (raz dziennie, z szacunkiem dla robots.txt).
  cron.schedule('30 6 * * *', () => {
    void runRadar().catch((error) => cronLogger.error('radar: błąd przebiegu', { error }));
  });
  cronLogger.info('scheduler wystartował', {
    jobs: ['close_expired_offers: */15 * * * *', 'cleanup_orphan_photos: 0 3 * * *', 'purge_analytics: 5 0 * * *', 'radar: 30 6 * * *'],
  });
};
