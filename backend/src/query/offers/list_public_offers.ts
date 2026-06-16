import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { fetch_photos_by_offer } from './fetch_photos.js';
import type { UnitForms } from '../../lib/units-pl.js';

// Bezpieczny limit pojedynczej odpowiedzi katalogu (ochrona przed nieograniczonym
// payloadem na publicznej stronie głównej). Pełną paginację (kursor po published_at,id
// pod przycisk „Pokaż więcej") dołożymy, gdy katalog urośnie.
const PUBLIC_OFFERS_LIMIT = 60;

/**
 * Pozycja PUBLICZNEGO katalogu ofert (strona główna). W przeciwieństwie do
 * listy rolnika (`list_my_offers`) zwraca oferty WSZYSTKICH rolników, ale tylko
 * te aktywne, i dokłada nazwę gospodarstwa sprzedawcy (do podpisu na karcie).
 * Nie zawiera danych zarządczych (status, powód archiwizacji itp.) — klient ich nie widzi.
 */
export interface PublicOfferRow {
  id: number;
  title: string;
  description: string | null;
  categoryName: string;
  categoryIcon: string | null;
  unitName: string; // etykieta cenowa („za pęczek") — fallback, gdy brak form
  unitSlug: string;
  unitForms: UnitForms; // formy mianownika z bazy — do odmiany przez liczebnik na froncie
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  farmName: string | null; // farm_name rolnika, a gdy puste — jego display_name
  publishedAt: string | null;
  photos: string[]; // wszystkie URL-e zdjęć w kolejności sort_order ([0] = główne)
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
}

/**
 * Aktywne oferty do publicznego katalogu (najnowsze pierwsze, wg daty publikacji).
 * DECIMAL z mysql2 wraca jako string → Number(). Zdjęcia dociągamy JEDNYM zapytaniem
 * (IN) i grupujemy po offer_id — bez N+1.
 */
export const list_public_offers = async (): Promise<PublicOfferRow[]> => {
  const [rows] = await pool.query<DbRow[]>(
    `SELECT o.id, o.title, o.description,
            c.name AS categoryName, c.icon AS categoryIcon,
            u.name AS unitName, u.slug AS unitSlug,
            u.name_one AS unitNameOne, u.name_few AS unitNameFew, u.name_many AS unitNameMany,
            o.pickup_crate, o.price_crate,
            o.pickup_self_harvest, o.price_self_harvest,
            COALESCE(NULLIF(s.farm_name, ''), s.display_name) AS farmName,
            o.published_at
       FROM offers o
       JOIN categories c ON c.id = o.category_id
       JOIN units u      ON u.id = o.unit_id
       JOIN users s      ON s.id = o.seller_id
      WHERE o.status = 'active'
      ORDER BY o.published_at DESC, o.id DESC
      LIMIT ${PUBLIC_OFFERS_LIMIT}`,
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
    priceCrate: r.price_crate === null ? null : Number(r.price_crate),
    pickupSelfHarvest: r.pickup_self_harvest === 1,
    priceSelfHarvest: r.price_self_harvest === null ? null : Number(r.price_self_harvest),
    farmName: r.farmName,
    publishedAt: r.published_at,
    photos: photosByOffer.get(r.id) ?? [],
  }));
};
