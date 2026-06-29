import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

export interface AuditRow {
  id: number;
  userId: number | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  dataBefore: unknown;
  dataAfter: unknown;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface AuditFilters {
  action?: string;
  entityType?: string;
  q?: string;
  from?: Date;
  to?: Date;
}

interface DbRow extends RowDataPacket {
  id: number;
  userId: number | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  dataBefore: unknown;
  dataAfter: unknown;
  ip: string | null;
  userAgent: string | null;
  createdAt: string | Date;
}

const clampLimit = (limit: number): number => Math.min(Math.max(Math.trunc(limit) || 20, 1), 50);

/** Buduje klauzulę WHERE z filtrów. Escapuje wildcardy LIKE w szukajce e-maila. */
const buildAuditFilter = (f: AuditFilters): { sql: string; params: Record<string, unknown> } => {
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};
  if (f.action) { clauses.push('action = :action'); params.action = f.action; }
  if (f.entityType) { clauses.push('entity_type = :entityType'); params.entityType = f.entityType; }
  if (f.q && f.q.trim()) {
    clauses.push("user_email LIKE :q ESCAPE '\\\\'");
    params.q = `%${f.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  }
  if (f.from) { clauses.push('created_at >= :from'); params.from = f.from; }
  if (f.to) { clauses.push('created_at <= :to'); params.to = f.to; }
  return { sql: clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '', params };
};

/** Lista wpisów audytu do panelu admina, najnowsze pierwsze, kursor (created_at, id). */
export const list_audit_log = async (
  filters: AuditFilters,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<AuditRow>> => {
  const lim = clampLimit(limit);
  const filter = buildAuditFilter(filters);
  const curSql = cursor
    ? `${filter.sql ? ' AND' : ' WHERE'} (created_at < :cv OR (created_at = :cv AND id < :cid))`
    : '';
  const params: Record<string, unknown> = { ...filter.params };
  if (cursor) { params.cv = new Date(cursor.value); params.cid = cursor.id; }

  const [rows] = await pool.execute<DbRow[]>(
    `SELECT id, user_id AS userId, user_email AS userEmail, action,
            entity_type AS entityType, entity_id AS entityId,
            data_before AS dataBefore, data_after AS dataAfter,
            ip, user_agent AS userAgent, created_at AS createdAt
       FROM audit_log${filter.sql}${curSql}
      ORDER BY created_at DESC, id DESC
      LIMIT ${lim + 1}`,
    params as Record<string, string | number | Date | null>,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const items: AuditRow[] = kept.map((r) => ({
    id: r.id,
    userId: r.userId,
    userEmail: r.userEmail,
    action: r.action,
    entityType: r.entityType,
    entityId: r.entityId,
    dataBefore: r.dataBefore ?? null,
    dataAfter: r.dataAfter ?? null,
    ip: r.ip,
    userAgent: r.userAgent,
    createdAt: new Date(r.createdAt).toISOString(),
  }));
  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), Number(last.id)) : null;
  return { items, nextCursor };
};
