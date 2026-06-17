import type { RowDataPacket } from 'mysql2';
import { fetch_photos_by_offer } from './fetch_photos.js';
import type { UnitForms } from '../../lib/units-pl.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

export type CatalogSort = 'newest' | 'cheapest' | 'nearest';
export interface CatalogPoint { lat: number; lng: number }

/** Komplet odczytanych z query filtrów katalogu (po walidacji/normalizacji). */
export interface CatalogFilters {
  q: string | null;
  categorySlugs: string[];
  pickupCrate: boolean;
  pickupSelfHarvest: boolean;
  point: CatalogPoint | null;
  km: number | null; // 5|25|50 (100 = bez limitu → null); bez punktu zawsze null
  sort: CatalogSort;
  sellerId: number | null;
}

const SORTS: CatalogSort[] = ['newest', 'cheapest', 'nearest'];
const KM_VALUES = [10, 25, 50, 100];
// km = 100 to wybór „100+" w UI → brak górnego limitu (filtr odległości pomijany).
const KM_NO_LIMIT = 100;

/** Klamruje limit żądania do bezpiecznego zakresu (jak w module rezerwacji). */
export const clampLimit = (limit: number): number =>
  Math.min(Math.max(Math.trunc(limit) || 15, 1), 50);

/**
 * Czyta i NORMALIZUJE filtry z `req.query` (allowlisty, fallbacki). Czysta funkcja —
 * cała walidacja wejścia w jednym, testowalnym miejscu. Brak punktu ⇒ `km` ignorowane
 * oraz `sort=nearest` → `newest` (spójnie z blokadą tych kontrolek na froncie).
 */
export const parseCatalogQuery = (query: Record<string, unknown>): CatalogFilters => {
  const str = (v: unknown): string => (typeof v === 'string' ? v : '');

  const q = str(query.q).trim().slice(0, 100) || null;

  const categorySlugs = str(query.cat)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 30);

  const pickupSet = new Set(str(query.pickup).split(',').map((s) => s.trim()));
  const pickupCrate = pickupSet.has('crate');
  const pickupSelfHarvest = pickupSet.has('self');

  const latStr = str(query.lat);
  const lngStr = str(query.lng);
  const lat = Number(latStr);
  const lng = Number(lngStr);
  const inRange = lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  const point =
    latStr !== '' && lngStr !== '' && Number.isFinite(lat) && Number.isFinite(lng) && inRange
      ? { lat, lng }
      : null;

  const sortRaw = str(query.sort);
  let sort: CatalogSort = SORTS.includes(sortRaw as CatalogSort)
    ? (sortRaw as CatalogSort)
    : 'newest';
  if (sort === 'nearest' && !point) sort = 'newest';

  const kmRaw = Number(query.km);
  const km = point && KM_VALUES.includes(kmRaw) && kmRaw < KM_NO_LIMIT ? kmRaw : null;

  const sellerRaw = Number(str(query.seller));
  const sellerId = Number.isInteger(sellerRaw) && sellerRaw > 0 ? sellerRaw : null;

  return { q, categorySlugs, pickupCrate, pickupSelfHarvest, point, km, sort, sellerId };
};

/** Cena efektywna do sortu „najtaniej": niższa z dostępnych; brak obu → sentinel na koniec. */
export const SORT_PRICE = `COALESCE(LEAST(COALESCE(o.price_crate, o.price_self_harvest), COALESCE(o.price_self_harvest, o.price_crate)), 999999.99)`;

/**
 * Dystans w km (Haversine). :lat/:lng = punkt odniesienia. LEAST chroni ACOS przed >1.
 * Współrzędne oferty bierzemy DYNAMICZNIE z bieżącej lokalizacji rolnika (`s.loc_lat/lng`,
 * `s` = JOIN users po seller_id), nie ze statycznego snapshotu na ofercie.
 */
export const HAVERSINE_KM = `(6371 * ACOS(LEAST(1, COS(RADIANS(:lat)) * COS(RADIANS(s.loc_lat)) * COS(RADIANS(s.loc_lng) - RADIANS(:lng)) + SIN(RADIANS(:lat)) * SIN(RADIANS(s.loc_lat)))))`;

/** Klucz sortu „najbliżej": dystans, a oferty bez współrzędnych (NULL) na koniec. */
export const SORT_DIST = `COALESCE(${HAVERSINE_KM}, 999999)`;

