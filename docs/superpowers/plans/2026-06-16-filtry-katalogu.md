# Filtry i paginacja publicznego katalogu — plan implementacji

> **Dla wykonawcy:** WYMAGANY SUB-SKILL: `superpowers:subagent-driven-development`
> (zalecane) lub `superpowers:executing-plans`. Kroki używają checkboxów (`- [ ]`).

**Cel:** Uruchomić filtrowanie, wyszukiwanie, sortowanie i paginację publicznego
katalogu ofert (strona główna), w całości po stronie backendu, sterowane z URL.

**Architektura:** Backend filtruje/sortuje/paginuje (kursor keyset) — nowy
kontrakt `GET /api/public/offers?...`. Front trzyma stan filtrów w URL, panel
filtrów ma stan roboczy zatwierdzany przyciskiem „Filtruj", a lista doładowuje
się wspólnym `LoadMoreButton` (jak w panelu). Spec:
`docs/superpowers/specs/2026-06-16-filtry-katalogu-design.md`.

**Tech stack:** Express + mysql2 (surowy SQL, named placeholders) + Vitest
(backend); React + Mantine + react-router (`useSearchParams`) + TypeScript (front,
weryfikacja przez `tsc -b`/`eslint`/`build` — front nie ma runnera testów).

> **GIT — WAŻNE (CLAUDE.md ma pierwszeństwo):** **NIE commituj i nie pushuj.**
> W miejscu kroku „Commit" wykonujemy **weryfikację** (testy/tsc/eslint). Commit
> robi autor ręcznie po review. Każde zadanie kończy się zieloną weryfikacją, nie
> commitem.

> **Konwencje (CLAUDE.md):** funkcje strzałkowe; testy w `__test/` obok kodu,
> import z rozszerzeniem `.js` (backend ESM); maile tu nie dotyczą; i18n —
> żadnych tekstów na sztywno (klucze w `core/locale/locale.ts`); logika frontu
> w hookach, komponent tylko prezentacja.

---

## Struktura plików

**Backend (tworzone):**
- `backend/src/query/offers/offer_catalog_select.ts` — typy + czyste helpery SQL
  (parsowanie query, WHERE filtrów, kursor zależny od sortu, ORDER BY, składanie
  strony). Wzorzec 1:1 z `reservation_select.ts`.
- `backend/src/query/offers/__test/offer_catalog_select.test.ts` — testy helperów.

**Backend (modyfikowane):**
- `backend/src/query/offers/list_public_offers.ts` — cienka funkcja listująca:
  przyjmuje `(filters, cursor, limit)`, składa finalny SQL z helperów, zwraca
  `Page<PublicOfferRow>`. Typ `PublicOfferRow` i mapowanie wierszy przenosimy do
  `offer_catalog_select.ts` (kohezja jak w module rezerwacji).
- `backend/src/routes/public_api.ts` — `GET /offers` parsuje query i woła listę;
  **nowy** `GET /geocode` (publiczny, reużywa `lib/geocode.ts`).

**Front (przenoszone do wspólnych lokalizacji):**
- `frontend/src/hooks/usePaginatedList.ts` ← z `pages/Account/shared/`.
- `frontend/src/components/LoadMoreButton/` (`LoadMoreButton.tsx` +
  `LoadMoreButton.module.css`) ← z `pages/Account/shared/`.

**Front (tworzone):**
- `frontend/src/pages/Offers/catalogParams.ts` — czyste parse URL↔filtry +
  budowa query-stringa do API.
- `frontend/src/pages/Offers/useGeoPoint.ts` — punkt odniesienia (geokod
  publiczny / GPS / prefill zalogowanego).
- `frontend/src/pages/Offers/useCatalog.ts` — kompozycja `useSearchParams` +
  `usePaginatedList`.

**Front (modyfikowane):**
- `frontend/src/api/offers.ts` — `getPublicOffers(filters, cursor?)` →
  `Page<PublicOffer>`; nowe `geocodePublic(q)`.
- `frontend/src/pages/Offers/OffersFilters.tsx` — stan roboczy + „Filtruj".
- `frontend/src/pages/Offers/OffersPage.tsx` — hero (q + lokalizacja + GPS),
  sort (natychmiastowy), `LoadMoreButton`, liczniki, pusty-po-filtrach.
- `frontend/src/core/locale/locale.ts` — usunięcie `topRated`, nowe klucze.
- Importy `usePaginatedList`/`LoadMoreButton` w plikach panelu (po przeniesieniu).

---

## FAZA A — Backend

### Task 1: Czyste helpery — parsowanie query i limit

**Files:**
- Create: `backend/src/query/offers/offer_catalog_select.ts`
- Test: `backend/src/query/offers/__test/offer_catalog_select.test.ts`

- [ ] **Step 1: Test parsowania i limitu (failing)**

Utwórz `backend/src/query/offers/__test/offer_catalog_select.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { parseCatalogQuery, clampLimit } from '../offer_catalog_select.js';

describe('parseCatalogQuery', () => {
  it('puste query → wartości domyślne', () => {
    expect(parseCatalogQuery({})).toEqual({
      q: null,
      categorySlugs: [],
      pickupCrate: false,
      pickupSelfHarvest: false,
      point: null,
      km: null,
      sort: 'newest',
    });
  });

  it('sort=nearest bez punktu → fallback na newest', () => {
    expect(parseCatalogQuery({ sort: 'nearest' }).sort).toBe('newest');
  });

  it('km bez punktu → ignorowane (null)', () => {
    expect(parseCatalogQuery({ km: '25' }).km).toBeNull();
  });

  it('punkt + km=25 → km 25; km=100 (bez limitu) → null', () => {
    expect(parseCatalogQuery({ lat: '50.06', lng: '19.94', km: '25' })).toMatchObject({
      point: { lat: 50.06, lng: 19.94 },
      km: 25,
    });
    expect(parseCatalogQuery({ lat: '50.06', lng: '19.94', km: '100' }).km).toBeNull();
    expect(parseCatalogQuery({ lat: '50.06', lng: '19.94', km: '999' }).km).toBeNull();
  });

  it('punkt + sort=nearest → zachowany', () => {
    expect(parseCatalogQuery({ lat: '50', lng: '19', sort: 'nearest' }).sort).toBe('nearest');
  });

  it('cat i pickup rozbijane po przecinku', () => {
    const f = parseCatalogQuery({ cat: 'owoce, warzywa', pickup: 'crate,self' });
    expect(f.categorySlugs).toEqual(['owoce', 'warzywa']);
    expect(f.pickupCrate).toBe(true);
    expect(f.pickupSelfHarvest).toBe(true);
  });

  it('lat/lng niepoprawne → brak punktu', () => {
    expect(parseCatalogQuery({ lat: 'abc', lng: '19' }).point).toBeNull();
    expect(parseCatalogQuery({ lat: '', lng: '' }).point).toBeNull();
  });
});

describe('clampLimit', () => {
  it('klamruje do [1,50], domyślnie 15', () => {
    expect(clampLimit(0)).toBe(15);
    expect(clampLimit(20)).toBe(20);
    expect(clampLimit(200)).toBe(50);
    expect(clampLimit(-5)).toBe(1);
  });
});
```

