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

/** Filtr werdyktu listy opinii. */
export type ReviewFilter = 'all' | 'positive' | 'negative';

/** Fragment WHERE dla filtra werdyktu (pusty dla 'all'). */
const filterWhere = (filter: ReviewFilter): string =>
  filter === 'positive' ? " AND rv.rating = 'up'" : filter === 'negative' ? " AND rv.rating = 'down'" : '';

/** Opinie napisane O danym rolniku, najnowsze pierwsze, stronami; opcjonalny filtr werdyktu. */
export const list_reviews_about = async (
  farmerId: number,
  cursor: Cursor | null = null,
  limit = 15,
  filter: ReviewFilter = 'all',
): Promise<Page<ReviewRow>> => {
  const lim = clampLimit(limit);
  const cur = reviewCursorWhere(cursor);
  const [rows] = await pool.execute<ReviewDbRow[]>(
    `${REVIEW_SELECT}
      WHERE rv.farmer_id = :farmerId AND rv.moderated_at IS NULL${filterWhere(filter)}${cur.sql}
      ORDER BY rv.updated_at DESC, rv.id DESC
      LIMIT ${lim + 1}`,
    { farmerId, ...cur.params },
  );
  return buildReviewPage(rows, lim);
};
