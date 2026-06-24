import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export type OfferStatusFilter = 'all' | 'draft' | 'scheduled' | 'active' | 'archived' | 'finished';

export interface ModerationOfferRow {
  id: number;
  title: string;
  status: string;
  sellerId: number;
  sellerName: string | null;
  isModerated: boolean;
  archivedReason: string | null;
  createdAt: string;
}

interface Row extends RowDataPacket {
  id: number;
  title: string;
  status: string;
  sellerId: number;
  sellerName: string | null;
  moderatedBy: number | null;
  archivedReason: string | null;
  createdAt: string | Date;
}

const STATUSES = new Set(['draft', 'scheduled', 'active', 'archived', 'finished']);

export const list_all_offers = async (
  status: OfferStatusFilter,
  q: string | undefined,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<ModerationOfferRow>> => {
  const lim = clampLimit(limit);
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};

  if (status !== 'all' && STATUSES.has(status)) {
    clauses.push('o.status = :status');
    params.status = status;
  }

  const term = q?.trim();
  if (term) {
    // Escapujemy znaki wieloznaczne LIKE (`%`, `_`) i sam znak ucieczki (`\`) — jak w list_users.
    clauses.push("o.title LIKE :q ESCAPE '\\\\'");
    params.q = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  }

  const whereBase = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';

  const curSql = cursor
    ? `${whereBase ? ' AND' : ' WHERE'} (o.created_at < :cv OR (o.created_at = :cv AND o.id < :cid))`
    : '';

  if (cursor) {
    params.cv = new Date(cursor.value);
    params.cid = cursor.id;
  }

  const [rows] = await pool.execute<Row[]>(
    `SELECT o.id AS id, o.title AS title, o.status AS status,
            o.seller_id AS sellerId, u.display_name AS sellerName,
            o.moderated_by AS moderatedBy, o.archived_reason AS archivedReason,
            o.created_at AS createdAt
       FROM offers o
       JOIN users u ON u.id = o.seller_id${whereBase}${curSql}
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT ${lim + 1}`,
    params as Record<string, string | number | boolean | Date | null>,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1];

  const items: ModerationOfferRow[] = kept.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    sellerId: r.sellerId,
    sellerName: r.sellerName,
    isModerated: r.moderatedBy !== null,
    archivedReason: r.archivedReason,
    createdAt: new Date(r.createdAt).toISOString(),
  }));

  const nextCursor =
    hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), last.id) : null;

  return { items, nextCursor };
};
