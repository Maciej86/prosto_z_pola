import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export type EventVisibilityFilter = 'all' | 'visible' | 'hidden' | 'moderated';

export interface ModerationEventRow {
  id: number;
  title: string;
  organizerId: number;
  organizerName: string | null;
  eventDate: string;
  hidden: boolean;
  isModerated: boolean;
  createdAt: string;
}

interface Row extends RowDataPacket {
  id: number;
  title: string;
  organizerId: number;
  organizerName: string | null;
  eventDate: string;
  hiddenAt: string | Date | null;
  moderatedBy: number | null;
  createdAt: string | Date;
}

const visibilityWhere = (v: EventVisibilityFilter): string => {
  switch (v) {
    case 'visible':
      return 'e.hidden_at IS NULL';
    case 'hidden':
      return 'e.hidden_at IS NOT NULL';
    case 'moderated':
      return 'e.moderated_by IS NOT NULL';
    default:
      return '';
  }
};

export const list_all_events = async (
  visibility: EventVisibilityFilter,
  q: string | undefined,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<ModerationEventRow>> => {
  const lim = clampLimit(limit);
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};

  const vis = visibilityWhere(visibility);
  if (vis) clauses.push(vis);

  const term = q?.trim();
  if (term) {
    clauses.push("e.title LIKE :q ESCAPE '\\\\'");
    params.q = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  }

  const whereBase = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
  const curSql = cursor
    ? `${whereBase ? ' AND' : ' WHERE'} (e.created_at < :cv OR (e.created_at = :cv AND e.id < :cid))`
    : '';
  if (cursor) {
    params.cv = new Date(cursor.value);
    params.cid = cursor.id;
  }

  const [rows] = await pool.execute<Row[]>(
    `SELECT e.id AS id, e.title AS title,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS eventDate,
            e.hidden_at AS hiddenAt, e.moderated_by AS moderatedBy,
            e.created_at AS createdAt
       FROM events e
       JOIN users u ON u.id = e.organizer_id${whereBase}${curSql}
      ORDER BY e.created_at DESC, e.id DESC
      LIMIT ${lim + 1}`,
    params as Record<string, string | number | boolean | Date | null>,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1];

  const items: ModerationEventRow[] = kept.map((r) => ({
    id: r.id,
    title: r.title,
    organizerId: r.organizerId,
    organizerName: r.organizerName,
    eventDate: r.eventDate,
    hidden: r.hiddenAt !== null,
    isModerated: r.moderatedBy !== null,
    createdAt: new Date(r.createdAt).toISOString(),
  }));

  const nextCursor =
    hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), last.id) : null;

  return { items, nextCursor };
};
