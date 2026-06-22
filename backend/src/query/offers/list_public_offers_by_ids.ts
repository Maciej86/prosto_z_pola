import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { fetch_photos_by_offer } from './fetch_photos.js';
import type { PublicOfferRow } from './offer_catalog_select.js';

/** Oferta w ulubionych: pozycja katalogu + stan dostępności (do nakładki na froncie). */
export interface FavoriteOfferRow extends PublicOfferRow {
  status: 'active' | 'archived' | 'finished';
  archivedReason: 'manual' | 'expired' | 'sold_out' | null;
}

interface DbRow extends RowDataPacket {
  id: number;
  title: string;
  description: string | null;
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  unitNameOne: string;
  unitNameFew: string;
  unitNameMany: string;
  pickup_crate: number;
  price_crate: string | null;
  pickup_self_harvest: number;
  price_self_harvest: string | null;
  packageUnit: 'kg' | 'piece' | null;
  packageAmount: string | null;
  farmName: string | null;
  published_at: string | null;
  status: 'active' | 'archived' | 'finished';
  archivedReason: 'manual' | 'expired' | 'sold_out' | null;
}

const num = (v: string | null): number | null => (v === null ? null : Number(v));

/**
 * Oferty po liście ID — do strony „Ulubione". W przeciwieństwie do katalogu zwraca też
 * oferty zarchiwizowane/zakończone (status IN active/archived/finished), żeby front mógł
 * pokazać kartę z nakładką „wycofano". NIGDY draft/scheduled (nie były publiczne).
 * Twardo usunięte = brak wiersza → front liczy je jako różnicę ID. Kolejność wyniku
 * nieistotna (front sortuje po kolejności z localStorage).
 */
export const list_public_offers_by_ids = async (ids: number[]): Promise<FavoriteOfferRow[]> => {
  if (ids.length === 0) return [];

  const [rows] = await pool.query<DbRow[]>(
    `SELECT o.id, o.title, o.description,
            c.name AS categoryName, c.icon AS categoryIcon,
            u.name AS unitName, u.slug AS unitSlug,
            u.name_one AS unitNameOne, u.name_few AS unitNameFew, u.name_many AS unitNameMany,
            o.pickup_crate, o.price_crate,
            o.pickup_self_harvest, o.price_self_harvest,
            o.package_unit AS packageUnit, o.package_amount AS packageAmount,
            COALESCE(NULLIF(s.farm_name, ''), s.display_name) AS farmName,
            o.published_at,
            o.status,
            o.archived_reason AS archivedReason
       FROM offers o
       JOIN categories c ON c.id = o.category_id
       JOIN units u      ON u.id = o.unit_id
       JOIN users s      ON s.id = o.seller_id
      WHERE o.id IN (?) AND o.status IN ('active', 'archived', 'finished') AND s.blocked_at IS NULL`,
    [ids],
  );

  const photosByOffer = await fetch_photos_by_offer(rows.map((r) => r.id));

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    categoryName: r.categoryName,
    categoryIcon: r.categoryIcon,
    unitName: r.unitName,
    unitSlug: r.unitSlug,
    unitForms: { one: r.unitNameOne, few: r.unitNameFew, many: r.unitNameMany },
    pickupCrate: r.pickup_crate === 1,
    priceCrate: num(r.price_crate),
    pickupSelfHarvest: r.pickup_self_harvest === 1,
    priceSelfHarvest: num(r.price_self_harvest),
    packageUnit: r.packageUnit,
    packageAmount: num(r.packageAmount),
    farmName: r.farmName,
    publishedAt: r.published_at,
    photos: photosByOffer.get(r.id) ?? [],
    status: r.status,
    archivedReason: r.archivedReason,
  }));
};
