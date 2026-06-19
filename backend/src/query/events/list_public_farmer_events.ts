import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import {
  mapEventRow,
  clampLimit,
  ATTENDEE_COUNT_SUBQUERY,
  type EventDbRow,
  type EventListItem,
} from './event_select.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

interface FarmerEventRow extends EventDbRow {
  sortKey: string; // '9999-12-31' dla zakończonych (lądują na dole), inaczej data zdarzenia
}

// Klucz sortujący: aktualne (trwające/nadchodzące) rosnąco po dacie, zakończone zepchnięte na
// koniec (sztuczna data '9999-12-31'). Granica końca jak w eventStatusWhere: dzień + time_to
// (lub koniec dnia). Wstrzykiwane wartości to literały SQL, nie dane użytkownika.
const SORT_KEY = `CASE
    WHEN NOW() > TIMESTAMP(e.event_date, COALESCE(e.time_to, '23:59:59')) THEN '9999-12-31'
    ELSE DATE_FORMAT(e.event_date, '%Y-%m-%d')
  END`;

/**
 * Publiczne, widoczne wydarzenia danego rolnika (strona /gospodarstwo). Aktualne najpierw
 * (rosnąco po dacie), zakończone na dole. Paginacja kursorowa po (sortKey, id).
 */
export const list_public_farmer_events = async (
  organizerId: number,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<EventListItem>> => {
  const lim = clampLimit(limit);
  const cur: { sql: string; params: Record<string, unknown> } = cursor
    ? {
        sql: ` AND (${SORT_KEY} > :cv OR (${SORT_KEY} = :cv AND e.id > :cid))`,
        params: { cv: cursor.value, cid: cursor.id },
      }
    : { sql: '', params: {} };

  const [rows] = await pool.execute<FarmerEventRow[]>(
    `SELECT e.id, e.title, e.description,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS eventDate,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            e.cover_url AS coverUrl,
            (e.hidden_at IS NOT NULL) AS hidden,
            ${ATTENDEE_COUNT_SUBQUERY},
            ${SORT_KEY} AS sortKey
       FROM events e
       JOIN users u ON u.id = e.organizer_id
      WHERE e.organizer_id = :id AND e.hidden_at IS NULL${cur.sql}
      ORDER BY ${SORT_KEY} ASC, e.id ASC
      LIMIT ${lim + 1}`,
    { id: organizerId, ...cur.params },
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(last.sortKey, last.id) : null;
  return { items: kept.map(mapEventRow), nextCursor };
};
