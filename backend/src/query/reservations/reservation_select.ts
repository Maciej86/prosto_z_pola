import type { RowDataPacket } from 'mysql2';
import { fetch_photos_by_offer } from '../offers/fetch_photos.js';
import type { UnitForms } from '../../lib/units-pl.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

/**
 * Wspólny kształt rezerwacji zwracanej do frontu (lista klienta, lista rolnika,
 * podgląd po kodzie QR). Ilości rozbite na sposoby odbioru — patrz schemat bazy.
 */
export interface ReservationRow {
  id: number;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'fulfilled';
  code: string;
  createdAt: string;
  updatedAt: string;
  qtyCrate: number | null;
  qtySelfHarvest: number | null;
  priceCrate: number | null;
  priceSelfHarvest: number | null;
  offerId: number;
  offerTitle: string;
  offerPhoto: string | null; // główne zdjęcie oferty lub null
  unitName: string; // etykieta cenowa („za pęczek") — fallback, gdy brak form
  unitSlug: string; // kg/piece/bunch/package
  unitForms: UnitForms; // formy mianownika z bazy — do odmiany przez liczebnik na froncie
  farmerId: number;
  farmName: string | null;
  customerId: number;
  customerName: string;
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
  farmerBlocked: boolean;   // rolnik (seller) zablokowany — ostrzeżenie u klienta
  customerBlocked: boolean; // klient zablokowany — ostrzeżenie u rolnika
  // Czy powiązana oferta jest świadomie ukryta i przez kogo (do komunikatu u klienta).
  // 'admin' = moderacja, 'farmer' = ręczne „Ukryj", null = aktywna/auto-wygasła.
  offerHiddenBy: 'farmer' | 'admin' | null;
}

/**
 * Czy oferta powiązana z rezerwacją jest ŚWIADOMIE ukryta i przez kogo.
 * Admin ma pierwszeństwo (moderacja ważniejsza niż archiwizacja rolnika).
 * Tylko ręczne „Ukryj" (`manual`) liczy się jako ukrycie rolnika — auto
 * (`expired`/`sold_out`) zwraca null.
 */
export const deriveOfferHiddenBy = (
  moderatedBy: number | null,
  archivedReason: string | null,
): 'farmer' | 'admin' | null =>
  moderatedBy !== null ? 'admin' : archivedReason === 'manual' ? 'farmer' : null;

/**
 * Wspólny SELECT + JOIN-y dla rezerwacji. Wołający dokleja `WHERE ...` i `ORDER BY`.
 * `farmName` = farm_name rolnika, a gdy puste — jego display_name (jak w katalogu).
 */
export const RESERVATION_SELECT = `
  SELECT r.id, r.status, r.code, r.created_at AS createdAt, r.updated_at AS updatedAt,
         r.qty_crate AS qtyCrate, r.qty_self_harvest AS qtySelfHarvest,
         o.id AS offerId, o.title AS offerTitle,
         u.name AS unitName, u.slug AS unitSlug,
         u.name_one AS unitNameOne, u.name_few AS unitNameFew, u.name_many AS unitNameMany,
         o.seller_id AS farmerId,
         r.price_crate AS priceCrate, r.price_self_harvest AS priceSelfHarvest,
         COALESCE(NULLIF(s.farm_name, ''), s.display_name) AS farmName,
         r.customer_id AS customerId, cu.display_name AS customerName,
         -- Lokalizacja DYNAMICZNIE z bieżącej lokalizacji rolnika (users.loc_*, alias s = seller),
         -- nie ze statycznego snapshotu na ofercie (offers.lat/lng/address są martwe).
         s.loc_lat AS offerLat, s.loc_lng AS offerLng, s.loc_address AS offerAddress, s.loc_directions AS offerDirections
         , s.blocked_at AS farmerBlockedAt, cu.blocked_at AS customerBlockedAt
         , o.moderated_by AS offerModeratedBy, o.archived_reason AS offerArchivedReason
    FROM reservations r
    JOIN offers o ON o.id = r.offer_id
    JOIN units u  ON u.id = o.unit_id
    JOIN users s  ON s.id = o.seller_id
    JOIN users cu ON cu.id = r.customer_id`;

