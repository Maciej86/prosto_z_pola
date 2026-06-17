// Czyste przekształcenia: URLSearchParams ↔ filtry katalogu oraz budowa query-stringa
// do API. Bez Reacta — łatwe do prześledzenia i (gdyby doszedł runner) do testu.

export type CatalogSort = 'newest' | 'cheapest' | 'nearest';
export interface CatalogPoint { lat: number; lng: number }

export interface AppliedFilters {
  q: string;
  cats: string[];
  pickupCrate: boolean;
  pickupSelfHarvest: boolean;
  point: CatalogPoint | null;
  loc: string; // etykieta miejscowości (do pola hero)
  km: number | null;
  sort: CatalogSort;
}

const SORTS: CatalogSort[] = ['newest', 'cheapest', 'nearest'];

/** Odczyt zastosowanych filtrów z adresu (źródło prawdy). */
export const parseSearchParams = (sp: URLSearchParams): AppliedFilters => {
  const lat = Number(sp.get('lat'));
  const lng = Number(sp.get('lng'));
  const point =
    sp.get('lat') && sp.get('lng') && Number.isFinite(lat) && Number.isFinite(lng)
      ? { lat, lng }
      : null;
  const sortRaw = sp.get('sort') as CatalogSort | null;
  let sort: CatalogSort = sortRaw && SORTS.includes(sortRaw) ? sortRaw : 'newest';
  if (sort === 'nearest' && !point) sort = 'newest';
  const kmRaw = Number(sp.get('km'));
  // 100 zostaje w UI/URL jako „100+" (podświetlenie przycisku); backend i tak
  // traktuje 100 jako brak górnego limitu (parseCatalogQuery: kmRaw < 100).
  const km = point && [10, 25, 50, 100].includes(kmRaw) ? kmRaw : null;
  const pickup = (sp.get('pickup') ?? '').split(',').filter(Boolean);

  return {
    q: sp.get('q') ?? '',
    cats: (sp.get('cat') ?? '').split(',').filter(Boolean),
    pickupCrate: pickup.includes('crate'),
    pickupSelfHarvest: pickup.includes('self'),
    point,
    loc: sp.get('loc') ?? '',
    km,
    sort,
  };
};

/** Buduje query-string do GET /api/public/offers (pomija puste). `cursor` doklejany przy „Pokaż więcej". */
export const buildOffersQuery = (f: AppliedFilters, cursor?: string): string => {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (f.cats.length) p.set('cat', f.cats.join(','));
  const pickup = [f.pickupCrate && 'crate', f.pickupSelfHarvest && 'self'].filter(Boolean);
  if (pickup.length) p.set('pickup', pickup.join(','));
  if (f.point) {
    p.set('lat', String(f.point.lat));
    p.set('lng', String(f.point.lng));
  }
  if (f.km) p.set('km', String(f.km));
  if (f.sort !== 'newest') p.set('sort', f.sort);
  if (cursor) p.set('cursor', cursor);
  const s = p.toString();
  return s ? `?${s}` : '';
};
