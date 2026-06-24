import { pool } from '../../db/pool.js';
import {
  buildEventPage,
  clampLimit,
  eventCursorWhereAsc,
  eventStatusWhere,
  ATTENDEE_COUNT_SUBQUERY,
  type EventDbRow,
  type EventListItem,
  type EventStatusFilter,
} from './event_select.js';
import type { Cursor, Page } from '../../lib/cursor.js';

/**
 * Widoczne wydarzenia, w których dany user bierze udział („Biorę udział"), stronami kursorem,
 * wg daty rosnąco; opcjonalny filtr statusu (obecne/nadchodzące/zakończone) liczony w SQL.
 */
export const list_attending_events = async (
  userId: number,
  cursor: Cursor | null = null,
  limit = 15,
  status: EventStatusFilter = 'all',
): Promise<Page<EventListItem>> => {
  const lim = clampLimit(limit);
  const cur = eventCursorWhereAsc(cursor);
  const [rows] = await pool.execute<EventDbRow[]>(
    `SELECT e.id, e.title, e.description,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS eventDate,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            e.cover_url AS coverUrl,
            (e.hidden_at IS NOT NULL) AS hidden,
            (e.moderated_by IS NOT NULL) AS isModerated,
            ${ATTENDEE_COUNT_SUBQUERY}
       FROM event_attendees a
       JOIN events e ON e.id = a.event_id
       JOIN users  u ON u.id = e.organizer_id
      WHERE a.user_id = :me AND e.hidden_at IS NULL${eventStatusWhere(status)}${cur.sql}
      ORDER BY e.event_date ASC, e.id ASC
      LIMIT ${lim + 1}`,
    { me: userId, ...cur.params },
  );
  return buildEventPage(rows, lim);
};
