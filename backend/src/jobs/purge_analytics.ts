import type { ResultSetHeader } from 'mysql2';
import { pool } from '../db/pool.js';
import { env } from '../config/env.js';
import { cronLogger } from '../lib/logger.js';

/**
 * Nocne sprzątanie analityki: kasuje surowe zdarzenia starsze niż ANALYTICS_RETENTION_DAYS.
 * (Sól skrótu odwiedzającego żyje tylko w pamięci procesu — patrz record_event.ts — więc
 * nie ma czego kasować w bazie.)
 */
export const purge_analytics = async (): Promise<{ events: number }> => {
  try {
    const days = env.analytics.retentionDays;
    const [events] = await pool.execute<ResultSetHeader>(
      `DELETE FROM analytics_events WHERE created_at < (CURDATE() - INTERVAL ${days} DAY)`,
    );
    const result = { events: events.affectedRows };
    cronLogger.info('purge_analytics: OK', result);
    return result;
  } catch (error) {
    cronLogger.error('purge_analytics: błąd', { error });
    return { events: 0 };
  }
};