- [ ] **Step 2: Uruchom test — ma FAILować**

Run (z katalogu `backend/`): `npm test -- offer_catalog_select`
Expected: FAIL — „Cannot find module '../offer_catalog_select.js'".

- [ ] **Step 3: Implementuj parseCatalogQuery + clampLimit + typy**

Utwórz `backend/src/query/offers/offer_catalog_select.ts`:

```ts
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
}

const SORTS: CatalogSort[] = ['newest', 'cheapest', 'nearest'];
const KM_VALUES = [5, 25, 50, 100];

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
  const point =
    latStr !== '' && lngStr !== '' && Number.isFinite(lat) && Number.isFinite(lng)
      ? { lat, lng }
      : null;

  let sort: CatalogSort = SORTS.includes(str(query.sort) as CatalogSort)
    ? (str(query.sort) as CatalogSort)
    : 'newest';
  if (sort === 'nearest' && !point) sort = 'newest';

  const kmRaw = Number(query.km);
  const km = point && KM_VALUES.includes(kmRaw) && kmRaw < 100 ? kmRaw : null;

  return { q, categorySlugs, pickupCrate, pickupSelfHarvest, point, km, sort };
};
```

- [ ] **Step 4: Uruchom test — ma PRZECHODZIĆ**

Run (z `backend/`): `npm test -- offer_catalog_select`
Expected: PASS (sekcje `parseCatalogQuery` i `clampLimit`).

- [ ] **Step 5: Weryfikacja (zamiast commitu)**

Run (z `backend/`): `npx tsc --noEmit`
Expected: brak błędów typów. (NIE commituj — autor zrobi to ręcznie.)

---

### Task 2: Czyste helpery SQL — WHERE filtrów, ORDER BY, kursor

**Files:**
- Modify: `backend/src/query/offers/offer_catalog_select.ts`
- Test: `backend/src/query/offers/__test/offer_catalog_select.test.ts`

- [ ] **Step 1: Dopisz testy helperów SQL (failing)**

Dopisz na końcu pliku testowego:

```ts
import {
  buildFilterWhere,
  buildOrderBy,
  offerCursorWhere,
  nextCursorValue,
} from '../offer_catalog_select.js';

const base = parseCatalogQuery({});

describe('buildFilterWhere', () => {
  it('brak filtrów → pusty SQL', () => {
    expect(buildFilterWhere(base)).toEqual({ sql: '', params: {} });
  });

  it('q → LIKE z parametrem %term%', () => {
    const r = buildFilterWhere({ ...base, q: 'jab' });
    expect(r.sql).toContain('LIKE :q');
    expect(r.params.q).toBe('%jab%');
  });

  it('kategorie → IN z ponumerowanymi parametrami (injection-safe)', () => {
    const r = buildFilterWhere({ ...base, categorySlugs: ['owoce', 'warzywa'] });
    expect(r.sql).toContain('c.slug IN (:cat0,:cat1)');
    expect(r.params).toMatchObject({ cat0: 'owoce', cat1: 'warzywa' });
  });

  it('oba odbiory → OR w grupie', () => {
    const r = buildFilterWhere({ ...base, pickupCrate: true, pickupSelfHarvest: true });
    expect(r.sql).toContain('o.pickup_crate = 1 OR o.pickup_self_harvest = 1');
  });

  it('punkt + km → warunek dystansu z :km', () => {
    const r = buildFilterWhere({ ...base, point: { lat: 50, lng: 19 }, km: 25 });
    expect(r.sql).toContain('<= :km');
    expect(r.params.km).toBe(25);
  });
});

describe('buildOrderBy', () => {
  it('newest → po published_at malejąco', () => {
    expect(buildOrderBy('newest')).toBe('ORDER BY o.published_at DESC, o.id DESC');
  });
  it('cheapest → po cenie rosnąco', () => {
    expect(buildOrderBy('cheapest')).toContain('ASC, o.id ASC');
  });
  it('nearest → po dystansie rosnąco', () => {
    expect(buildOrderBy('nearest')).toContain('ASC, o.id ASC');
  });
});

describe('offerCursorWhere', () => {
  it('brak kursora → pusto', () => {
    expect(offerCursorWhere('newest', null)).toEqual({ sql: '', params: {} });
  });
  it('newest → keyset po published_at malejąco (Date)', () => {
    const r = offerCursorWhere('newest', { value: '2026-06-16T07:00:00.000Z', id: 9 });
    expect(r.sql).toContain('o.published_at < :cv');
    expect(r.params.cv).toBeInstanceOf(Date);
    expect(r.params.cid).toBe(9);
  });
  it('cheapest → keyset po cenie rosnąco (liczba)', () => {
    const r = offerCursorWhere('cheapest', { value: '12.5', id: 3 });
    expect(r.sql).toContain('> :cv');
    expect(r.params.cv).toBe(12.5);
  });
});

describe('nextCursorValue', () => {
  it('newest → ISO published_at', () => {
    expect(nextCursorValue('newest', { published_at: '2026-06-16T07:00:00.000Z', sortPrice: 5, sortDist: 1 }))
      .toBe('2026-06-16T07:00:00.000Z');
  });
  it('cheapest → string sortPrice', () => {
    expect(nextCursorValue('cheapest', { published_at: null, sortPrice: 12.5, sortDist: null })).toBe('12.5');
  });
  it('nearest → string sortDist', () => {
    expect(nextCursorValue('nearest', { published_at: null, sortPrice: null, sortDist: 3.2 })).toBe('3.2');
  });
});
```

