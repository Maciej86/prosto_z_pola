import { pool } from '../../db/pool.js';
import {
  mapEventRow,
  ATTENDEE_COUNT_SUBQUERY,
  type EventDbRow,
  type EventListItem,
} from './event_select.js';

/** Wydarzenia organizowane przez danego rolnika („Organizuję"), wg daty rosnąco. */
export const list_my_events = async (organizerId: number): Promise<EventListItem[]> => {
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
       FROM events e
       JOIN users u ON u.id = e.organizer_id
      WHERE e.organizer_id = :me
      ORDER BY e.event_date ASC, e.id ASC`,
    { me: organizerId },
  );
  return rows.map(mapEventRow);
};
