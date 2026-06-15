import type { RowDataPacket } from 'mysql2';
import { fetch_photos_by_offer } from '../offers/fetch_photos.js';

/**
 * Wspólny kształt rezerwacji zwracanej do frontu (lista klienta, lista rolnika,
 * podgląd po kodzie QR). Ilości rozbite na sposoby odbioru — patrz schemat bazy.
 */
export interface ReservationRow {
  id: number;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'fulfilled';
  code: string;
  createdAt: string;
  qtyCrate: number | null;
  qtySelfHarvest: number | null;
  offerId: number;
  offerTitle: string;
  offerPhoto: string | null; // główne zdjęcie oferty lub null
  unitName: string;
  unitSlug: string; // do odmiany przez liczebnik na froncie (kg/piece/bunch/package)
  farmerId: number;
  farmName: string | null;
  customerId: number;
  customerName: string;
}

/**
 * Wspólny SELECT + JOIN-y dla rezerwacji. Wołający dokleja `WHERE ...` i `ORDER BY`.
 * `farmName` = farm_name rolnika, a gdy puste — jego display_name (jak w katalogu).
 */
export const RESERVATION_SELECT = `
  SELECT r.id, r.status, r.code, r.created_at AS createdAt,
         r.qty_crate AS qtyCrate, r.qty_self_harvest AS qtySelfHarvest,
         o.id AS offerId, o.title AS offerTitle, u.name AS unitName, u.slug AS unitSlug,
         o.seller_id AS farmerId,
         COALESCE(NULLIF(s.farm_name, ''), s.display_name) AS farmName,
         r.customer_id AS customerId, cu.display_name AS customerName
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
  qtyCrate: string | null;
  qtySelfHarvest: string | null;
  offerId: number;
  offerTitle: string;
  unitName: string;
  unitSlug: string;
  farmerId: number;
  farmName: string | null;
  customerId: number;
  customerName: string;
}

/** DECIMAL z mysql2 wraca jako string → Number()/null. */
const num = (v: string | null): number | null => (v === null ? null : Number(v));

/** Mapuje wiersze DB na `ReservationRow` i dokleja główne zdjęcie oferty (jedno zapytanie IN). */
export const mapReservationRows = async (rows: ReservationDbRow[]): Promise<ReservationRow[]> => {
  const photos = await fetch_photos_by_offer(rows.map((r) => r.offerId));
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    code: r.code,
    createdAt: new Date(r.createdAt).toISOString(),
    qtyCrate: num(r.qtyCrate),
    qtySelfHarvest: num(r.qtySelfHarvest),
    offerId: r.offerId,
    offerTitle: r.offerTitle,
    offerPhoto: photos.get(r.offerId)?.[0] ?? null,
    unitName: r.unitName,
    unitSlug: r.unitSlug,
    farmerId: r.farmerId,
    farmName: r.farmName,
    customerId: r.customerId,
    customerName: r.customerName,
  }));
};
