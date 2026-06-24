import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { fetch_photos_by_offer } from './fetch_photos.js';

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
  isModerated: boolean; // true = oferta zablokowana przez admina (moderated_by IS NOT NULL)
  photos: string[]; // wszystkie URL-e zdjęć w kolejności sort_order ([0] = główne)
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
  moderated_by: number | null;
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
            o.quantity_available, o.archived_reason, o.expires_at, o.created_at,
            o.moderated_by
       FROM offers o
       JOIN categories c ON c.id = o.category_id
       JOIN units u      ON u.id = o.unit_id
      WHERE o.seller_id = :sellerId
      ORDER BY o.created_at DESC`,
    { sellerId },
  );

  // Zdjęcia jednym zapytaniem (IN), zgrupowane po offer_id — wspólny helper, bez N+1.
  const photosByOffer = await fetch_photos_by_offer(rows.map((r) => r.id));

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
    isModerated: r.moderated_by !== null,
    photos: photosByOffer.get(r.id) ?? [],
  }));
};