- [ ] **Step 2: Uruchom — ma FAILować**

Run (z `backend/`): `npm test -- offer_catalog_select`
Expected: FAIL — brak eksportów `buildFilterWhere` itd.

- [ ] **Step 3: Implementuj helpery SQL**

Dopisz do `offer_catalog_select.ts` (po `parseCatalogQuery`):

```ts
/** Cena efektywna do sortu „najtaniej": niższa z dostępnych; brak obu → sentinel na koniec. */
export const SORT_PRICE = `COALESCE(LEAST(COALESCE(o.price_crate, o.price_self_harvest), COALESCE(o.price_self_harvest, o.price_crate)), 999999.99)`;

/** Dystans w km (Haversine). :lat/:lng = punkt odniesienia. LEAST chroni ACOS przed >1. */
export const HAVERSINE_KM = `(6371 * ACOS(LEAST(1, COS(RADIANS(:lat)) * COS(RADIANS(o.lat)) * COS(RADIANS(o.lng) - RADIANS(:lng)) + SIN(RADIANS(:lat)) * SIN(RADIANS(o.lat)))))`;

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

  return { sql: parts.length ? ` AND ${parts.join(' AND ')}` : '', params };
};

/** ORDER BY zależny od sortu. Każdy ma stabilny tie-breaker po o.id. */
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
```

- [ ] **Step 4: Uruchom — ma PRZECHODZIĆ**

Run (z `backend/`): `npm test -- offer_catalog_select`
Expected: PASS (wszystkie bloki).

- [ ] **Step 5: Weryfikacja**

Run (z `backend/`): `npx tsc --noEmit`
Expected: brak błędów. (NIE commituj.)

---

### Task 3: Wiersz, mapowanie i składanie strony

**Files:**
- Modify: `backend/src/query/offers/offer_catalog_select.ts`

> Bez nowego testu jednostkowego: `buildOfferCatalogPage` dociąga zdjęcia z bazy
> (jak `buildReservationPage`), więc nie jest czysty — logika kursora jest już
> pokryta przez `nextCursorValue` (Task 2). Weryfikacja: kompilacja + smoke-test
> trasy w Task 5.

- [ ] **Step 1: Dodaj typ wiersza, DbRow, mapowanie i buildOfferCatalogPage**

Dopisz do `offer_catalog_select.ts`:

```ts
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
  const nextCursor = hasMore && last ? encodeCursor(nextCursorValue(sort, last), last.id) : null;
  return { items, nextCursor };
};
```

- [ ] **Step 2: Weryfikacja**

Run (z `backend/`): `npx tsc --noEmit`
Expected: brak błędów. (NIE commituj.)

---

### Task 4: Przerób list_public_offers na filtrowanie + paginację

**Files:**
- Modify: `backend/src/query/offers/list_public_offers.ts` (zastąp całą zawartość)

- [ ] **Step 1: Zastąp zawartość pliku**

Nadpisz `backend/src/query/offers/list_public_offers.ts`:

```ts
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
            COALESCE(NULLIF(s.farm_name, ''), s.display_name) AS farmName,
            o.published_at,
            ${SORT_PRICE} AS sortPrice,
            ${distSelect}
       FROM offers o
       JOIN categories c ON c.id = o.category_id
       JOIN units u      ON u.id = o.unit_id
       JOIN users s      ON s.id = o.seller_id
      WHERE o.status = 'active'${where.sql}${cur.sql}
      ${buildOrderBy(filters.sort)}
      LIMIT ${lim + 1}`,
    params,
  );

  return buildOfferCatalogPage(rows, lim, filters.sort);
};
```

- [ ] **Step 2: Weryfikacja kompilacji**

Run (z `backend/`): `npx tsc --noEmit`
Expected: błąd w `public_api.ts` (woła `list_public_offers()` bez argumentów) —
to naprawimy w Task 5. Reszta bez błędów. Jeśli są inne błędy w tym pliku — popraw.

---

### Task 5: Endpointy publiczne — filtry w /offers + nowy /geocode

**Files:**
- Modify: `backend/src/routes/public_api.ts` (zastąp całą zawartość)

- [ ] **Step 1: Zastąp zawartość pliku**

Nadpisz `backend/src/routes/public_api.ts`:

```ts
import { Router } from 'express';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { decodeCursor } from '../lib/cursor.js';
import { geocodeAddress } from '../lib/geocode.js';
import { list_public_offers } from '../query/offers/list_public_offers.js';
import { parseCatalogQuery } from '../query/offers/offer_catalog_select.js';
import { list_categories } from '../query/categories/list_categories.js';

// Publiczny katalog ofert — BEZ logowania. Przeglądanie ofert jest dostępne dla każdego
// (klient nie musi mieć konta), więc te trasy nie przechodzą przez requireAuth.
export const publicApi = Router();

