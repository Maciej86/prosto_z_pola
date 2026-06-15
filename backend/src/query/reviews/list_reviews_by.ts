import { pool } from '../../db/pool.js';
import { REVIEW_SELECT, mapReviewRow, type ReviewDbRow, type ReviewRow } from './review_select.js';

/** Opinie napisane PRZEZ danego użytkownika (zakładka „napisane przeze mnie"), najnowsze pierwsze. */
export const list_reviews_by = async (authorId: number): Promise<ReviewRow[]> => {
  const [rows] = await pool.execute<ReviewDbRow[]>(
    `${REVIEW_SELECT}
      WHERE rv.author_id = :authorId
      ORDER BY rv.updated_at DESC, rv.id DESC`,
    { authorId },
  );
  return rows.map(mapReviewRow);
};
