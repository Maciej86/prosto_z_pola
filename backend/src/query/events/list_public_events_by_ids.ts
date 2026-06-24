import { pool } from '../../db/pool.js';
import { mapEventRow, type EventDbRow, type EventListItem } from './event_select.js';

/**
 * Wydarzenia po liście ID — do strony „Ulubione". Zwraca też UKRYTE (bez warunku hidden_at),
 * żeby front mógł pokazać kartę z nakładką. `hidden` niesie stan ukrycia; „zakończone"
 * front liczy z `startsAt/endsAt`. Twardo usunięte = brak wiersza → różnica ID na froncie.
 */
export const list_public_events_by_ids = async (ids: number[]): Promise<EventListItem[]> => {
  if (ids.length === 0) return [];

  const [rows] = await pool.query<EventDbRow[]>(
    `SELECT e.id, e.title, e.description,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS eventDate,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            e.cover_url AS coverUrl,
            (e.hidden_at IS NOT NULL) AS hidden,
            (e.moderated_by IS NOT NULL) AS isModerated,
            (SELECT COUNT(*) FROM event_attendees ea WHERE ea.event_id = e.id) AS attendeeCount
       FROM events e
       JOIN users u ON u.id = e.organizer_id
      WHERE e.id IN (?) AND u.blocked_at IS NULL`,
    [ids],
  );

  return rows.map(mapEventRow);
};
