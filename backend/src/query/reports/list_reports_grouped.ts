import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export type ReportStatusFilter = 'open' | 'resolved' | 'dismissed' | 'all';
type ContentType = 'offer' | 'event' | 'review';
type Reason = 'spam' | 'fraud' | 'offensive' | 'misleading' | 'other';

export interface ReportGroup {
  contentType: ContentType;
  contentId: number;
  count: number;
  openCount: number;
  reasons: Record<Reason, number>;
  latestAt: string;
  title: string | null;
  ownerName: string | null;
  isModerated: boolean | null; // null = treść niedostępna (usunięta); true = ukryta moderacyjnie; false = widoczna
}

interface GroupRow extends RowDataPacket {
  content_type: ContentType;
  content_id: number;
  cnt: number;
  openCnt: number;
  spam: number; fraud: number; offensive: number; misleading: number; other: number;
  latestAt: string | Date;
  maxId: number;
}

/**
 * SQL zwracający metadane treści (title + ownerName + isModerated) per typ — batch po id.
 * isModerated: czy treść jest aktualnie ukryta moderacyjnie (offer/event: moderated_by; review: moderated_at).
 */
const META_SQL: Record<ContentType, (placeholders: string) => string> = {
  offer: (p) => `SELECT o.id, o.title AS title, u.display_name AS ownerName, o.moderated_by IS NOT NULL AS isModerated
                   FROM offers o JOIN users u ON u.id = o.seller_id WHERE o.id IN (${p})`,
  event: (p) => `SELECT e.id, e.title AS title, u.display_name AS ownerName, e.moderated_by IS NOT NULL AS isModerated
                   FROM events e JOIN users u ON u.id = e.organizer_id WHERE e.id IN (${p})`,
  review: (p) => `SELECT rv.id, COALESCE(NULLIF(rv.comment, ''), CONCAT('#', rv.id)) AS title, u.display_name AS ownerName, rv.moderated_at IS NOT NULL AS isModerated
                   FROM reviews rv LEFT JOIN users u ON u.id = rv.author_id WHERE rv.id IN (${p})`,
};

type Meta = { title: string | null; ownerName: string | null; isModerated: boolean };

const fetchMeta = async (type: ContentType, ids: number[]): Promise<Map<number, Meta>> => {
  const map = new Map<number, Meta>();
  if (ids.length === 0) return map;
  const placeholders = ids.map((_, i) => `:m${i}`).join(', ');
  const params = Object.fromEntries(ids.map((id, i) => [`m${i}`, id]));
  const [rows] = await pool.execute<RowDataPacket[]>(META_SQL[type](placeholders), params);
  for (const r of rows as { id: number; title: string | null; ownerName: string | null; isModerated: number }[]) {
    map.set(r.id, { title: r.title, ownerName: r.ownerName, isModerated: Boolean(r.isModerated) });
  }
  return map;
};

export const list_reports_grouped = async (
  status: ReportStatusFilter,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<ReportGroup>> => {
  const lim = clampLimit(limit);
  const params: Record<string, unknown> = {};
  const whereParts: string[] = [];
  if (status !== 'all') { whereParts.push('status = :status'); params.status = status; }
  const where = whereParts.length ? ` WHERE ${whereParts.join(' AND ')}` : '';

  // Kursor na (latestAt, maxId) — HAVING, bo to agregaty.
  let having = '';
  if (cursor) {
    having = ` HAVING latestAt < :cv OR (latestAt = :cv AND maxId < :cid)`;
    params.cv = new Date(cursor.value);
    params.cid = cursor.id;
  }

  const [rows] = await pool.execute<GroupRow[]>(
    `SELECT content_type, content_id,
            COUNT(*) AS cnt,
            SUM(status = 'open') AS openCnt,
            SUM(reason = 'spam') AS spam,
            SUM(reason = 'fraud') AS fraud,
            SUM(reason = 'offensive') AS offensive,
            SUM(reason = 'misleading') AS misleading,
            SUM(reason = 'other') AS other,
            MAX(created_at) AS latestAt,
            MAX(id) AS maxId
       FROM reports${where}
      GROUP BY content_type, content_id${having}
      ORDER BY latestAt DESC, maxId DESC
      LIMIT ${lim + 1}`,
    params as Record<string, string | number | Date | null>,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;

  // Batch metadanych per typ.
  const byType: Record<ContentType, number[]> = { offer: [], event: [], review: [] };
  for (const r of kept) byType[r.content_type].push(r.content_id);
  const meta: Record<ContentType, Map<number, Meta>> = {
    offer: await fetchMeta('offer', byType.offer),
    event: await fetchMeta('event', byType.event),
    review: await fetchMeta('review', byType.review),
  };

  const items: ReportGroup[] = kept.map((r) => {
    const m = meta[r.content_type].get(r.content_id) ?? { title: null, ownerName: null, isModerated: null };
    return {
      contentType: r.content_type,
      contentId: r.content_id,
      count: Number(r.cnt),
      openCount: Number(r.openCnt),
      reasons: {
        spam: Number(r.spam), fraud: Number(r.fraud), offensive: Number(r.offensive),
        misleading: Number(r.misleading), other: Number(r.other),
      },
      latestAt: new Date(r.latestAt).toISOString(),
      title: m.title,
      ownerName: m.ownerName,
      isModerated: m.isModerated,
    };
  });

  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.latestAt).toISOString(), Number(last.maxId)) : null;
  return { items, nextCursor };
};
