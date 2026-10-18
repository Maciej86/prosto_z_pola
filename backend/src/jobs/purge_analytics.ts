import type { ResultSetHeader } from 'mysql2';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import { cronLogger } from '../lib/logger.js';

/**
 * Nocne sprzątanie analityki:
 *  1) kasuje sole z poprzednich dni — bez nich wczorajszych skrótów odwiedzających nie da się
 *     już z niczym powiązać (to jest właśnie gwarancja „tylko w obrębie dnia”),
 *  2) kasuje surowe zdarzenia starsze niż ANALYTICS_RETENTION_DAYS.
 */
export const purge_analytics = async (): Promise<{ salts: number; events: number }> => {
  try {
    const [salts] = await pool.execute<ResultSetHeader>('DELETE FROM analytics_salts WHERE day < CURDATE()');
    const days = Math.max(1, Math.floor(env.analytics.retentionDays));
    const [events] = await pool.execute<ResultSetHeader>(
      `DELETE FROM analytics_events WHERE created_at < (CURDATE() - INTERVAL ${days} DAY)`,
    );
    const result = { salts: salts.affectedRows, events: events.affectedRows };
    cronLogger.info('purge_analytics: OK', result);
    return result;
  } catch (error) {
    cronLogger.error('purge_analytics: błąd', { error });
    return { salts: 0, events: 0 };
  }
};
