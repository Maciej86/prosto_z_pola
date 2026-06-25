import { pool } from '../../db/pool.js';
import {
  REVIEW_SELECT,
  reviewCursorWhere,
  buildReviewPage,
  type ReviewDbRow,
  type ReviewRow,
} from '../reviews/review_select.js';
import { clampLimit } from '../reservations/reservation_select.js';
import type { Cursor, Page } from '../../lib/cursor.js';

export type ReviewVisibilityFilter = 'all' | 'visible' | 'hidden';

/**
 * Lista wszystkich opinii dla panelu admina (moderacja). Filtr widoczności
 * (all/visible/hidden) + szukajka po nazwie autora, nazwie rolnika lub treści
 * komentarza. Paginacja kursorowa (sort: updated_at DESC, id DESC) jak w pozostałych listach opinii.
 */
export const list_all_reviews = async (
  visibility: ReviewVisibilityFilter,
  q: string | undefined,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<ReviewRow>> => {
  const lim = clampLimit(limit);
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};

  if (visibility === 'visible') clauses.push('rv.moderated_at IS NULL');
  else if (visibility === 'hidden') clauses.push('rv.moderated_at IS NOT NULL');

  const term = q?.trim();
  if (term) {
    // Escapujemy wildcardy LIKE (`%`, `_`, `\`) jak w list_users/list_all_offers.
    params.q = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    clauses.push(
      "(a.display_name LIKE :q ESCAPE '\\\\' " +
        "OR COALESCE(NULLIF(f.farm_name, ''), f.display_name) LIKE :q ESCAPE '\\\\' " +
        "OR rv.comment LIKE :q ESCAPE '\\\\')",
    );
  }

  const whereBase = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
  const cur = reviewCursorWhere(cursor);
  // reviewCursorWhere zwraca fragment zaczynający się od ' AND …' — przy braku WHERE zamieniamy pierwsze AND na WHERE.
  const curSql = whereBase ? cur.sql : cur.sql.replace(/^ AND/, ' WHERE');

  const [rows] = await pool.execute<ReviewDbRow[]>(
    `${REVIEW_SELECT}${whereBase}${curSql}
      ORDER BY rv.updated_at DESC, rv.id DESC
      LIMIT ${lim + 1}`,
    { ...params, ...cur.params } as Record<string, string | number | boolean | Date | null>,
  );

  return buildReviewPage(rows, lim);
};
