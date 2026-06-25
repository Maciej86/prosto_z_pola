import type { RowDataPacket } from 'mysql2';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

/** Wspólny kształt opinii zwracanej do frontu (lista o-mnie / przeze-mnie / prefill). */
export interface ReviewRow {
  id: number;
  verdict: 'up' | 'down';
  comment: string | null;
  farmerId: number;
  farmName: string | null;
  authorId: number | null; // null = autor usunął konto (kciuk zostaje, comment wyczyszczony)
  authorName: string | null; // jw. — front pokaże „Użytkownik usunięty"
  isModerated: boolean; // true = opinia ukryta przez admina (moderated_at IS NOT NULL)
  createdAt: string;
}

/**
 * Wspólny SELECT + JOIN-y dla opinii. Wołający dokleja `WHERE ...` i `ORDER BY`.
 * `farmName` = farm_name rolnika, a gdy puste — jego display_name. `rating` w bazie
 * mapujemy na `verdict` (spójnie z frontem). Autora łączymy LEFT JOIN — po usunięciu jego
 * konta `author_id` jest NULL, a opinia (kciuk) musi nadal być widoczna na profilu rolnika.
 */
export const REVIEW_SELECT = `
  SELECT rv.id, rv.rating AS verdict, rv.comment,
         rv.farmer_id AS farmerId,
         COALESCE(NULLIF(f.farm_name, ''), f.display_name) AS farmName,
         rv.author_id AS authorId, a.display_name AS authorName,
         rv.moderated_at AS moderatedAt,
         rv.created_at AS createdAt, rv.updated_at AS sortAt
    FROM reviews rv
    JOIN users f ON f.id = rv.farmer_id
    LEFT JOIN users a ON a.id = rv.author_id`;

export interface ReviewDbRow extends RowDataPacket {
  id: number;
  verdict: 'up' | 'down';
  comment: string | null;
  farmerId: number;
  farmName: string | null;
  authorId: number | null;
  authorName: string | null;
  moderatedAt: string | Date | null;
  createdAt: string | Date;
  sortAt: string | Date;
}

export const mapReviewRow = (r: ReviewDbRow): ReviewRow => ({
  id: r.id,
  verdict: r.verdict,
  comment: r.comment,
  farmerId: r.farmerId,
  farmName: r.farmName,
  authorId: r.authorId,
  authorName: r.authorName,
  isModerated: r.moderatedAt !== null,
  createdAt: new Date(r.createdAt).toISOString(),
});

/** Strona opinii z surowych wierszy (sort: updated_at DESC, id DESC). `rows` ma do limit+1. */
export const buildReviewPage = (rows: ReviewDbRow[], limit: number): Page<ReviewRow> => {
  const hasMore = rows.length > limit;
  const kept = hasMore ? rows.slice(0, limit) : rows;
  const items = kept.map(mapReviewRow);
  const last = kept[kept.length - 1];
  const nextCursor =
    hasMore && last ? encodeCursor(new Date(last.sortAt).toISOString(), last.id) : null;
  return { items, nextCursor };
};

/** Fragment WHERE + parametry dla kursora opinii (sort: updated_at). */
export const reviewCursorWhere = (
  cursor: Cursor | null,
): { sql: string; params: Record<string, unknown> } => {
  if (!cursor) return { sql: '', params: {} };
  return {
    sql: ' AND (rv.updated_at < :cv OR (rv.updated_at = :cv AND rv.id < :cid))',
    params: { cv: new Date(cursor.value), cid: cursor.id },
  };
};
