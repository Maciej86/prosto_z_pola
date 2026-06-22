import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { fetch_photos_by_offer } from './fetch_photos.js';
import type { UnitForms } from '../../lib/units-pl.js';

/** Sprzedawca w szczegółach oferty (karta „O sprzedawcy" + modal profilu). */
export interface OfferSeller {
  sellerId: number;
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  thumbsUp: number;
  thumbsDown: number;
  locAddress: string | null;
  memberSince: number; // rok z users.created_at
  activeOffers: number;
}

/** Pełne szczegóły PUBLICZNEJ oferty — nadzbiór PublicOffer + dodatki + sprzedawca. */
export interface PublicOfferDetailRow {
  id: number;
  title: string;
  description: string | null;
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  unitForms: UnitForms;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  farmName: string | null;
  publishedAt: string | null;
  photos: string[];
  address: string | null;
  directions: string | null;
  lat: number | null;
  lng: number | null;
  minPurchase: number | null;
  quantityAvailable: number | null;
  packageUnit: 'kg' | 'piece' | null;
  packageAmount: number | null;
  seller: OfferSeller;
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
  farmName: string | null;
  published_at: string | null;
  address: string | null;
  directions: string | null;
  lat: string | null;
  lng: string | null;
  minPurchase: string | null;
  quantityAvailable: string | null;
  packageUnit: 'kg' | 'piece' | null;
  packageAmount: string | null;
  sellerId: number;
  sellerDisplayName: string;
  sellerFarmName: string | null;
  sellerAvatarUrl: string | null;
  sellerBio: string | null;
  sellerThumbsUp: number;
  sellerThumbsDown: number;
  sellerLocAddress: string | null;
  sellerCreatedAt: string | Date;
  sellerActiveOffers: number;
}

const num = (v: string | null): number | null => (v === null ? null : Number(v));

/**
 * Jedna aktywna oferta do publicznego widoku szczegółów + blok sprzedawcy. Zwraca `null`
 * gdy brak/nieaktywna (route → 404). DECIMAL z mysql2 wraca stringiem → Number(). Zdjęcia
 * dociągamy jednym IN (reużycie `fetch_photos_by_offer`).
 */
export const get_public_offer = async (id: number): Promise<PublicOfferDetailRow | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT o.id, o.title, o.description,
            c.name AS categoryName, c.icon AS categoryIcon,
            u.name AS unitName, u.slug AS unitSlug,
            u.name_one AS unitNameOne, u.name_few AS unitNameFew, u.name_many AS unitNameMany,
            o.pickup_crate, o.price_crate, o.pickup_self_harvest, o.price_self_harvest,
            COALESCE(NULLIF(s.farm_name, ''), s.display_name) AS farmName,
            o.published_at,
            -- Lokalizacja DYNAMICZNIE z bieżącej lokalizacji rolnika (users.loc_*),
            -- nie ze statycznego snapshotu na ofercie (offers.lat/lng/address są martwe).
            s.loc_address AS address, s.loc_directions AS directions, s.loc_lat AS lat, s.loc_lng AS lng,
            o.min_purchase AS minPurchase, o.quantity_available AS quantityAvailable,
            o.package_unit AS packageUnit, o.package_amount AS packageAmount,
            s.id AS sellerId, s.display_name AS sellerDisplayName, s.farm_name AS sellerFarmName,
            s.avatar_url AS sellerAvatarUrl, s.bio AS sellerBio,
            s.thumbs_up AS sellerThumbsUp, s.thumbs_down AS sellerThumbsDown,
            s.loc_address AS sellerLocAddress, s.created_at AS sellerCreatedAt,
            (SELECT COUNT(*) FROM offers WHERE seller_id = s.id AND status = 'active') AS sellerActiveOffers
       FROM offers o
       JOIN categories c ON c.id = o.category_id
       JOIN units u      ON u.id = o.unit_id
       JOIN users s      ON s.id = o.seller_id
      WHERE o.id = :id AND o.status = 'active' AND s.blocked_at IS NULL
      LIMIT 1`,
    { id },
  );

  const r = rows[0];
  if (!r) return null;

  const photosByOffer = await fetch_photos_by_offer([r.id]);

  return {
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
    farmName: r.farmName,
    publishedAt: r.published_at,
    photos: photosByOffer.get(r.id) ?? [],
    address: r.address,
    directions: r.directions,
    lat: num(r.lat),
    lng: num(r.lng),
    minPurchase: num(r.minPurchase),
    quantityAvailable: num(r.quantityAvailable),
    packageUnit: r.packageUnit,
    packageAmount: num(r.packageAmount),
    seller: {
      sellerId: Number(r.sellerId),
      displayName: r.sellerDisplayName,
      farmName: r.sellerFarmName,
      avatarUrl: r.sellerAvatarUrl,
      bio: r.sellerBio,
      thumbsUp: Number(r.sellerThumbsUp),
      thumbsDown: Number(r.sellerThumbsDown),
      locAddress: r.sellerLocAddress,
      memberSince: new Date(r.sellerCreatedAt).getFullYear(),
      activeOffers: Number(r.sellerActiveOffers),
    },
  };
};
