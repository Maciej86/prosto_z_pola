import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { offer_has_active_reservations } from '../offers/offer_has_active_reservations.js';
import type { OfferDetailRow } from '../offers/get_my_offer.js';

interface PhotoRow extends RowDataPacket {
  url: string;
}

interface DbRow extends RowDataPacket {
  id: number;
  title: string;
  category_id: number;
  description: string | null;
  unit_id: number;
  package_unit: 'kg' | 'piece' | null;
  package_amount: string | null;
  pickup_crate: number;
  price_crate: string | null;
  pickup_self_harvest: number;
  price_self_harvest: string | null;
  quantity_available: string | null;
  min_purchase: string | null;
  pesticide_free: number;
  duration_days: number | null;
  status: OfferDetailRow['status'];
  moderated_by: number | null;
}

const num = (v: string | null): number | null => (v === null ? null : Number(v));

/**
 * Pełna oferta do formularza edycji ADMINA — ten sam kształt co `get_my_offer`,
 * ale BEZ zawężenia do właściciela (`seller_id`). Admin moderuje cudze oferty,
 * więc wczytuje po samym `id`. Trasa `GET /api/admin/offers/:id` pod `requireAdmin`.
 */
export const admin_get_offer = async (offerId: number): Promise<OfferDetailRow | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT id, title, category_id, description, unit_id, package_unit, package_amount,
            pickup_crate, price_crate, pickup_self_harvest, price_self_harvest,
            quantity_available, min_purchase, pesticide_free, duration_days, status,
            moderated_by
       FROM offers
      WHERE id = :offerId
      LIMIT 1`,
    { offerId },
  );
  const r = rows[0];
  if (!r) return null;

  const [photoRows] = await pool.execute<PhotoRow[]>(
    `SELECT url FROM photos WHERE offer_id = :offerId ORDER BY sort_order, id`,
    { offerId },
  );

  const editable = !(await offer_has_active_reservations(offerId));

  return {
    id: r.id,
    title: r.title,
    categoryId: r.category_id,
    description: r.description,
    unitId: r.unit_id,
    packageUnit: r.package_unit,
    packageAmount: num(r.package_amount),
    pickupCrate: r.pickup_crate === 1,
    priceCrate: num(r.price_crate),
    pickupSelfHarvest: r.pickup_self_harvest === 1,
    priceSelfHarvest: num(r.price_self_harvest),
    quantityAvailable: num(r.quantity_available),
    minPurchase: num(r.min_purchase),
    pesticideFree: r.pesticide_free === 1,
    durationDays: r.duration_days,
    status: r.status,
    photos: photoRows.map((p) => p.url),
    editable,
    isModerated: r.moderated_by !== null,
  };
};
