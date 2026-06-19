// backend/src/query/events/leave_event.ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { get_attendance_summary, type AttendanceSummary } from './event_attendance.js';

interface ExistsRow extends RowDataPacket { id: number }

/** Rezygnacja z udziału. Zalogowany → po user_id; anonim → po token. Zwraca świeże podsumowanie. */
export const leave_event = async (
  eventId: number,
  userId: number | null,
  token: string | null,
): Promise<AttendanceSummary | null> => {
  // Rezygnacja możliwa niezależnie od widoczności wydarzenia — uczestnik musi móc usunąć swój
  // wpis także po tym, jak organizator ukryje wydarzenie (inaczej zostałby „uwięziony").
  const [ev] = await pool.execute<ExistsRow[]>(`SELECT id FROM events WHERE id = :eventId LIMIT 1`, {
    eventId,
  });
  if (!ev[0]) return null;

  if (userId != null && userId > 0) {
    await pool.execute(
      `DELETE FROM event_attendees WHERE event_id = :eventId AND user_id = :userId`,
      { eventId, userId },
    );
  } else if (token) {
    await pool.execute(
      `DELETE FROM event_attendees WHERE event_id = :eventId AND anon_token = :token`,
      { eventId, token },
    );
  }
  return get_attendance_summary(eventId, userId, token);
};
