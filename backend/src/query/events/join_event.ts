// backend/src/query/events/join_event.ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { get_attendance_summary, type AttendanceSummary } from './event_attendance.js';

interface ExistsRow extends RowDataPacket { id: number }

/**
 * Dołącza do widocznego wydarzenia. Zalogowany → po user_id; anonim → po token.
 * Idempotentne (INSERT IGNORE — ponowne dołączenie nic nie dubluje). Zwraca świeże
 * podsumowanie albo null, gdy wydarzenie nie istnieje lub jest ukryte.
 */
export const join_event = async (
  eventId: number,
  userId: number | null,
  token: string | null,
): Promise<AttendanceSummary | null> => {
  const [ev] = await pool.execute<ExistsRow[]>(
    `SELECT id FROM events WHERE id = :eventId AND hidden_at IS NULL LIMIT 1`,
    { eventId },
  );
  if (!ev[0]) return null;

  if (userId != null && userId > 0) {
    await pool.execute(
      `INSERT IGNORE INTO event_attendees (event_id, user_id) VALUES (:eventId, :userId)`,
      { eventId, userId },
    );
  } else if (token) {
    await pool.execute(
      `INSERT IGNORE INTO event_attendees (event_id, anon_token) VALUES (:eventId, :token)`,
      { eventId, token },
    );
  }
  return get_attendance_summary(eventId, userId, token);
};
