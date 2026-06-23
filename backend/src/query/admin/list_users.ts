import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

export type AdminUserRoleFilter = 'all' | 'farmer' | 'customer' | 'admin' | 'blocked';

export interface AdminUserRow {
  id: number;
  email: string;
  role: 'farmer' | 'customer' | 'admin';
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: string | null;
  blockedAt: string | null;
  createdAt: string;
  thumbsUp: number;
  thumbsDown: number;
}

interface DbRow extends RowDataPacket {
  id: number;
  email: string;
  role: AdminUserRow['role'];
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: string | Date | null;
  blockedAt: string | Date | null;
  createdAt: string | Date;
  thumbsUp: number;
  thumbsDown: number;
}

const clampLimit = (limit: number): number => Math.min(Math.max(Math.trunc(limit) || 20, 1), 50);

/** Czysty builder warunku filtra (rola + szukajka). Wartości tylko przez named placeholders. */
export const buildUsersFilter = (
  role: AdminUserRoleFilter,
  q: string | undefined,
): { sql: string; params: Record<string, unknown> } => {
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};
  if (role === 'blocked') {
    // „Zablokowani" to filtr po STATUSIE (nie roli) — pokazuje wszystkich z ustawionym blocked_at.
    clauses.push('blocked_at IS NOT NULL');
  } else if (role !== 'all') {
    clauses.push('role = :role');
    params.role = role;
  }
  const term = q?.trim();
  if (term) {
    // Escapujemy znaki wieloznaczne LIKE (`%`, `_`) i sam znak ucieczki (`\`), żeby treść
    // wpisana w szukajkę była dopasowaniem dosłownym, a nie wzorcem (np. `%` ≠ „wszyscy").
    // Jawne ESCAPE '\\' (w SQL: pojedynczy `\`) — niezależne od trybu serwera.
    clauses.push("(display_name LIKE :q ESCAPE '\\\\' OR email LIKE :q ESCAPE '\\\\')");
    params.q = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  }
  return { sql: clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '', params };
};

const iso = (v: string | Date | null): string | null => (v === null ? null : new Date(v).toISOString());

/** Lista użytkowników do panelu admina, najnowsi pierwsi, stronami (kursor: created_at DESC, id DESC). */
export const list_users = async (
  role: AdminUserRoleFilter,
  q: string | undefined,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<AdminUserRow>> => {
  const lim = clampLimit(limit);
  const filter = buildUsersFilter(role, q);
  // Kursor doklejamy jako AND/WHERE zależnie od tego, czy filtr już otworzył WHERE.
  const curSql = cursor
    ? `${filter.sql ? ' AND' : ' WHERE'} (created_at < :cv OR (created_at = :cv AND id < :cid))`
    : '';
  const queryParams: Record<string, unknown> = { ...filter.params };
  if (cursor) {
    queryParams.cv = new Date(cursor.value);
    queryParams.cid = cursor.id;
  }
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT id, email, role,
            display_name AS displayName, farm_name AS farmName, avatar_url AS avatarUrl,
            email_verified_at AS emailVerifiedAt, blocked_at AS blockedAt,
            created_at AS createdAt, thumbs_up AS thumbsUp, thumbs_down AS thumbsDown
       FROM users${filter.sql}${curSql}
      ORDER BY created_at DESC, id DESC
      LIMIT ${lim + 1}`,
    queryParams as Record<string, string | number | boolean | Date | null>,
  );
  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1];
  const items: AdminUserRow[] = kept.map((r) => ({
    id: r.id,
    email: r.email,
    role: r.role,
    displayName: r.displayName,
    farmName: r.farmName,
    avatarUrl: r.avatarUrl,
    emailVerifiedAt: iso(r.emailVerifiedAt),
    blockedAt: iso(r.blockedAt),
    createdAt: new Date(r.createdAt).toISOString(),
    thumbsUp: Number(r.thumbsUp),
    thumbsDown: Number(r.thumbsDown),
  }));
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), last.id) : null;
  return { items, nextCursor };
};
