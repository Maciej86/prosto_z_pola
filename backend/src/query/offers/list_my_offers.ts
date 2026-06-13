import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Pozycja listy ofert rolnika — z dołączoną nazwą kategorii i jednostki (do kart). */
export interface MyOfferRow {
  id: number;
  title: string;
  description: string | null;
  status: 'draft' | 'scheduled' | 'active' | 'archived' | 'finished';
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  archivedReason: 'manual' | 'expired' | 'sold_out' | null;
  expiresAt: string | null;
  createdAt: string;
  photos: string[]; // wszystkie URL-e zdjęć w kolejności sort_order ([0] = główne)
}

interface PhotoRow extends RowDataPacket {
  offer_id: number;
  url: string;
}

interface DbRow extends RowDataPacket {
  id: number;
  title: string;
  description: string | null;
  status: MyOfferRow['status'];
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  pickup_crate: number;
  price_crate: string | null;
  pickup_self_harvest: number;
  price_self_harvest: string | null;
  quantity_available: string | null;
  archived_reason: 'manual' | 'expired' | 'sold_out' | null;
  expires_at: string | null;
  created_at: string;
}

/**
 * Oferty zalogowanego rolnika (najnowsze pierwsze). Wiąże `seller_id` —
 * rolnik widzi WYŁĄCZNIE swoje. DECIMAL z mysql2 wraca jako string → Number().
 */
export const list_my_offers = async (sellerId: number): Promise<MyOfferRow[]> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT o.id, o.title, o.description, o.status,
            c.name AS categoryName, c.icon AS categoryIcon,
            u.name AS unitName, u.slug AS unitSlug,
            o.pickup_crate, o.price_crate,
            o.pickup_self_harvest, o.price_self_harvest,
            o.quantity_available, o.archived_reason, o.expires_at, o.created_at
       FROM offers o
       JOIN categories c ON c.id = o.category_id
       JOIN units u      ON u.id = o.unit_id
      WHERE o.seller_id = :sellerId
      ORDER BY o.created_at DESC`,
    { sellerId },
  );

  // Wszystkie zdjęcia ofert pobieramy JEDNYM zapytaniem (IN) i grupujemy po offer_id —
  // bez N+1 i bez GROUP_CONCAT (brak ryzyka ONLY_FULL_GROUP_BY / limitu długości).
  const ids = rows.map((r) => r.id);
  const photosByOffer = new Map<number, string[]>();
  if (ids.length > 0) {
    const [photoRows] = await pool.query<PhotoRow[]>(
      `SELECT offer_id, url FROM photos WHERE offer_id IN (?) ORDER BY sort_order, id`,
      [ids],
    );
    for (const p of photoRows) {
      const list = photosByOffer.get(p.offer_id);
      if (list) list.push(p.url);
      else photosByOffer.set(p.offer_id, [p.url]);
    }
  }

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    status: r.status,
    categoryName: r.categoryName,
    categoryIcon: r.categoryIcon,
    unitName: r.unitName,
    unitSlug: r.unitSlug,
    pickupCrate: r.pickup_crate === 1,
    priceCrate: r.price_crate === null ? null : Number(r.price_crate),
    pickupSelfHarvest: r.pickup_self_harvest === 1,
    priceSelfHarvest: r.price_self_harvest === null ? null : Number(r.price_self_harvest),
    quantityAvailable: r.quantity_available === null ? null : Number(r.quantity_available),
    archivedReason: r.archived_reason,
    expiresAt: r.expires_at,
    createdAt: r.created_at,
    photos: photosByOffer.get(r.id) ?? [],
  }));
};
