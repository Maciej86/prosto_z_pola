import type { RowDataPacket } from 'mysql2';

/** Wspólny kształt opinii zwracanej do frontu (lista o-mnie / przeze-mnie / prefill). */
export interface ReviewRow {
  id: number;
  verdict: 'up' | 'down';
  comment: string | null;
  farmerId: number;
  farmName: string | null;
  authorId: number;
  authorName: string;
  createdAt: string;
}

/**
 * Wspólny SELECT + JOIN-y dla opinii. Wołający dokleja `WHERE ...` i `ORDER BY`.
 * `farmName` = farm_name rolnika, a gdy puste — jego display_name. `rating` w bazie
 * mapujemy na `verdict` (spójnie z frontem).
 */
export const REVIEW_SELECT = `
  SELECT rv.id, rv.rating AS verdict, rv.comment,
         rv.farmer_id AS farmerId,
         COALESCE(NULLIF(f.farm_name, ''), f.display_name) AS farmName,
         rv.author_id AS authorId, a.display_name AS authorName,
         rv.created_at AS createdAt
    FROM reviews rv
    JOIN users f ON f.id = rv.farmer_id
    JOIN users a ON a.id = rv.author_id`;

export interface ReviewDbRow extends RowDataPacket {
  id: number;
  verdict: 'up' | 'down';
  comment: string | null;
  farmerId: number;
  farmName: string | null;
  authorId: number;
  authorName: string;
  createdAt: string | Date;
}

export const mapReviewRow = (r: ReviewDbRow): ReviewRow => ({
  id: r.id,
  verdict: r.verdict,
  comment: r.comment,
  farmerId: r.farmerId,
  farmName: r.farmName,
  authorId: r.authorId,
  authorName: r.authorName,
  createdAt: new Date(r.createdAt).toISOString(),
});
