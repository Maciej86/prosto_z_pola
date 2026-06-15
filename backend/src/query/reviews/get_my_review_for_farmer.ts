import { pool } from '../../db/pool.js';
import { REVIEW_SELECT, mapReviewRow, type ReviewDbRow, type ReviewRow } from './review_select.js';

/** Istniejąca opinia autora o danym rolniku (prefill modala) lub null. */
export const get_my_review_for_farmer = async (
  authorId: number,
  farmerId: number,
): Promise<ReviewRow | null> => {
  const [rows] = await pool.execute<ReviewDbRow[]>(
    `${REVIEW_SELECT}
      WHERE rv.author_id = :authorId AND rv.farmer_id = :farmerId
      LIMIT 1`,
    { authorId, farmerId },
  );
  return rows[0] ? mapReviewRow(rows[0]) : null;
};