/** WHERE filtrów (q/kategorie/odbiór/odległość). Każdy fragment = AND między grupami. */
export const buildFilterWhere = (
  f: CatalogFilters,
): { sql: string; params: Record<string, unknown> } => {
  const parts: string[] = [];
  const params: Record<string, unknown> = {};

  if (f.q) {
    parts.push(
      "(o.title LIKE :q OR o.description LIKE :q OR COALESCE(NULLIF(s.farm_name, ''), s.display_name) LIKE :q OR c.name LIKE :q)",
    );
    params.q = `%${f.q}%`;
  }

  if (f.categorySlugs.length) {
    const keys = f.categorySlugs.map((_, i) => `:cat${i}`);
    parts.push(`c.slug IN (${keys.join(',')})`);
    f.categorySlugs.forEach((slug, i) => {
      params[`cat${i}`] = slug;
    });
  }

  if (f.pickupCrate || f.pickupSelfHarvest) {
    const sub: string[] = [];
    if (f.pickupCrate) sub.push('o.pickup_crate = 1');
    if (f.pickupSelfHarvest) sub.push('o.pickup_self_harvest = 1');
    parts.push(`(${sub.join(' OR ')})`);
  }

  if (f.point && f.km) {
    parts.push(`${SORT_DIST} <= :km`);
    params.km = f.km;
  }

  if (f.sellerId) {
    parts.push('o.seller_id = :sellerId');
    params.sellerId = f.sellerId;
  }

  return { sql: parts.length ? ` AND ${parts.join(' AND ')}` : '', params };
};

/**
 * ORDER BY zależny od sortu. Każdy ma stabilny tie-breaker po o.id.
 * UWAGA: dla `nearest` wynik zawiera SORT_DIST (z :lat/:lng) — wołający MUSI mieć
 * punkt i zbindować :lat/:lng (gwarantuje to parseCatalogQuery: nearest bez punktu → newest).
 */
export const buildOrderBy = (sort: CatalogSort): string => {
  if (sort === 'cheapest') return `ORDER BY ${SORT_PRICE} ASC, o.id ASC`;
  if (sort === 'nearest') return `ORDER BY ${SORT_DIST} ASC, o.id ASC`;
  return 'ORDER BY o.published_at DESC, o.id DESC';
};

/** Keyset pasujący do ORDER BY danego sortu (MySQL nie zna aliasów SELECT w WHERE → powtarzamy wyrażenia). */
export const offerCursorWhere = (
  sort: CatalogSort,
  cursor: Cursor | null,
): { sql: string; params: Record<string, unknown> } => {
  if (!cursor) return { sql: '', params: {} };
  if (sort === 'cheapest') {
    return {
      sql: ` AND (${SORT_PRICE} > :cv OR (${SORT_PRICE} = :cv AND o.id > :cid))`,
      params: { cv: Number(cursor.value), cid: cursor.id },
    };
  }
  if (sort === 'nearest') {
    return {
      sql: ` AND (${SORT_DIST} > :cv OR (${SORT_DIST} = :cv AND o.id > :cid))`,
      params: { cv: Number(cursor.value), cid: cursor.id },
    };
  }
  return {
    sql: ' AND (o.published_at < :cv OR (o.published_at = :cv AND o.id < :cid))',
    params: { cv: new Date(cursor.value), cid: cursor.id },
  };
};

/** Wartość kursora liczona z OSTATNIEGO rekordu strony — zależnie od sortu. */
export const nextCursorValue = (
  sort: CatalogSort,
  row: { published_at: string | Date | null; sortPrice: string | number | null; sortDist: string | number | null },
): string => {
  if (sort === 'cheapest') return String(row.sortPrice);
  if (sort === 'nearest') return String(row.sortDist);
  return row.published_at ? new Date(row.published_at).toISOString() : '';
};

/** Pozycja PUBLICZNEGO katalogu (kształt zwracany do frontu). */
export interface PublicOfferRow {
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
  packageUnit: 'kg' | 'piece' | null;
  packageAmount: number | null;
  farmName: string | null;
  publishedAt: string | null;
  photos: string[];
}

export interface CatalogDbRow extends RowDataPacket {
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
  sortPrice: string | null;
  sortDist: string | null;
}

const mapRow = (r: CatalogDbRow, photosByOffer: Map<number, string[]>): PublicOfferRow => ({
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
  packageUnit: r.packageUnit,
  packageAmount: r.packageAmount === null ? null : Number(r.packageAmount),
  farmName: r.farmName,
  publishedAt: r.published_at,
  photos: photosByOffer.get(r.id) ?? [],
});

/**
 * Składa stronę katalogu z surowych wierszy (do `limit+1`: nadmiar = kolejna strona).
 * Zdjęcia jednym zapytaniem IN (bez N+1). `nextCursor` z ostatniego zatrzymanego rekordu.
 */
export const buildOfferCatalogPage = async (
  rows: CatalogDbRow[],
  limit: number,
  sort: CatalogSort,
): Promise<Page<PublicOfferRow>> => {
  const hasMore = rows.length > limit;
  const kept = hasMore ? rows.slice(0, limit) : rows;
  const photosByOffer = await fetch_photos_by_offer(kept.map((r) => r.id));
  const items = kept.map((r) => mapRow(r, photosByOffer));
  const last = kept[kept.length - 1];
  // Wartość kursora liczona z ostatniego rekordu. Gdyby wyszła pusta (np. `published_at`
  // NULL przy sortowaniu „newest"), NIE emitujemy kursora — pusty rozkodowałby się do null
  // i klient w kółko dostawałby stronę 1. Bezpieczniej zatrzymać paginację.
  const cursorValue = hasMore && last ? nextCursorValue(sort, last) : '';
  const nextCursor = cursorValue && last ? encodeCursor(cursorValue, last.id) : null;
  return { items, nextCursor };
};
