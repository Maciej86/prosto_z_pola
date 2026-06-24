import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import {
  mapEventRow,
  clampLimit,
  ATTENDEE_COUNT_SUBQUERY,
  SORT_KEY,
  eventSortKeyCursorWhere,
  type EventDbRow,
  type EventListItem,
} from './event_select.js';
import { buildEventCatalogWhere, type EventCatalogFilters } from './event_catalog_select.js';

interface CatalogEventRow extends EventDbRow {
  sortKey: string;
}

/**
 * Publiczny katalog wydarzeń (strona /wydarzenia) — widoczne wydarzenia WSZYSTKICH rolników,
 * filtrowane (fraza/status/data/odległość) i paginowane kursorem po SORT_KEY. Aktualne
 * najpierw (rosnąco po dacie), zakończone na dole. `filters` z `parseEventCatalogQuery`.
 */
export const list_public_events = async (
  filters: EventCatalogFilters,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<EventListItem>> => {
  const lim = clampLimit(limit);
  const where = buildEventCatalogWhere(filters);
  const cur = eventSortKeyCursorWhere(cursor);

  const params: Record<string, unknown> = { ...where.params, ...cur.params };

  const [rows] = await pool.execute<CatalogEventRow[]>(
    `SELECT e.id, e.title, e.description,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS eventDate,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            e.cover_url AS coverUrl,
            (e.hidden_at IS NOT NULL) AS hidden,
            (e.moderated_by IS NOT NULL) AS isModerated,
            ${ATTENDEE_COUNT_SUBQUERY},
            ${SORT_KEY} AS sortKey
       FROM events e
       JOIN users u ON u.id = e.organizer_id
      WHERE e.hidden_at IS NULL AND u.blocked_at IS NULL${where.sql}${cur.sql}
      ORDER BY ${SORT_KEY} ASC, e.id ASC
      LIMIT ${lim + 1}`,
    // mysql2 named-placeholders: cast wymagany (namedPlaceholders:true w pool.ts).
    params as Record<string, string | number | boolean | Date | null>,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(last.sortKey, last.id) : null;
  return { items: kept.map(mapEventRow), nextCursor };
};
