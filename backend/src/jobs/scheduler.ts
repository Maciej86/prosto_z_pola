import cron from 'node-cron';
import { cronLogger } from '../lib/logger.js';
import { close_expired_offers } from './close_expired_offers.js';
import { cleanup_orphan_photos } from './cleanup_orphan_photos.js';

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
  cronLogger.info('scheduler wystartował', {
    jobs: ['close_expired_offers: */15 * * * *', 'cleanup_orphan_photos: 0 3 * * *'],
  });
};