/** GET /api/public/offers — aktywne oferty, filtrowane/sortowane/paginowane (strona główna). */
publicApi.get('/offers', async (req, res) => {
  try {
    const filters = parseCatalogQuery(req.query);
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const limit = Number(req.query.limit) || 15;
    res.send(ok('', await list_public_offers(filters, cursor, limit)));
  } catch (error) {
    logger.error('Błąd /public/offers', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/categories — słownik kategorii (do filtrów katalogu). */
publicApi.get('/categories', async (_req, res) => {
  try {
    res.send(ok('', await list_categories()));
  } catch (error) {
    logger.error('Błąd /public/categories', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/public/geocode?q= — PUBLICZNE geokodowanie miejscowości (proxy Nominatim PL).
 *  Reużywa lib/geocode.ts; potrzebne, bo katalog filtruje po odległości też dla anonima. */
publicApi.get('/geocode', async (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (!q || q.length > 200) return res.status(400).json(fail('api.location.geocodeQuery'));
    res.json(ok('', await geocodeAddress(q)));
  } catch (error) {
    logger.error('Błąd /public/geocode', { error });
    res.status(502).json(fail('api.location.geocodeFailed'));
  }
});
```

- [ ] **Step 2: Weryfikacja kompilacji + testów backendu**

Run (z `backend/`): `npx tsc --noEmit && npm test`
Expected: brak błędów typów; testy `offer_catalog_select` PASS.

- [ ] **Step 3: Smoke-test trasy na żywej bazie**

Uruchom backend (`npm run dev`) i sprawdź (drugi terminal):

```bash
curl -s "http://localhost:4000/api/public/offers?limit=2" | head -c 400
curl -s "http://localhost:4000/api/public/offers?sort=cheapest&pickup=crate&limit=2" | head -c 400
curl -s "http://localhost:4000/api/public/offers?lat=50.06&lng=19.94&km=50&sort=nearest&limit=2" | head -c 400
curl -s "http://localhost:4000/api/public/geocode?q=Krak%C3%B3w" | head -c 300
```

Expected: każda odpowiedź to `{"message":"","error":false,"data":{"items":[...],
"nextCursor":...}}` (a geocode → `data` = tablica `{label,lat,lng}`). Brak 500.
Jeśli `nextCursor` nie-null przy `limit=2`, sprawdź doładowanie:

```bash
C=$(curl -s "http://localhost:4000/api/public/offers?limit=2" | python3 -c "import sys,json;print(json.load(sys.stdin)['data']['nextCursor'])")
curl -s "http://localhost:4000/api/public/offers?limit=2&cursor=$C" | head -c 400
```

Expected: druga strona zwraca KOLEJNE oferty (inne id niż pierwsza). (NIE commituj.)

---

## FAZA B — Front

### Task 6: Przenieś usePaginatedList i LoadMoreButton do wspólnych lokalizacji

**Files:**
- Create: `frontend/src/hooks/usePaginatedList.ts` (przeniesienie)
- Create: `frontend/src/components/LoadMoreButton/LoadMoreButton.tsx` (przeniesienie)
- Create: `frontend/src/components/LoadMoreButton/LoadMoreButton.module.css` (przeniesienie)
- Create: `frontend/src/components/LoadMoreButton/index.ts`
- Delete: `frontend/src/pages/Account/shared/usePaginatedList.ts`,
  `LoadMoreButton.tsx`, `LoadMoreButton.module.css`
- Modify (importy): `useReservations.ts`, `useReviews.ts`,
  `AccountStatsContext.tsx`, `ReservationStatusSelect.tsx`, `ReviewsPage.tsx`,
  `ReservationsPage.tsx`

- [ ] **Step 1: Przenieś pliki (zachowując treść)**

Run (z `frontend/`):

```bash
mkdir -p src/hooks src/components/LoadMoreButton
git mv src/pages/Account/shared/usePaginatedList.ts src/hooks/usePaginatedList.ts
git mv src/pages/Account/shared/LoadMoreButton.tsx src/components/LoadMoreButton/LoadMoreButton.tsx
git mv src/pages/Account/shared/LoadMoreButton.module.css src/components/LoadMoreButton/LoadMoreButton.module.css
```

> Jeśli `git mv` niedostępne, przenieś ręcznie (utwórz nowe, usuń stare).

- [ ] **Step 2: Popraw import typu w przeniesionym usePaginatedList**

W `src/hooks/usePaginatedList.ts` import `Page` zmień ze ścieżki względnej panelu
na poprawną z nowej lokalizacji:

```ts
import type { Page } from '../types/models';
```

(poprzednio było `'../../../types/models'`). Import `ApiError` z `'../api/client'`,
a `useTranslation` bez zmian.

- [ ] **Step 3: Dodaj barrel index dla przycisku**

Utwórz `src/components/LoadMoreButton/index.ts`:

```ts
export { LoadMoreButton } from './LoadMoreButton';
```

- [ ] **Step 4: Zaktualizuj importy w plikach panelu**

Zamień ścieżki importu (stare → nowe) w każdym pliku:

- `src/pages/Account/reservations/useReservations.ts`,
  `src/pages/Account/reviews/useReviews.ts`,
  `src/pages/Account/AccountStatsContext.tsx`,
  `src/pages/Account/reservations/ReservationStatusSelect.tsx`:
  `from '../shared/usePaginatedList'` lub `'./usePaginatedList'` → `from '../../../hooks/usePaginatedList'`
  (dostosuj liczbę `../` do głębokości pliku — wszystkie te pliki są na poziomie
  `src/pages/Account/<sub>/`, więc `../../../hooks/usePaginatedList`; dla
  `AccountStatsContext.tsx` na poziomie `src/pages/Account/` → `../../hooks/usePaginatedList`).
- `src/pages/Account/reviews/ReviewsPage.tsx`,
  `src/pages/Account/reservations/ReservationsPage.tsx`:
  import `LoadMoreButton` z `'../shared/LoadMoreButton'` → `'../../../components/LoadMoreButton'`.

- [ ] **Step 5: Weryfikacja**

Run (z `frontend/`): `npx tsc -b && npx eslint src`
Expected: brak błędów (wszystkie importy rozwiązane). (NIE commituj.)

---

### Task 7: locale — usuń topRated, dodaj klucze filtrów

**Files:**
- Modify: `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: Usuń opcję sortu „topRated"**

W bloku `browse.results.sort` usuń linię:

```ts
        topRated: "Najlepiej oceniane",
```

- [ ] **Step 2: Dodaj klucze filtrów/paginacji**

W bloku `browse.filters` dodaj (obok `clear`/`open`):

```ts
      apply: "Filtruj",
```

W bloku `browse.filters.distance` dodaj po `options`:

```ts
        needLocation: "Podaj miejscowość, aby filtrować po odległości",
```

W bloku `browse.hero` dodaj:

```ts
      useMyLocation: "Użyj mojej lokalizacji",
```

W bloku `browse` (na poziomie `loading`/`error`/`empty`) dodaj:

```ts
    emptyFiltered: "Brak ofert dla wybranych filtrów — poluzuj kryteria.",
    loadMore: "Pokaż więcej",
```

- [ ] **Step 3: Weryfikacja**

Run (z `frontend/`): `npx tsc -b`
Expected: błędy w `OffersFilters.tsx`/`OffersPage.tsx` o brakującym `topRated`
(używanym w JSX) — naprawimy w kolejnych zadaniach. Sam `locale.ts` bez błędu.

---

### Task 8: catalogParams + API ofert (filtry, paginacja, geocode)

**Files:**
- Create: `frontend/src/pages/Offers/catalogParams.ts`
- Modify: `frontend/src/api/offers.ts`

- [ ] **Step 1: Utwórz czysty moduł parametrów**

Utwórz `frontend/src/pages/Offers/catalogParams.ts`:

```ts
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
  const km = point && [5, 25, 50, 100].includes(kmRaw) ? kmRaw : null;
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
```

- [ ] **Step 2: Zmień getPublicOffers + dodaj geocodePublic**

W `frontend/src/api/offers.ts`:

Zmień import typów (dodaj `Page`) i `PublicOffer` zostaje:

```ts
import type {
  Category,
  Unit,
  OfferListItem,
  OfferInput,
  OfferDetail,
  PublicOffer,
  Page,
} from '../types/models';
import type { GeocodeResult } from './location';
import type { AppliedFilters } from '../pages/Offers/catalogParams';
import { buildOffersQuery } from '../pages/Offers/catalogParams';
```

Zastąp `getPublicOffers` i dodaj geocode (obok `getPublicCategories`):

```ts
/** Publiczny katalog ofert (strona główna) — filtrowany/sortowany/paginowany kursorem. */
export const getPublicOffers = (filters: AppliedFilters, cursor?: string) =>
  apiGet<Page<PublicOffer>>(`/api/public/offers${buildOffersQuery(filters, cursor)}`);

/** Publiczne geokodowanie miejscowości (bez logowania) — do filtra odległości. */
export const geocodePublic = (q: string) =>
  apiGet<GeocodeResult[]>(`/api/public/geocode?q=${encodeURIComponent(q)}`);
```

- [ ] **Step 3: Weryfikacja**

Run (z `frontend/`): `npx tsc -b`
Expected: błędy zostają tylko w `useOffers.ts`/`OffersPage.tsx`/`OffersFilters.tsx`
(stare użycie API/`topRated`) — naprawimy w Task 9–11. `catalogParams.ts` i
`api/offers.ts` bez błędów.

---

### Task 9: useGeoPoint + useCatalog (logika katalogu)

**Files:**
- Create: `frontend/src/pages/Offers/useGeoPoint.ts`
- Create: `frontend/src/pages/Offers/useCatalog.ts`
- Delete: `frontend/src/pages/Offers/useOffers.ts` (zastąpiony przez useCatalog)

- [ ] **Step 1: useCatalog — applied z URL + paginacja**

Utwórz `frontend/src/pages/Offers/useCatalog.ts`:

```ts
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { getPublicOffers } from '../../api/offers';
import type { PublicOffer } from '../../types/models';
import { parseSearchParams, type AppliedFilters } from './catalogParams';

// Hook = logika publicznego katalogu. `applied` (z URL) napędza `fetchPage`;
// zmiana URL ⇒ nowy fetchPage ⇒ usePaginatedList przeładowuje stronę 1.
export const useCatalog = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const applied = useMemo(() => parseSearchParams(searchParams), [searchParams]);

  // Klucz applied jako string → stabilna zależność useCallback (reload tylko przy realnej zmianie).
  const key = searchParams.toString();
  const fetchPage = useCallback(
    (cursor?: string) => getPublicOffers(applied, cursor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  const list = usePaginatedList<PublicOffer>(fetchPage);

  /** Nadpisuje wybrane parametry w URL (zatwierdzenie filtrów / zmiana sortu / punkt). */
  const apply = useCallback(
    (next: Partial<Record<string, string | null>>) => {
      setSearchParams((prev) => {
        const sp = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(next)) {
          if (v === null || v === '') sp.delete(k);
          else sp.set(k, v);
        }
        return sp;
      });
    },
    [setSearchParams],
  );

  return { applied, ...list, apply };
};

export type { AppliedFilters };
```

- [ ] **Step 2: useGeoPoint — geokod / GPS / prefill**

Utwórz `frontend/src/pages/Offers/useGeoPoint.ts`:

```ts
import { useEffect, useRef, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { geocodePublic } from '../../api/offers';
import { getLocation } from '../../api/location';
import { useAuth } from '../../core/auth/auth';
import type { AppliedFilters } from './catalogParams';

type Apply = (next: Partial<Record<string, string | null>>) => void;

// Zarządza PUNKTEM ODNIESIENIA filtra odległości. Zapisuje lat/lng/loc do URL przez `apply`.
export const useGeoPoint = (applied: AppliedFilters, apply: Apply) => {
  const { t } = useTranslation();
  const { status } = useAuth();
  const [resolving, setResolving] = useState(false);
  const prefilled = useRef(false);

  // Prefill zapisanej lokalizacji zalogowanego — tylko gdy w URL nie ma jeszcze punktu.
  useEffect(() => {
    if (prefilled.current || applied.point || status !== 'authenticated') return;
    prefilled.current = true;
    void (async () => {
      try {
        const loc = await getLocation();
        if (loc.lat !== null && loc.lng !== null) {
          apply({ lat: String(loc.lat), lng: String(loc.lng), loc: loc.address ?? '' });
        }
      } catch {
        /* brak lokalizacji = brak prefilla, nie przeszkadza w przeglądaniu */
      }
    })();
  }, [applied.point, status, apply]);

  /** Geokoduje wpisaną miejscowość i ustawia punkt (pierwszy wynik). */
  const setFromQuery = async (query: string) => {
    const q = query.trim();
    if (!q) {
      apply({ lat: null, lng: null, loc: null });
      return;
    }
    setResolving(true);
    try {
      const results = await geocodePublic(q);
      const best = results[0];
      if (!best) {
        notifications.show({ color: 'red', message: t('browse.hero.locationNotFound') });
        return;
      }
      apply({ lat: String(best.lat), lng: String(best.lng), loc: q });
    } catch {
      notifications.show({ color: 'red', message: t('browse.hero.geocodeFailed') });
    } finally {
      setResolving(false);
    }
  };

  /** Punkt z przeglądarki (GPS). */
  const setFromGps = () => {
    if (!('geolocation' in navigator)) return;
    setResolving(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        apply({
          lat: String(pos.coords.latitude),
          lng: String(pos.coords.longitude),
          loc: t('browse.hero.myLocationLabel'),
        });
        setResolving(false);
      },
      () => {
        notifications.show({ color: 'red', message: t('browse.hero.gpsFailed') });
        setResolving(false);
      },
    );
  };

  return { resolving, setFromQuery, setFromGps };
};
```

- [ ] **Step 3: Dodaj brakujące klucze i18n użyte wyżej**

W `frontend/src/core/locale/locale.ts`, w bloku `browse.hero`, dodaj:

```ts
      myLocationLabel: "Twoja lokalizacja",
      locationNotFound: "Nie znaleziono takiej miejscowości.",
      geocodeFailed: "Nie udało się ustalić lokalizacji. Spróbuj ponownie.",
      gpsFailed: "Nie udało się pobrać Twojej lokalizacji.",
```

- [ ] **Step 4: Usuń stary useOffers**

Run (z `frontend/`): `git rm src/pages/Offers/useOffers.ts`
(lub usuń plik ręcznie). Uwaga: `OffersPage.tsx` jeszcze go importuje — naprawimy
w Task 11.

- [ ] **Step 5: Weryfikacja częściowa**

Run (z `frontend/`): `npx tsc -b`
Expected: błędy tylko w `OffersPage.tsx`/`OffersFilters.tsx` (Task 10–11).
`useCatalog.ts` i `useGeoPoint.ts` bez błędów.

> **Uwaga dot. kategorii do panelu:** lista kategorii (`getPublicCategories`)
> jest potrzebna w panelu filtrów. Pobierz ją w `OffersPage` osobnym, prostym
> hookiem/efektem (jak dotąd w `useOffers`) — patrz Task 11, Step 1.

---

### Task 10: OffersFilters — stan roboczy + przycisk „Filtruj"

**Files:**
- Modify: `frontend/src/pages/Offers/OffersFilters.tsx` (zastąp całą zawartość)

- [ ] **Step 1: Zastąp komponent wersją na stanie roboczym (pending)**

Nadpisz `frontend/src/pages/Offers/OffersFilters.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Center, Loader } from '@mantine/core';
import type { Category } from '../../types/models';
import { ICON_CRATE, ICON_SELF } from '../../components/pickupIcons';
import type { AppliedFilters } from './catalogParams';
import classes from './OffersPage.module.css';

const DISTANCES = [5, 25, 50, 100] as const;

interface PendingState {
  cats: string[];
  pickupCrate: boolean;
  pickupSelfHarvest: boolean;
  km: number | null;
}

const fromApplied = (a: AppliedFilters): PendingState => ({
  cats: a.cats,
  pickupCrate: a.pickupCrate,
  pickupSelfHarvest: a.pickupSelfHarvest,
  km: a.km,
});

const hasAny = (p: PendingState): boolean =>
  p.cats.length > 0 || p.pickupCrate || p.pickupSelfHarvest || p.km !== null;

/**
 * Panel filtrów katalogu. Trzyma LOKALNY stan roboczy (pending) — przełączanie kontrolek
 * nie dotyka URL ani nie odpala zapytań. „Filtruj" zatwierdza pending do URL (przez `onApply`).
 * Segment odległości aktywny tylko gdy jest punkt (`hasPoint`). Reużywany w sidebarze i szufladzie.
 */
export const OffersFilters = ({
  categories,
  applied,
  hasPoint,
  loading = false,
  bare = false,
  onApply,
  onClear,
}: {
  categories: Category[];
  applied: AppliedFilters;
  hasPoint: boolean;
  loading?: boolean;
  bare?: boolean;
  onApply: (p: PendingState) => void;
  onClear: () => void;
}) => {
  const { t } = useTranslation();
  const [pending, setPending] = useState<PendingState>(() => fromApplied(applied));

  // Po zatwierdzeniu (zmiana `applied` z URL) zsynchronizuj kontrolki z zastosowanym stanem.
  useEffect(() => {
    setPending(fromApplied(applied));
  }, [applied]);

  const toggleCat = (slug: string) =>
    setPending((p) => ({
      ...p,
      cats: p.cats.includes(slug) ? p.cats.filter((s) => s !== slug) : [...p.cats, slug],
    }));

  return (
    <div className={`${classes.filters} ${bare ? classes.filtersBare : ''}`}>
      {!bare && (
        <div className={classes.filtersHead}>
          <h2>{t('browse.filters.title')}</h2>
          <button type="button" className={classes.filtersClear} onClick={onClear}>
            {t('browse.filters.clear')}
          </button>
        </div>
      )}

      {/* Sposób odbioru */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('browse.filters.pickup.label')}</h3>
        <label className={classes.fcheck}>
          <input
            type="checkbox"
            checked={pending.pickupCrate}
            onChange={(e) => setPending((p) => ({ ...p, pickupCrate: e.currentTarget.checked }))}
          />
          <span>
            {ICON_CRATE} {t('browse.filters.pickup.crate')}
          </span>
        </label>
        <label className={classes.fcheck}>
          <input
            type="checkbox"
            checked={pending.pickupSelfHarvest}
            onChange={(e) =>
              setPending((p) => ({ ...p, pickupSelfHarvest: e.currentTarget.checked }))
            }
          />
          <span>
            {ICON_SELF} {t('browse.filters.pickup.selfHarvest')}
          </span>
        </label>
      </div>

      {/* Kategorie */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('browse.filters.categories.label')}</h3>
        {loading ? (
          <Center py="sm">
            <Loader color="forest" size="sm" />
          </Center>
        ) : (
          categories.map((c) => (
            <label key={c.id} className={classes.fcheck}>
              <input
                type="checkbox"
                checked={pending.cats.includes(c.slug)}
                onChange={() => toggleCat(c.slug)}
              />
              <span>
                {c.icon} {c.name}
              </span>
            </label>
          ))
        )}
      </div>

      {/* Odległość — aktywna tylko z punktem odniesienia */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('browse.filters.distance.label')}</h3>
        {hasPoint ? (
          <div className={classes.seg}>
            {DISTANCES.map((d) => (
              <button
                key={d}
                type="button"
                className={`${classes.segOpt} ${pending.km === d ? classes.segOptActive : ''}`}
                onClick={() => setPending((p) => ({ ...p, km: p.km === d ? null : d }))}
              >
                {t(`browse.filters.distance.options.${d}` as never)}
              </button>
            ))}
          </div>
        ) : (
          <p className={classes.distanceHint}>{t('browse.filters.distance.needLocation')}</p>
        )}
      </div>

      <Button
        fullWidth
        color="forest"
        radius="md"
        mt="sm"
        disabled={!hasAny(pending)}
        onClick={() => onApply(pending)}
      >
        {t('browse.filters.apply')}
      </Button>
    </div>
  );
};

export type { PendingState };
```

- [ ] **Step 2: Dodaj styl podpowiedzi odległości**

W `frontend/src/pages/Offers/OffersPage.module.css` dodaj:

```css
.distanceHint {
  font-size: 13px;
  color: #8a8170;
  line-height: 1.4;
  margin: 0;
}
```

- [ ] **Step 3: Weryfikacja częściowa**

Run (z `frontend/`): `npx tsc -b`
Expected: błędy tylko w `OffersPage.tsx` (Task 11). `OffersFilters.tsx` bez błędów.

---

### Task 11: OffersPage — hero, sort, paginacja, stany

**Files:**
- Modify: `frontend/src/pages/Offers/OffersPage.tsx` (zastąp całą zawartość)

- [ ] **Step 1: Zastąp widok strony**

Nadpisz `frontend/src/pages/Offers/OffersPage.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, Button, Center, Drawer, Loader } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { MapPin, SlidersHorizontal } from 'lucide-react';
import { useCatalog } from './useCatalog';
import { useGeoPoint } from './useGeoPoint';
import { useReserve } from './useReserve';
import { OffersFilters, type PendingState } from './OffersFilters';
import { ReserveModal } from './ReserveModal';
import { OfferCard } from '../../components/OfferCard';
import { LoadMoreButton } from '../../components/LoadMoreButton';
import { getPublicCategories } from '../../api/offers';
import type { Category } from '../../types/models';
import classes from './OffersPage.module.css';

// Widok publicznego katalogu (strona główna) — tylko prezentacja. Logika w hookach:
// useCatalog (lista + URL), useGeoPoint (punkt odniesienia), useReserve (rezerwacja).
export const OffersPage = () => {
  const { t } = useTranslation();
  const { applied, items, loading, loadingMore, hasMore, loadMore, apply } = useCatalog();
  const geo = useGeoPoint(applied, apply);
  const reserve = useReserve();
  const [drawerOpen, drawer] = useDisclosure(false);

  // Kategorie do panelu filtrów (osobne, niepaginowane zapytanie).
  const [categories, setCategories] = useState<Category[]>([]);
  const [catsLoading, setCatsLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const cats = await getPublicCategories();
        if (!cancelled) setCategories(cats);
      } finally {
        if (!cancelled) setCatsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Lokalne pole hero (q + miejscowość) — zatwierdzane przyciskiem „Szukaj".
  const [q, setQ] = useState(applied.q);
  const [loc, setLoc] = useState(applied.loc);
  useEffect(() => setQ(applied.q), [applied.q]);
  useEffect(() => setLoc(applied.loc), [applied.loc]);

  const submitHero = (e: React.FormEvent) => {
    e.preventDefault();
    apply({ q: q.trim() || null });
    void geo.setFromQuery(loc);
  };

  const applyFilters = (p: PendingState) => {
    apply({
      cat: p.cats.length ? p.cats.join(',') : null,
      pickup:
        [p.pickupCrate && 'crate', p.pickupSelfHarvest && 'self'].filter(Boolean).join(',') || null,
      km: p.km ? String(p.km) : null,
    });
    drawer.close();
  };

  const clearFilters = () => apply({ cat: null, pickup: null, km: null });

  const sortOptions = ['nearest', 'cheapest', 'newest'] as const;

  return (
    <>
      {/* HERO + wyszukiwarka */}
      <section className={classes.hero}>
        <span className={classes.blob} aria-hidden />
        <div className={classes.heroInner}>
          <p className={classes.eyebrow}>{t('browse.hero.eyebrow')}</p>
          <h1 className={classes.title}>
            <Trans i18nKey="browse.hero.titleHtml" components={{ em: <em /> }} />
          </h1>

          <form className={classes.searchbar} onSubmit={submitHero}>
            <div className={classes.searchField}>
              <span className={classes.ico}>🔍</span>
              <input
                type="text"
                placeholder={t('browse.hero.searchPlaceholder')}
                value={q}
                onChange={(e) => setQ(e.currentTarget.value)}
              />
            </div>
            <div className={classes.searchSep} />
            <div className={`${classes.searchField} ${classes.searchFieldLoc}`}>
              <span className={classes.ico}>📍</span>
              <input
                type="text"
                placeholder={t('browse.hero.locationPlaceholder')}
                value={loc}
                onChange={(e) => setLoc(e.currentTarget.value)}
              />
            </div>
            <Button type="submit" color="tomato" radius="xl" className={classes.searchBtn} loading={geo.resolving}>
              {t('browse.hero.searchCta')}
            </Button>
          </form>

          <button type="button" className={classes.gpsBtn} onClick={geo.setFromGps}>
            <MapPin size={14} /> {t('browse.hero.useMyLocation')}
          </button>
        </div>
      </section>

      {/* Filtry + wyniki */}
      <div className={classes.browse}>
        <aside className={classes.aside}>
          <OffersFilters
            categories={categories}
            applied={applied}
            hasPoint={applied.point !== null}
            loading={catsLoading}
            onApply={applyFilters}
            onClear={clearFilters}
          />
        </aside>

        <section>
          <div className={classes.resultsBar}>
            <p className={classes.resultsCount}>
              <strong>{items.length}</strong> {t('browse.results.countSuffix')}
            </p>
            <div className={classes.resultsTools}>
              <button type="button" className={classes.filtersOpenBtn} onClick={drawer.open}>
                <SlidersHorizontal size={16} />
                {t('browse.filters.open')}
              </button>
              <select
                className={classes.select}
                value={applied.sort}
                onChange={(e) => apply({ sort: e.currentTarget.value === 'newest' ? null : e.currentTarget.value })}
              >
                {sortOptions.map((s) => (
                  <option key={s} value={s} disabled={s === 'nearest' && applied.point === null}>
                    {t(`browse.results.sort.${s}` as never)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading && (
            <Center py="xl">
              <Loader color="forest" />
            </Center>
          )}

          {!loading && items.length === 0 && (
            <Alert color="honey" variant="light">
              {t('browse.emptyFiltered')}
            </Alert>
          )}

          {!loading && items.length > 0 && (
            <div className={classes.cards}>
              {items.map((offer) => (
                <OfferCard
                  key={offer.id}
                  to={`/oferta/${offer.id}`}
                  onReserve={() => reserve.open(offer)}
                  data={{
                    title: offer.title,
                    categoryIcon: offer.categoryIcon,
                    categoryName: offer.categoryName,
                    unitName: offer.unitName,
                    pickupCrate: offer.pickupCrate,
                    priceCrate: offer.priceCrate,
                    pickupSelfHarvest: offer.pickupSelfHarvest,
                    priceSelfHarvest: offer.priceSelfHarvest,
                    farmName: offer.farmName,
                    photos: offer.photos,
                    description: offer.description,
                  }}
                />
              ))}
            </div>
          )}

          <LoadMoreButton
            hasMore={hasMore}
            loading={loadingMore}
            onClick={loadMore}
            label={t('browse.loadMore')}
          />
        </section>
      </div>

      {/* Szuflada filtrów na mobile */}
      <Drawer
        opened={drawerOpen}
        onClose={drawer.close}
        position="right"
        size="280px"
        title={t('browse.filters.title')}
        radius={0}
      >
        <OffersFilters
          categories={categories}
          applied={applied}
          hasPoint={applied.point !== null}
          loading={catsLoading}
          bare
          onApply={applyFilters}
          onClear={clearFilters}
        />
      </Drawer>

      <ReserveModal
        offer={reserve.offer}
        methods={reserve.methods}
        crate={reserve.crate}
        self={reserve.self}
        canSubmit={reserve.canSubmit}
        submitting={reserve.submitting}
        onClose={reserve.close}
        onSubmit={() => void reserve.submit()}
      />
    </>
  );
};
```

- [ ] **Step 2: Dodaj style hero (przycisk GPS)**

W `frontend/src/pages/Offers/OffersPage.module.css` dodaj:

```css
.gpsBtn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  background: none;
  border: none;
  cursor: pointer;
  color: #d9482b;
  font-size: 13px;
  font-weight: 600;
}
.gpsBtn:hover {
  text-decoration: underline;
}
```

- [ ] **Step 3: Weryfikacja końcowa frontu**

Run (z `frontend/`): `npx tsc -b && npx eslint src && npx vite build`
Expected: kompilacja, lint i build bez błędów. (NIE commituj.)

---

### Task 12: Weryfikacja end-to-end (autor w przeglądarce)

> Zgodnie z notatką projektu Playwright/przeglądarkę uruchamia **autor**. To
> lista kontrolna do ręcznego sprawdzenia po wdrożeniu Task 1–11.

**Files:** brak (weryfikacja ręczna).

- [ ] **Step 1: Uruchom backend (`npm run dev` w `backend/`) i front (`npm run dev` w `frontend/`).**
- [ ] **Step 2:** Strona główna ładuje pierwszą stronę ofert; „Pokaż więcej" dokłada
  kolejne (animacja jak przy rezerwacjach).
- [ ] **Step 3:** Zaznacz „owoce" + „gotowe do odbioru", kliknij „Filtruj" → URL
  dostaje `?cat=...&pickup=crate`, lista się zawęża; „Filtruj" nieaktywny dopóki
  nic nie zaznaczone.
- [ ] **Step 4:** Wpisz miejscowość w hero, „Szukaj" → URL dostaje `lat/lng/loc`,
  segment odległości staje się aktywny; wybierz 25 km, „Filtruj" → wyniki w promieniu.
- [ ] **Step 5:** Zmień sort na „Najtaniej"/„Najbliżej" → lista przeładowuje się od
  razu (bez „Filtruj"); „Najbliżej" zablokowane bez punktu.
- [ ] **Step 6:** Skopiuj URL z filtrami, otwórz w nowej karcie (anonim) → ten sam
  widok, strona 1.
- [ ] **Step 7:** Ustaw filtry dające 0 wyników → komunikat „Brak ofert dla
  wybranych filtrów…".

---

## Self-review (autor planu)

- **Pokrycie spec:** kontrakt API (Task 5) ✓; filtry/zazębianie (Task 2/4) ✓;
  odległość+haversine (Task 2/4) ✓; kursor zależny od sortu (Task 2) ✓; geocode
  publiczny (Task 5) ✓; model „Filtruj"/pending + disabled (Task 10) ✓; sort
  natychmiast + drop topRated (Task 7/11) ✓; URL/współdzielenie (Task 8/9/11) ✓;
  LoadMoreButton wspólny (Task 6/11) ✓; pusty-po-filtrach + liczniki (Task 11) ✓;
  i18n (Task 7/9) ✓; testy keyset/haversine/parse (Task 1/2) ✓.
- **Placeholdery:** brak; jedyny „pseudo-kod" (`require` w Task 11 Step 1) jest
  jawnie oznaczony jako anty-wzorzec do zastąpienia statycznym importem w Step 2.
- **Spójność typów:** `AppliedFilters`/`CatalogFilters`/`CatalogSort`,
  `PublicOfferRow`, `Page<T>`, `PendingState` zdefiniowane raz i używane spójnie.
- **Poza zakresem (spec):** sort „Najlepiej oceniane", reverse-geocoding GPS,
  bounding-box do haversine (opcjonalna optymalizacja) — świadomie pominięte.
