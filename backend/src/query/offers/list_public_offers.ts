import { pool } from '../../db/pool.js';
import { type Cursor, type Page } from '../../lib/cursor.js';
import {
  buildFilterWhere,
  buildOrderBy,
  buildOfferCatalogPage,
  clampLimit,
  offerCursorWhere,
  SORT_DIST,
  SORT_PRICE,
  type CatalogDbRow,
  type CatalogFilters,
  type PublicOfferRow,
} from './offer_catalog_select.js';

export type { PublicOfferRow } from './offer_catalog_select.js';

/**
 * Aktywne oferty PUBLICZNEGO katalogu (strona główna), filtrowane/sortowane/paginowane
 * po stronie bazy. `filters` pochodzą z `parseCatalogQuery` (już zwalidowane). DECIMAL
 * z mysql2 wraca jako string → Number() w mapowaniu. Zdjęcia dociągamy jednym IN.
 */
export const list_public_offers = async (
  filters: CatalogFilters,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<PublicOfferRow>> => {
  const lim = clampLimit(limit);
  const where = buildFilterWhere(filters);
  const cur = offerCursorWhere(filters.sort, cursor);

  // sortDist liczymy TYLKO gdy mamy punkt (inaczej :lat/:lng byłyby niezbindowane).
  const distSelect = filters.point ? `${SORT_DIST} AS sortDist` : 'NULL AS sortDist';

  const params: Record<string, unknown> = { ...where.params, ...cur.params };
  if (filters.point) {
    params.lat = filters.point.lat;
    params.lng = filters.point.lng;
  }

  const [rows] = await pool.execute<CatalogDbRow[]>(
    `SELECT o.id, o.title, o.description,
            c.name AS categoryName, c.icon AS categoryIcon,
            u.name AS unitName, u.slug AS unitSlug,
            u.name_one AS unitNameOne, u.name_few AS unitNameFew, u.name_many AS unitNameMany,
            o.pickup_crate, o.price_crate,
            o.pickup_self_harvest, o.price_self_harvest,
            o.package_unit AS packageUnit, o.package_amount AS packageAmount,
            COALESCE(NULLIF(s.farm_name, ''), s.display_name) AS farmName,
            o.published_at,
            ${SORT_PRICE} AS sortPrice,
            ${distSelect}
       FROM offers o
       JOIN categories c ON c.id = o.category_id
       JOIN units u      ON u.id = o.unit_id
       JOIN users s      ON s.id = o.seller_id
      WHERE o.status = 'active' AND s.blocked_at IS NULL${where.sql}${cur.sql}
      ${buildOrderBy(filters.sort)}
      LIMIT ${lim + 1}`,
    // mysql2 named-placeholder params: cast wymagany — typingi nie przyjmują Record<string,unknown>
    // w standalone zmiennej; runtime działa (namedPlaceholders:true w pool.ts).
    params as Record<string, string | number | boolean | Date | null>,
  );

  return buildOfferCatalogPage(rows, lim, filters.sort);
};
