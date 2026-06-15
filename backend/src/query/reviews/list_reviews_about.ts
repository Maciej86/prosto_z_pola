import { pool } from '../../db/pool.js';
import { REVIEW_SELECT, mapReviewRow, type ReviewDbRow, type ReviewRow } from './review_select.js';

/** Opinie napisane O danym rolniku (zakładka „o mnie"), najnowsze pierwsze. */
export const list_reviews_about = async (farmerId: number): Promise<ReviewRow[]> => {
  const [rows] = await pool.execute<ReviewDbRow[]>(
    `${REVIEW_SELECT}
      WHERE rv.farmer_id = :farmerId
      ORDER BY rv.updated_at DESC, rv.id DESC`,
    { farmerId },
  );
  return rows.map(mapReviewRow);
};