export interface ReservationDbRow extends RowDataPacket {
  id: number;
  status: ReservationRow['status'];
  code: string;
  createdAt: string | Date;
  updatedAt: string | Date;
  qtyCrate: string | null;
  qtySelfHarvest: string | null;
  priceCrate: string | null;
  priceSelfHarvest: string | null;
  offerId: number;
  offerTitle: string;
  unitName: string;
  unitSlug: string;
  unitNameOne: string;
  unitNameFew: string;
  unitNameMany: string;
  farmerId: number;
  farmName: string | null;
  customerId: number;
  customerName: string;
  offerLat: string | null;
  offerLng: string | null;
  offerAddress: string | null;
  offerDirections: string | null;
  farmerBlockedAt: string | Date | null;
  customerBlockedAt: string | Date | null;
  offerModeratedBy: number | null;
  offerArchivedReason: string | null;
}

/** DECIMAL z mysql2 wraca jako string → Number()/null. */
const num = (v: string | null): number | null => (v === null ? null : Number(v));

/** Klamruje limit żądania do bezpiecznego zakresu. */
export const clampLimit = (limit: number): number => Math.min(Math.max(Math.trunc(limit) || 15, 1), 50);

/** Filtr statusu listy rezerwacji (UI: wszystkie / oczekujące / potwierdzone / odebrane / odrzucone). */
export type ReservationStatusFilter = 'all' | 'pending' | 'confirmed' | 'fulfilled' | 'rejected';

/** Fragment WHERE dla filtra statusu (pusty dla 'all'). Wartość z allowlisty — bez SQL injection. */
export const reservationStatusWhere = (status: ReservationStatusFilter): string =>
  status === 'all' ? '' : ` AND r.status = '${status}'`;

/**
 * Mapuje wiersze DB na `ReservationRow`. Domyślnie dokleja główne zdjęcie oferty (jedno
 * zapytanie IN) — listy je pokazują. `withPhotos:false` pomija ten fetch (strona skanu po
 * kodzie QR nie wyświetla zdjęcia → `offerPhoto` zostaje null, bez zbędnego round-tripa).
 */
export const mapReservationRows = async (
  rows: ReservationDbRow[],
  { withPhotos = true }: { withPhotos?: boolean } = {},
): Promise<ReservationRow[]> => {
  const photos = withPhotos
    ? await fetch_photos_by_offer(rows.map((r) => r.offerId))
    : null;
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    code: r.code,
    createdAt: new Date(r.createdAt).toISOString(),
    updatedAt: new Date(r.updatedAt).toISOString(),
    qtyCrate: num(r.qtyCrate),
    qtySelfHarvest: num(r.qtySelfHarvest),
    priceCrate: num(r.priceCrate),
    priceSelfHarvest: num(r.priceSelfHarvest),
    offerId: r.offerId,
    offerTitle: r.offerTitle,
    offerPhoto: photos?.get(r.offerId)?.[0] ?? null,
    unitName: r.unitName,
    unitSlug: r.unitSlug,
    unitForms: { one: r.unitNameOne, few: r.unitNameFew, many: r.unitNameMany },
    farmerId: r.farmerId,
    farmName: r.farmName,
    customerId: r.customerId,
    customerName: r.customerName,
    lat: num(r.offerLat),
    lng: num(r.offerLng),
    address: r.offerAddress,
    directions: r.offerDirections,
    farmerBlocked: r.farmerBlockedAt !== null,
    customerBlocked: r.customerBlockedAt !== null,
    offerHiddenBy: deriveOfferHiddenBy(r.offerModeratedBy, r.offerArchivedReason),
  }));
};

/**
 * Składa stronę rezerwacji z surowych wierszy. `rows` zawiera do `limit+1` rekordów:
 * nadmiarowy sygnalizuje kolejną stronę. `nextCursor` liczymy z OSTATNIEGO zatrzymanego
 * rekordu (created_at + id), tylko gdy jest więcej. Zdjęcia dociągane jak w listach.
 */
export const buildReservationPage = async (
  rows: ReservationDbRow[],
  limit: number,
): Promise<Page<ReservationRow>> => {
  const hasMore = rows.length > limit;
  const kept = hasMore ? rows.slice(0, limit) : rows;
  const items = await mapReservationRows(kept);
  const last = kept[kept.length - 1];
  const nextCursor =
    hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), last.id) : null;
  return { items, nextCursor };
};

/** Buduje fragment WHERE + parametry dla kursora (sort: created_at DESC, id DESC). */
export const reservationCursorWhere = (
  cursor: Cursor | null,
): { sql: string; params: Record<string, unknown> } => {
  if (!cursor) return { sql: '', params: {} };
  return {
    sql: ' AND (r.created_at < :cv OR (r.created_at = :cv AND r.id < :cid))',
    params: { cv: new Date(cursor.value), cid: cursor.id },
  };
};
