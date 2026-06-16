import { pool } from '../../db/pool.js';
import {
  REVIEW_SELECT,
  buildReviewPage,
  reviewCursorWhere,
  type ReviewDbRow,
  type ReviewRow,
} from './review_select.js';
import { clampLimit } from '../reservations/reservation_select.js';
import type { Cursor, Page } from '../../lib/cursor.js';

/** Opinie napisane PRZEZ danego użytkownika, najnowsze pierwsze, stronami po `limit`. */
export const list_reviews_by = async (
  authorId: number,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<ReviewRow>> => {
  const lim = clampLimit(limit);
  const cur = reviewCursorWhere(cursor);
  const [rows] = await pool.execute<ReviewDbRow[]>(
    `${REVIEW_SELECT}
      WHERE rv.author_id = :authorId${cur.sql}
      ORDER BY rv.updated_at DESC, rv.id DESC
      LIMIT ${lim + 1}`,
    { authorId, ...cur.params },
  );
  return buildReviewPage(rows, lim);
};
