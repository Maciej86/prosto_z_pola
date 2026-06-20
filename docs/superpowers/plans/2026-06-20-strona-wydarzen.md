# Publiczna strona wydarzeń `/wydarzenia` — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zbudować publiczny katalog wydarzeń `/wydarzenia` (wszyscy rolnicy) z wyszukiwarką, filtrem statusu, zakresem dat (+ presety) i odległością — powielając wzorzec katalogu ofert; podpiąć wyszukiwarkę na stronie gospodarstwa pod zakładkę Wydarzenia.

**Architecture:** Backend dostaje nowy endpoint `GET /api/public/events` + zapytanie listujące widoczne wydarzenia z całej platformy (filtry: fraza/status/data/odległość, paginacja kursorowa po `SORT_KEY`). Frontend dostaje stronę `/wydarzenia` zbudowaną z tych samych klocków co `/oferty` (hero, siatka CSS, geolokalizacja, paginacja). Karta wydarzenia przenosi się do wspólnego komponentu `components/EventCard`.

**Tech Stack:** Backend: Express + mysql2 (surowy SQL, named placeholders) + TypeScript + Vitest. Frontend: React + Vite + Mantine 9 (`@mantine/dates`) + react-router + i18next + dayjs + Vitest.

**Spec:** `docs/superpowers/specs/2026-06-20-strona-wydarzen-design.md`

## Global Constraints

- **Git:** Claude NIE uruchamia `git commit` ani `git push` — commituje autor ręcznie po review (`CLAUDE.md`). Każde zadanie kończy się **weryfikacją + checkpointem do akceptacji autora**, nie commitem.
- **Funkcje strzałkowe** zawsze (`const fn = () => {}`), backend i frontend.
- **Pliki testowe** w katalogach `__test/` współlokowanych obok kodu (`*.test.ts`).
- **i18n obowiązkowy** — żadnych tekstów na sztywno w JSX. Słownik: `frontend/src/core/locale/locale.ts`. Każdy moduł ma klucz główny; moduł wydarzeń = `events.*` (publiczny) i `account.events.*` (panel, już istnieje).
- **Modale** (jeśli dojdą) — wspólny `forestModalHeaderStyles`. (W tym zadaniu modali nie dodajemy.)
- **Widok vs logika** — komponent renderuje, logika w hookach (`useXxx`).
- **Weryfikacja frontu:** `npx tsc -b` (NIE `tsc --noEmit`), `npm run lint`, `npm test`, `npm run build` w `frontend/`.
- **Weryfikacja backendu:** `npm test`, `npm run build` w `backend/`.
- **Lokalizacja wydarzenia = lokalizacja organizatora** (`users.loc_lat/loc_lng`) — wydarzenia nie mają własnych współrzędnych.
- **Status liczony z dat** (brak kolumny status): start = `TIMESTAMP(event_date, time_from|00:00:00)`, koniec = `TIMESTAMP(event_date, time_to|23:59:59)`.

---

## Mapa plików

**Backend (tworzone/modyfikowane):**
- Modify: `backend/src/query/events/event_select.ts` — dodać `EventStatus`, `SORT_KEY`, `eventStatusesWhere`, `eventSortKeyCursorWhere` (współdzielone).
- Modify: `backend/src/query/events/list_public_farmer_events.ts` — używać współdzielonego `SORT_KEY`/kursora.
- Create: `backend/src/query/events/event_catalog_select.ts` — parser query + builder WHERE + Haversine.
- Create: `backend/src/query/events/list_public_events.ts` — zapytanie listujące katalog.
- Modify: `backend/src/routes/public_api.ts` — trasa `GET /api/public/events`.
- Create/Modify: testy w `backend/src/query/events/__test/`.

**Frontend (tworzone/modyfikowane):**
- Modify: `frontend/src/api/events.ts` — `getPublicEvents`.
- Create: `frontend/src/pages/Events/eventCatalogParams.ts` — URL ↔ filtry.
- Create: `frontend/src/pages/Events/eventFilterDraft.ts` — bufor panelu.
- Create: `frontend/src/pages/Events/eventDatePresets.ts` — presety dat.
- Create: `frontend/src/pages/Events/useEventCatalog.ts` — logika katalogu.
- Create: `frontend/src/pages/Events/EventsFilters.tsx` — panel filtrów.
- Rewrite: `frontend/src/pages/Events/EventsPage.tsx` — widok.
- Modify: `frontend/src/pages/Offers/useGeoPoint.ts` — uogólnienie typu (reużycie w wydarzeniach).
- Modify: `frontend/src/pages/Offers/HeroSearchBar.tsx` — opcjonalne placeholdery.
- Create: `frontend/src/components/EventCard/EventCard.tsx` — wspólna karta (przeniesienie z `FarmerEventCard`).
- Delete: `frontend/src/pages/Farmer/FarmerEventCard.tsx`.
- Modify: `frontend/src/pages/Farmer/FarmerPage.tsx` — import `EventCard`.
- Modify: `frontend/src/pages/Farmer/useFarmerSearch.ts` + `FarmerPage.tsx` — wyszukiwarka respektuje zakładkę.
- Modify: `frontend/src/core/locale/locale.ts` — klucze `events.*`.
- Create: testy w `frontend/src/pages/Events/__test/`.

---

## Task 1: Backend — współdzielone helpery SQL wydarzeń

**Files:**
- Modify: `backend/src/query/events/event_select.ts`
- Modify: `backend/src/query/events/list_public_farmer_events.ts`
- Test: `backend/src/query/events/__test/event_select.test.ts`

**Interfaces:**
- Produces: `EventStatus = 'ongoing'|'upcoming'|'ended'`; `SORT_KEY: string`; `eventStatusesWhere(statuses: EventStatus[]): string`; `eventSortKeyCursorWhere(cursor: Cursor | null): { sql: string; params: Record<string, unknown> }`.

- [ ] **Step 1: Test dla `eventStatusesWhere` i `eventSortKeyCursorWhere`**

Dopisz do `backend/src/query/events/__test/event_select.test.ts` (zachowaj istniejące testy `mapEventRow`):

```ts
import { describe, expect, it } from 'vitest';
import {
  mapEventRow,
  eventStatusesWhere,
  eventSortKeyCursorWhere,
  type EventDbRow,
} from '../event_select';

// ...istniejący blok describe('mapEventRow', ...) zostaje bez zmian...

describe('eventStatusesWhere', () => {
  it('pusty zestaw = brak filtra', () => {
    expect(eventStatusesWhere([])).toBe('');
  });

  it('pełny zestaw (3 statusy) = brak filtra', () => {
    expect(eventStatusesWhere(['ongoing', 'upcoming', 'ended'])).toBe('');
  });

  it('pojedynczy status → jeden warunek w nawiasie', () => {
    const sql = eventStatusesWhere(['ended']);
    expect(sql.startsWith(' AND (')).toBe(true);
    expect(sql).toContain('NOW() >');
    expect(sql).not.toContain(' OR ');
  });

  it('dwa statusy → warunki połączone OR', () => {
    const sql = eventStatusesWhere(['ongoing', 'upcoming']);
    expect(sql).toContain(' OR ');
    expect(sql.startsWith(' AND (')).toBe(true);
  });
});

describe('eventSortKeyCursorWhere', () => {
  it('brak kursora = pusto', () => {
    expect(eventSortKeyCursorWhere(null)).toEqual({ sql: '', params: {} });
  });

  it('kursor → warunek keyset z parametrami cv/cid', () => {
    const r = eventSortKeyCursorWhere({ value: '2026-09-10', id: 7 });
    expect(r.sql).toContain(':cv');
    expect(r.sql).toContain(':cid');
    expect(r.params).toEqual({ cv: '2026-09-10', cid: 7 });
  });
});
```

- [ ] **Step 2: Uruchom test — ma się wywalić**

Run: `cd backend && npm test -- event_select`
Expected: FAIL — `eventStatusesWhere`/`eventSortKeyCursorWhere` nie istnieją (import error).

- [ ] **Step 3: Dodaj helpery do `event_select.ts`**

W `backend/src/query/events/event_select.ts` dodaj `EventStatus`, `SORT_KEY`, `eventStatusesWhere`, `eventSortKeyCursorWhere`. `START`/`END` już są zdefiniowane w pliku (linie ~57-58) — reużyj ich. Wstaw poniżej istniejącej `eventStatusWhere` (zachowaj ją — używa jej lista „Biorę udział"):

```ts
/** Statusy katalogu wydarzeń (checkboxy filtra publicznej listy). */
export type EventStatus = 'ongoing' | 'upcoming' | 'ended';

/**
 * Klucz sortujący listy: aktualne (trwające/nadchodzące) rosnąco po dacie, zakończone
 * zepchnięte na koniec sztuczną datą '9999-12-31'. Współdzielony przez listę gospodarstwa
 * i katalog publiczny. END = dzień + time_to (lub koniec dnia).
 */
export const SORT_KEY = `CASE
    WHEN NOW() > ${END} THEN '9999-12-31'
    ELSE DATE_FORMAT(e.event_date, '%Y-%m-%d')
  END`;

/**
 * Fragment WHERE dla WIELU statusów (checkboxy katalogu) — OR po wybranych przedziałach.
 * Pusty zestaw LUB pełny (3) = brak filtra. Wartości z allowlisty (typ EventStatus),
 * wszystko wstrzykiwane to literały SQL — bez danych użytkownika.
 */
export const eventStatusesWhere = (statuses: EventStatus[]): string => {
  const set = new Set(statuses);
  if (set.size === 0 || set.size === 3) return '';
  const conds: string[] = [];
  if (set.has('ongoing')) conds.push(`(NOW() >= ${START} AND NOW() <= ${END})`);
  if (set.has('upcoming')) conds.push(`(NOW() < ${START})`);
  if (set.has('ended')) conds.push(`(NOW() > ${END})`);
  return ` AND (${conds.join(' OR ')})`;
};

/** Keyset kursora dla porządku po SORT_KEY (sortKey ASC, id ASC). */
export const eventSortKeyCursorWhere = (
  cursor: Cursor | null,
): { sql: string; params: Record<string, unknown> } => {
  if (!cursor) return { sql: '', params: {} };
  return {
    sql: ` AND (${SORT_KEY} > :cv OR (${SORT_KEY} = :cv AND e.id > :cid))`,
    params: { cv: cursor.value, cid: cursor.id },
  };
};
```

- [ ] **Step 4: Uruchom test — ma przejść**

Run: `cd backend && npm test -- event_select`
Expected: PASS (wszystkie bloki).

- [ ] **Step 5: Przepnij `list_public_farmer_events.ts` na współdzielony `SORT_KEY`**

Usuń lokalny `SORT_KEY` i inline'owy kursor z `backend/src/query/events/list_public_farmer_events.ts`; użyj wersji z `event_select.js`. Plik po zmianie:

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import {
  mapEventRow,
  clampLimit,
  ATTENDEE_COUNT_SUBQUERY,
  SORT_KEY,
  eventSortKeyCursorWhere,
  type EventDbRow,
  type EventListItem,
} from './event_select.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

interface FarmerEventRow extends EventDbRow {
  sortKey: string; // '9999-12-31' dla zakończonych (na dole), inaczej data zdarzenia
}

/**
 * Publiczne, widoczne wydarzenia danego rolnika (strona /gospodarstwo). Aktualne najpierw
 * (rosnąco po dacie), zakończone na dole. Paginacja kursorowa po (sortKey, id).
 */
export const list_public_farmer_events = async (
  organizerId: number,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<EventListItem>> => {
  const lim = clampLimit(limit);
  const cur = eventSortKeyCursorWhere(cursor);

  const [rows] = await pool.execute<FarmerEventRow[]>(
    `SELECT e.id, e.title, e.description,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS eventDate,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            e.cover_url AS coverUrl,
            (e.hidden_at IS NOT NULL) AS hidden,
            ${ATTENDEE_COUNT_SUBQUERY},
            ${SORT_KEY} AS sortKey
       FROM events e
       JOIN users u ON u.id = e.organizer_id
      WHERE e.organizer_id = :id AND e.hidden_at IS NULL${cur.sql}
      ORDER BY ${SORT_KEY} ASC, e.id ASC
      LIMIT ${lim + 1}`,
    { id: organizerId, ...cur.params },
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(last.sortKey, last.id) : null;
  return { items: kept.map(mapEventRow), nextCursor };
};
```

- [ ] **Step 6: Weryfikacja backendu + checkpoint**

Run: `cd backend && npm test && npm run build`
Expected: testy PASS, build bez błędów TS. Pokaż zmiany autorowi do akceptacji (commit robi autor).

---

## Task 2: Backend — parser query i builder WHERE katalogu wydarzeń

**Files:**
- Create: `backend/src/query/events/event_catalog_select.ts`
- Test: `backend/src/query/events/__test/event_catalog_select.test.ts`

**Interfaces:**
- Consumes: `EventStatus`, `eventStatusesWhere` z `event_select.ts` (Task 1).
- Produces: `EventCatalogFilters`; `parseEventCatalogQuery(query: Record<string, unknown>): EventCatalogFilters`; `buildEventCatalogWhere(f): { sql: string; params: Record<string, unknown> }`; `EVENT_DIST: string`.

- [ ] **Step 1: Test parsera i buildera**

Create `backend/src/query/events/__test/event_catalog_select.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseEventCatalogQuery, buildEventCatalogWhere } from '../event_catalog_select';

describe('parseEventCatalogQuery', () => {
  it('puste query → domyślne statusy [ongoing, upcoming], reszta null', () => {
    const f = parseEventCatalogQuery({});
    expect(f.q).toBeNull();
    expect(f.statuses).toEqual(['ongoing', 'upcoming']);
    expect(f.point).toBeNull();
    expect(f.km).toBeNull();
    expect(f.from).toBeNull();
    expect(f.to).toBeNull();
  });

  it('status z allowlisty, deduplikacja, odrzucenie śmieci', () => {
    expect(parseEventCatalogQuery({ status: 'ended,ended,foo' }).statuses).toEqual(['ended']);
  });

  it('niepoprawny status → fallback na domyślne', () => {
    expect(parseEventCatalogQuery({ status: 'foo,bar' }).statuses).toEqual(['ongoing', 'upcoming']);
  });

  it('punkt + km z allowlisty; km=100 → null (bez limitu)', () => {
    const f = parseEventCatalogQuery({ lat: '52.4', lng: '16.9', km: '25' });
    expect(f.point).toEqual({ lat: 52.4, lng: 16.9 });
    expect(f.km).toBe(25);
    expect(parseEventCatalogQuery({ lat: '52.4', lng: '16.9', km: '100' }).km).toBeNull();
  });

  it('km ignorowane bez punktu', () => {
    expect(parseEventCatalogQuery({ km: '25' }).km).toBeNull();
  });

  it('daty YYYY-MM-DD; zła data odrzucona; from>to → zamiana', () => {
    expect(parseEventCatalogQuery({ from: '2026-07-01', to: '2026-07-31' })).toMatchObject({
      from: '2026-07-01',
      to: '2026-07-31',
    });
    expect(parseEventCatalogQuery({ from: '01-07-2026' }).from).toBeNull();
    expect(parseEventCatalogQuery({ from: '2026-07-31', to: '2026-07-01' })).toMatchObject({
      from: '2026-07-01',
      to: '2026-07-31',
    });
  });
});

describe('buildEventCatalogWhere', () => {
  it('bez filtrów (domyślne statusy) → pusty WHERE', () => {
    const w = buildEventCatalogWhere(parseEventCatalogQuery({}));
    // domyślne 2 statusy NIE są pełnym zestawem → status dokłada warunek OR
    expect(w.sql).toContain(' OR ');
  });

  it('fraza dokłada LIKE i parametr q', () => {
    const w = buildEventCatalogWhere(parseEventCatalogQuery({ q: 'targi', status: 'ongoing,upcoming,ended' }));
    expect(w.sql).toContain('LIKE :q');
    expect(w.params.q).toBe('%targi%');
  });

  it('zakres dat dokłada warunki i parametry from/to', () => {
    const w = buildEventCatalogWhere(
      parseEventCatalogQuery({ from: '2026-07-01', to: '2026-07-31', status: 'ongoing,upcoming,ended' }),
    );
    expect(w.sql).toContain('e.event_date >= :from');
    expect(w.sql).toContain('e.event_date <= :to');
    expect(w.params).toMatchObject({ from: '2026-07-01', to: '2026-07-31' });
  });

  it('odległość: punkt+km dokłada warunek dystansu i bindy lat/lng/km', () => {
    const w = buildEventCatalogWhere(
      parseEventCatalogQuery({ lat: '52.4', lng: '16.9', km: '25', status: 'ongoing,upcoming,ended' }),
    );
    expect(w.sql).toContain('<= :km');
    expect(w.params).toMatchObject({ lat: 52.4, lng: 16.9, km: 25 });
  });
});
```

- [ ] **Step 2: Uruchom test — ma się wywalić**

Run: `cd backend && npm test -- event_catalog_select`
Expected: FAIL — moduł nie istnieje.

- [ ] **Step 3: Utwórz `event_catalog_select.ts`**

Create `backend/src/query/events/event_catalog_select.ts`:

```ts
import { eventStatusesWhere, type EventStatus } from './event_select.js';

export interface CatalogPoint {
  lat: number;
  lng: number;
}

/** Filtry katalogu wydarzeń po walidacji/normalizacji (czysty wynik parsera). */
export interface EventCatalogFilters {
  q: string | null;
  statuses: EventStatus[];
  point: CatalogPoint | null;
  km: number | null; // 10|25|50 (100 = bez limitu → null); bez punktu zawsze null
  from: string | null; // 'YYYY-MM-DD'
  to: string | null; // 'YYYY-MM-DD'
}

const STATUSES: EventStatus[] = ['ongoing', 'upcoming', 'ended'];
const DEFAULT_STATUSES: EventStatus[] = ['ongoing', 'upcoming'];
const KM_VALUES = [10, 25, 50, 100];
const KM_NO_LIMIT = 100;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Czyta i NORMALIZUJE filtry z `req.query` (allowlisty, fallbacki). Czysta funkcja — cała
 * walidacja w jednym, testowalnym miejscu. Pusty/niepoprawny status → domyślne
 * [ongoing, upcoming]. Brak punktu ⇒ km ignorowane. from>to ⇒ zamiana (defensywnie).
 */
export const parseEventCatalogQuery = (query: Record<string, unknown>): EventCatalogFilters => {
  const str = (v: unknown): string => (typeof v === 'string' ? v : '');

  const q = str(query.q).trim().slice(0, 100) || null;

  const statusRaw = str(query.status)
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is EventStatus => (STATUSES as string[]).includes(s));
  const statuses = statusRaw.length ? Array.from(new Set(statusRaw)) : [...DEFAULT_STATUSES];

  const latStr = str(query.lat);
  const lngStr = str(query.lng);
  const lat = Number(latStr);
  const lng = Number(lngStr);
  const inRange = lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
  const point =
    latStr !== '' && lngStr !== '' && Number.isFinite(lat) && Number.isFinite(lng) && inRange
      ? { lat, lng }
      : null;

  const kmRaw = Number(query.km);
  const km = point && KM_VALUES.includes(kmRaw) && kmRaw < KM_NO_LIMIT ? kmRaw : null;

  let from = DATE_RE.test(str(query.from)) ? str(query.from) : null;
  let to = DATE_RE.test(str(query.to)) ? str(query.to) : null;
  if (from && to && from > to) [from, to] = [to, from];

  return { q, statuses, point, km, from, to };
};

/**
 * Dystans w km (Haversine) do lokalizacji ORGANIZATORA. :lat/:lng = punkt odniesienia,
 * u = JOIN users po organizer_id. LEAST chroni ACOS przed >1.
 */
export const EVENT_HAVERSINE_KM = `(6371 * ACOS(LEAST(1, COS(RADIANS(:lat)) * COS(RADIANS(u.loc_lat)) * COS(RADIANS(u.loc_lng) - RADIANS(:lng)) + SIN(RADIANS(:lat)) * SIN(RADIANS(u.loc_lat)))))`;

/** Dystans z NULL-ami (brak współrzędnych organizatora) zepchniętymi na koniec. */
export const EVENT_DIST = `COALESCE(${EVENT_HAVERSINE_KM}, 999999)`;

/**
 * WHERE filtrów katalogu (fraza/data/odległość) + fragment statusów. Status dokładany przez
 * współdzielony `eventStatusesWhere` (zwraca już prefiks ` AND (...)` lub '').
 */
export const buildEventCatalogWhere = (
  f: EventCatalogFilters,
): { sql: string; params: Record<string, unknown> } => {
  const parts: string[] = [];
  const params: Record<string, unknown> = {};

  if (f.q) {
    parts.push(
      "(e.title LIKE :q OR e.description LIKE :q OR COALESCE(NULLIF(u.farm_name, ''), u.display_name) LIKE :q)",
    );
    params.q = `%${f.q}%`;
  }

  if (f.from) {
    parts.push('e.event_date >= :from');
    params.from = f.from;
  }
  if (f.to) {
    parts.push('e.event_date <= :to');
    params.to = f.to;
  }

  if (f.point && f.km) {
    parts.push(`${EVENT_DIST} <= :km`);
    params.lat = f.point.lat;
    params.lng = f.point.lng;
    params.km = f.km;
  }

  const base = parts.length ? ` AND ${parts.join(' AND ')}` : '';
  return { sql: base + eventStatusesWhere(f.statuses), params };
};
```

- [ ] **Step 4: Uruchom test — ma przejść**

Run: `cd backend && npm test -- event_catalog_select`
Expected: PASS.

- [ ] **Step 5: Weryfikacja + checkpoint**

Run: `cd backend && npm run build`
Expected: build OK. Checkpoint do akceptacji autora.

---

## Task 3: Backend — zapytanie listujące katalog wydarzeń

**Files:**
- Create: `backend/src/query/events/list_public_events.ts`

**Interfaces:**
- Consumes: `mapEventRow`, `clampLimit`, `ATTENDEE_COUNT_SUBQUERY`, `SORT_KEY`, `eventSortKeyCursorWhere`, `EventDbRow`, `EventListItem` (Task 1); `buildEventCatalogWhere`, `EventCatalogFilters` (Task 2).
- Produces: `list_public_events(filters: EventCatalogFilters, cursor?: Cursor | null, limit?: number): Promise<Page<EventListItem>>`.

> Bez testu jednostkowego (wymaga bazy) — spójnie z `list_public_farmer_events.ts`. Weryfikacja przez `tsc`/build + ręczny test autora w przeglądarce (Task 13).

- [ ] **Step 1: Utwórz `list_public_events.ts`**

Create `backend/src/query/events/list_public_events.ts`:

```ts
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import {
  mapEventRow,
  clampLimit,
  ATTENDEE_COUNT_SUBQUERY,
  SORT_KEY,
  eventSortKeyCursorWhere,
  type EventDbRow,
  type EventListItem,
} from './event_select.js';
import { buildEventCatalogWhere, type EventCatalogFilters } from './event_catalog_select.js';

interface CatalogEventRow extends EventDbRow {
  sortKey: string;
}

/**
 * Publiczny katalog wydarzeń (strona /wydarzenia) — widoczne wydarzenia WSZYSTKICH rolników,
 * filtrowane (fraza/status/data/odległość) i paginowane kursorem po SORT_KEY. Aktualne
 * najpierw (rosnąco po dacie), zakończone na dole. `filters` z `parseEventCatalogQuery`.
 */
export const list_public_events = async (
  filters: EventCatalogFilters,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<EventListItem>> => {
  const lim = clampLimit(limit);
  const where = buildEventCatalogWhere(filters);
  const cur = eventSortKeyCursorWhere(cursor);

  const params: Record<string, unknown> = { ...where.params, ...cur.params };

  const [rows] = await pool.execute<CatalogEventRow[]>(
    `SELECT e.id, e.title, e.description,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS eventDate,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            e.cover_url AS coverUrl,
            (e.hidden_at IS NOT NULL) AS hidden,
            ${ATTENDEE_COUNT_SUBQUERY},
            ${SORT_KEY} AS sortKey
       FROM events e
       JOIN users u ON u.id = e.organizer_id
      WHERE e.hidden_at IS NULL${where.sql}${cur.sql}
      ORDER BY ${SORT_KEY} ASC, e.id ASC
      LIMIT ${lim + 1}`,
    // mysql2 named-placeholders: cast wymagany (namedPlaceholders:true w pool.ts).
    params as Record<string, string | number | boolean | Date | null>,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(last.sortKey, last.id) : null;
  return { items: kept.map(mapEventRow), nextCursor };
};
```

- [ ] **Step 2: Weryfikacja + checkpoint**

Run: `cd backend && npm run build`
Expected: build OK (TS bez błędów). Checkpoint do akceptacji autora.

---

## Task 4: Backend endpoint + frontend API client

**Files:**
- Modify: `backend/src/routes/public_api.ts`
- Modify: `frontend/src/api/events.ts`

**Interfaces:**
- Consumes: `parseEventCatalogQuery` (Task 2), `list_public_events` (Task 3), `buildEventsQuery`/`AppliedEventFilters` (Task 5 — patrz uwaga niżej).
- Produces: trasa `GET /api/public/events`; `getPublicEvents(filters, cursor?)`.

> Uwaga kolejności: ten task tworzy backend od razu, a frontendowy `getPublicEvents` zależy od `buildEventsQuery`/`AppliedEventFilters` z Task 5. Wykonaj Step 1–2 (backend) teraz; Step 3 (frontend API) wykonaj PO Task 5 albo zrób Task 5 przed tym taskiem. Subagent wykonujący plan po kolei: zrób Step 1–2, a Step 3 dopnij po Task 5.

- [ ] **Step 1: Dodaj trasę w `public_api.ts`**

W `backend/src/routes/public_api.ts` dodaj importy obok pozostałych z `query/events/...`:

```ts
import { list_public_events } from '../query/events/list_public_events.js';
import { parseEventCatalogQuery } from '../query/events/event_catalog_select.js';
```

I dodaj trasę tuż przed `GET /api/public/events/:id` (sekcja wydarzeń):

```ts
/** GET /api/public/events — widoczne wydarzenia wszystkich rolników, filtrowane/paginowane (katalog). */
publicApi.get('/events', async (req, res) => {
  try {
    const filters = parseEventCatalogQuery(req.query as Record<string, unknown>);
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const limit = Number(req.query.limit) || 15;
    res.json(ok('', await list_public_events(filters, cursor, limit)));
  } catch (error) {
    logger.error('Błąd /public/events', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

> Express dopasowuje `/events` (dokładne) niezależnie od `/events/:id` — brak kolizji.

- [ ] **Step 2: Weryfikacja backendu**

Run: `cd backend && npm run build`
Expected: build OK.

- [ ] **Step 3: Dodaj `getPublicEvents` we froncie (PO Task 5)**

W `frontend/src/api/events.ts` dodaj na górze import (obok istniejących):

```ts
import type { AppliedEventFilters } from '../pages/Events/eventCatalogParams';
import { buildEventsQuery } from '../pages/Events/eventCatalogParams';
```

I dodaj funkcję (np. pod `getFarmerEvents`):

```ts
/** Publiczny katalog wydarzeń (/wydarzenia) — filtrowany/paginowany kursorem. */
export const getPublicEvents = (filters: AppliedEventFilters, cursor?: string) =>
  apiGet<Page<MyEvent>>(`/api/public/events${buildEventsQuery(filters, cursor)}`);
```

- [ ] **Step 4: Weryfikacja + checkpoint**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów. Checkpoint do akceptacji autora.

---

## Task 5: Frontend — parametry URL i bufor filtrów wydarzeń

**Files:**
- Create: `frontend/src/pages/Events/eventCatalogParams.ts`
- Create: `frontend/src/pages/Events/eventFilterDraft.ts`
- Test: `frontend/src/pages/Events/__test/eventCatalogParams.test.ts`

**Interfaces:**
- Consumes: `EventStatus` z `../Account/events/eventStatus`.
- Produces: `AppliedEventFilters`, `CatalogPoint`, `DEFAULT_STATUSES`, `isDefaultStatuses(s)`, `parseEventSearchParams(sp)`, `buildEventsQuery(f, cursor?)`; `EventPendingState`, `fromAppliedEvents(a)`, `hasAnyEventFilter(p)`.

- [ ] **Step 1: Testy parserów/builderów**

Create `frontend/src/pages/Events/__test/eventCatalogParams.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  parseEventSearchParams,
  buildEventsQuery,
  isDefaultStatuses,
  type AppliedEventFilters,
} from '../eventCatalogParams';
import { fromAppliedEvents, hasAnyEventFilter } from '../eventFilterDraft';

const sp = (s: string) => new URLSearchParams(s);

describe('parseEventSearchParams', () => {
  it('puste → domyślne statusy, brak punktu/dat', () => {
    const f = parseEventSearchParams(sp(''));
    expect(f.statuses).toEqual(['ongoing', 'upcoming']);
    expect(f.point).toBeNull();
    expect(f.km).toBeNull();
    expect(f.from).toBe('');
    expect(f.to).toBe('');
    expect(f.q).toBe('');
  });

  it('status z URL, km tylko z punktem', () => {
    expect(parseEventSearchParams(sp('status=ended')).statuses).toEqual(['ended']);
    expect(parseEventSearchParams(sp('km=25')).km).toBeNull();
    expect(parseEventSearchParams(sp('lat=52.4&lng=16.9&km=25')).km).toBe(25);
  });

  it('zła data odrzucona', () => {
    expect(parseEventSearchParams(sp('from=2026-07-01&to=zzz')).from).toBe('2026-07-01');
    expect(parseEventSearchParams(sp('from=2026-07-01&to=zzz')).to).toBe('');
  });
});

describe('buildEventsQuery', () => {
  const base: AppliedEventFilters = {
    q: '',
    statuses: ['ongoing', 'upcoming'],
    point: null,
    loc: '',
    km: null,
    from: '',
    to: '',
  };

  it('domyślne statusy → pomijane w query', () => {
    expect(buildEventsQuery(base)).toBe('');
  });

  it('niedomyślne statusy + data + cursor', () => {
    const q = buildEventsQuery({ ...base, statuses: ['ended'], from: '2026-07-01' }, 'CUR');
    expect(q).toContain('status=ended');
    expect(q).toContain('from=2026-07-01');
    expect(q).toContain('cursor=CUR');
  });

  it('punkt → lat/lng; km tylko gdy ustawione', () => {
    const q = buildEventsQuery({ ...base, point: { lat: 52.4, lng: 16.9 }, km: 25 });
    expect(q).toContain('lat=52.4');
    expect(q).toContain('km=25');
  });
});

describe('isDefaultStatuses / hasAnyEventFilter', () => {
  it('domyślne = dwa statusy (kolejność bez znaczenia)', () => {
    expect(isDefaultStatuses(['upcoming', 'ongoing'])).toBe(true);
    expect(isDefaultStatuses(['ended'])).toBe(false);
  });

  it('aktywność bufora: niedomyślny status / km / data', () => {
    const def = fromAppliedEvents({
      q: '',
      statuses: ['ongoing', 'upcoming'],
      point: null,
      loc: '',
      km: null,
      from: '',
      to: '',
    });
    expect(hasAnyEventFilter(def)).toBe(false);
    expect(hasAnyEventFilter({ ...def, km: 25 })).toBe(true);
    expect(hasAnyEventFilter({ ...def, from: '2026-07-01' })).toBe(true);
    expect(hasAnyEventFilter({ ...def, statuses: ['ended'] })).toBe(true);
  });
});
```

- [ ] **Step 2: Uruchom test — ma się wywalić**

Run: `cd frontend && npm test -- eventCatalogParams`
Expected: FAIL — moduły nie istnieją.

- [ ] **Step 3: Utwórz `eventCatalogParams.ts`**

Create `frontend/src/pages/Events/eventCatalogParams.ts`:

```ts
// Czyste przekształcenia: URLSearchParams ↔ filtry katalogu wydarzeń oraz query-string do API.
// Bez Reacta — łatwe do prześledzenia i testu. Wzorzec: pages/Offers/catalogParams.ts.
import type { EventStatus } from '../Account/events/eventStatus';

export interface CatalogPoint {
  lat: number;
  lng: number;
}

export interface AppliedEventFilters {
  q: string;
  statuses: EventStatus[];
  point: CatalogPoint | null;
  loc: string; // etykieta miejscowości (do pola hero)
  km: number | null;
  from: string; // '' lub 'YYYY-MM-DD'
  to: string;
}

const STATUSES: EventStatus[] = ['ongoing', 'upcoming', 'ended'];
export const DEFAULT_STATUSES: EventStatus[] = ['ongoing', 'upcoming'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Czy zestaw statusów = domyślny (ongoing+upcoming), niezależnie od kolejności. */
export const isDefaultStatuses = (s: EventStatus[]): boolean =>
  s.length === DEFAULT_STATUSES.length && DEFAULT_STATUSES.every((d) => s.includes(d));

/** Odczyt zastosowanych filtrów z adresu (źródło prawdy). */
export const parseEventSearchParams = (sp: URLSearchParams): AppliedEventFilters => {
  const lat = Number(sp.get('lat'));
  const lng = Number(sp.get('lng'));
  const point =
    sp.get('lat') && sp.get('lng') && Number.isFinite(lat) && Number.isFinite(lng)
      ? { lat, lng }
      : null;
  const kmRaw = Number(sp.get('km'));
  const km = point && [10, 25, 50, 100].includes(kmRaw) ? kmRaw : null;

  const statusRaw = (sp.get('status') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is EventStatus => (STATUSES as string[]).includes(s));
  const statuses = statusRaw.length ? Array.from(new Set(statusRaw)) : [...DEFAULT_STATUSES];

  const from = DATE_RE.test(sp.get('from') ?? '') ? (sp.get('from') as string) : '';
  const to = DATE_RE.test(sp.get('to') ?? '') ? (sp.get('to') as string) : '';

  return { q: sp.get('q') ?? '', statuses, point, loc: sp.get('loc') ?? '', km, from, to };
};

/** Buduje query-string do GET /api/public/events (pomija puste i domyślne statusy). */
export const buildEventsQuery = (f: AppliedEventFilters, cursor?: string): string => {
  const p = new URLSearchParams();
  if (f.q) p.set('q', f.q);
  if (!isDefaultStatuses(f.statuses)) p.set('status', f.statuses.join(','));
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  if (f.point) {
    p.set('lat', String(f.point.lat));
    p.set('lng', String(f.point.lng));
  }
  if (f.km) p.set('km', String(f.km));
  if (cursor) p.set('cursor', cursor);
  const s = p.toString();
  return s ? `?${s}` : '';
};
```

- [ ] **Step 4: Utwórz `eventFilterDraft.ts`**

Create `frontend/src/pages/Events/eventFilterDraft.ts`:

```ts
import type { EventStatus } from '../Account/events/eventStatus';
import { isDefaultStatuses, type AppliedEventFilters } from './eventCatalogParams';

// Stan roboczy panelu filtrów (zaznaczenia przed „Filtruj"). Trzymany w EventsPage i
// współdzielony przez panel desktop oraz mobilną szufladę.
export interface EventPendingState {
  statuses: EventStatus[];
  km: number | null;
  from: string;
  to: string;
}

/** Zrzut zastosowanych filtrów (z URL) do stanu roboczego panelu. */
export const fromAppliedEvents = (a: AppliedEventFilters): EventPendingState => ({
  statuses: a.statuses,
  km: a.km,
  from: a.from,
  to: a.to,
});

/** Czy w buforze jest jakikolwiek NIEDOMYŚLNY filtr (warunek aktywności „Filtruj"/„Wyczyść"). */
export const hasAnyEventFilter = (p: EventPendingState): boolean =>
  !isDefaultStatuses(p.statuses) || p.km !== null || p.from !== '' || p.to !== '';
```

- [ ] **Step 5: Uruchom test — ma przejść**

Run: `cd frontend && npm test -- eventCatalogParams`
Expected: PASS.

- [ ] **Step 6: Weryfikacja + checkpoint**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów. Checkpoint do akceptacji autora.

---

## Task 6: Frontend — presety dat

**Files:**
- Create: `frontend/src/pages/Events/eventDatePresets.ts`
- Test: `frontend/src/pages/Events/__test/eventDatePresets.test.ts`

**Interfaces:**
- Produces: `DatePresetId = 'today' | 'next7'`; `DATE_PRESETS: DatePresetId[]`; `presetRange(id, today): { from: string; to: string }`; `matchPreset(from, to, today): DatePresetId | null`.

- [ ] **Step 1: Test presetów**

Create `frontend/src/pages/Events/__test/eventDatePresets.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { presetRange, matchPreset } from '../eventDatePresets';

const today = dayjs('2026-06-20'); // sobota

describe('presetRange', () => {
  it('today → od=do=dziś', () => {
    expect(presetRange('today', today)).toEqual({ from: '2026-06-20', to: '2026-06-20' });
  });

  it('next7 → dziś .. dziś+6', () => {
    expect(presetRange('next7', today)).toEqual({ from: '2026-06-20', to: '2026-06-26' });
  });
});

describe('matchPreset', () => {
  it('trafia preset gdy zakres dokładnie pasuje', () => {
    expect(matchPreset('2026-06-20', '2026-06-20', today)).toBe('today');
    expect(matchPreset('2026-06-20', '2026-06-26', today)).toBe('next7');
  });

  it('null gdy zakres nie pasuje do żadnego presetu', () => {
    expect(matchPreset('2026-06-20', '2026-06-25', today)).toBeNull();
    expect(matchPreset('', '', today)).toBeNull();
  });
});
```

- [ ] **Step 2: Uruchom test — ma się wywalić**

Run: `cd frontend && npm test -- eventDatePresets`
Expected: FAIL — moduł nie istnieje.

- [ ] **Step 3: Utwórz `eventDatePresets.ts`**

Create `frontend/src/pages/Events/eventDatePresets.ts`:

```ts
import type { Dayjs } from 'dayjs';

// Presety dat = skróty wyliczające konkretny zakres from/to (te same parametry co kalendarz).
// Aktywność presetu jest DERYWOWANA (matchPreset) — nie przechowujemy „wybranego presetu".
export type DatePresetId = 'today' | 'next7';

export const DATE_PRESETS: DatePresetId[] = ['today', 'next7'];

const FMT = 'YYYY-MM-DD';

/** Zakres dla danego presetu względem „dziś". next7 obejmuje nadchodzący (też długi) weekend. */
export const presetRange = (id: DatePresetId, today: Dayjs): { from: string; to: string } => {
  const base = today.startOf('day');
  if (id === 'today') return { from: base.format(FMT), to: base.format(FMT) };
  return { from: base.format(FMT), to: base.add(6, 'day').format(FMT) };
};

/** Który preset (jeśli którykolwiek) daje dokładnie taki zakres dla „dziś"; inaczej null. */
export const matchPreset = (from: string, to: string, today: Dayjs): DatePresetId | null => {
  for (const id of DATE_PRESETS) {
    const r = presetRange(id, today);
    if (r.from === from && r.to === to) return id;
  }
  return null;
};
```

- [ ] **Step 4: Uruchom test — ma przejść**

Run: `cd frontend && npm test -- eventDatePresets`
Expected: PASS.

- [ ] **Step 5: Weryfikacja + checkpoint**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów. Checkpoint do akceptacji autora.

---

## Task 7: Frontend — uogólnienie `useGeoPoint` do reużycia

**Files:**
- Modify: `frontend/src/pages/Offers/useGeoPoint.ts`

**Interfaces:**
- Produces: `GeoApplied` (strukturalny typ wejścia); `useGeoPoint(applied: GeoApplied, apply)` — zachowuje dotychczasowe API zwrotne.

> Cel: katalog wydarzeń reużywa `useGeoPoint` bez kopiowania ~160 linii. Zmiana = poszerzenie typu parametru (oferty mają `sort`, wydarzenia nie). Zachowanie bez zmian — `applied.sort === 'nearest'` jest fałszem, gdy `sort` undefined.

- [ ] **Step 1: Dodaj typ `GeoApplied` i zmień sygnaturę**

W `frontend/src/pages/Offers/useGeoPoint.ts`:

1. Usuń nieużywany po zmianie import typu `AppliedFilters`:

```ts
// USUŃ tę linię:
import type { AppliedFilters } from './catalogParams';
```

2. Dodaj strukturalny typ tuż pod istniejącymi importami:

```ts
/** Minimalny kształt filtrów potrzebny hookowi punktu — wspólny dla ofert i wydarzeń. */
export interface GeoApplied {
  point: { lat: number; lng: number } | null;
  km: number | null;
  loc: string;
  sort?: string; // oferty: 'newest'|'cheapest'|'nearest'; wydarzenia: brak (undefined)
}
```

3. Zmień sygnaturę hooka:

```ts
// było: export const useGeoPoint = (applied: AppliedFilters, apply: Apply) => {
export const useGeoPoint = (applied: GeoApplied, apply: Apply) => {
```

Reszta pliku bez zmian (wszystkie odwołania: `applied.point`, `applied.km`, `applied.loc`, `applied.sort` — pokryte przez `GeoApplied`).

- [ ] **Step 2: Weryfikacja — oferty nadal działają**

Run: `cd frontend && npx tsc -b && npm run lint`
Expected: brak błędów typów ani lintu (`AppliedFilters` z `OffersPage` jest przypisywalny do `GeoApplied`).

- [ ] **Step 3: Checkpoint**

Pokaż zmianę autorowi do akceptacji.

---

## Task 8: Frontend — hook `useEventCatalog`

**Files:**
- Create: `frontend/src/pages/Events/useEventCatalog.ts`

**Interfaces:**
- Consumes: `getPublicEvents` (Task 4 Step 3), `parseEventSearchParams`/`AppliedEventFilters` (Task 5), `usePaginatedList`, `MyEvent`.
- Produces: `useEventCatalog()` → `{ applied, items, loading, loadingMore, error, hasMore, loadMore, apply }`.

- [ ] **Step 1: Utwórz `useEventCatalog.ts`**

Create `frontend/src/pages/Events/useEventCatalog.ts` (wzorzec 1:1 z `pages/Offers/useCatalog.ts`):

```ts
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { getPublicEvents } from '../../api/events';
import type { MyEvent } from '../../types/models';
import { parseEventSearchParams, type AppliedEventFilters } from './eventCatalogParams';

// Hook = logika publicznego katalogu wydarzeń. `applied` (z URL) napędza `fetchPage`;
// zmiana URL ⇒ nowy fetchPage ⇒ usePaginatedList przeładowuje stronę 1.
export const useEventCatalog = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const applied = useMemo(() => parseEventSearchParams(searchParams), [searchParams]);

  const key = searchParams.toString();
  const fetchPage = useCallback(
    (cursor?: string) => getPublicEvents(applied, cursor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  const list = usePaginatedList<MyEvent>(fetchPage, { showLoaderOnReload: true });

  // Bufor łączący wiele wywołań `apply` z jednego ticku (patrz useCatalog — analogiczny problem).
  const pendingRef = useRef<URLSearchParams | null>(null);
  useEffect(() => {
    pendingRef.current = null;
  });

  /** Nadpisuje wybrane parametry w URL (zatwierdzenie filtrów / punkt / presety). */
  const apply = useCallback(
    (next: Partial<Record<string, string | null>>) => {
      setSearchParams((prev) => {
        const sp = new URLSearchParams(pendingRef.current ?? prev);
        for (const [k, v] of Object.entries(next)) {
          if (v === null || v === '' || v === undefined) sp.delete(k);
          else sp.set(k, v);
        }
        pendingRef.current = sp;
        return sp;
      });
    },
    [setSearchParams],
  );

  return { applied, ...list, apply };
};

export type { AppliedEventFilters };
```

- [ ] **Step 2: Weryfikacja + checkpoint**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów (wymaga `getPublicEvents` z Task 4 Step 3). Checkpoint do akceptacji autora.

---

## Task 9: Frontend — wspólny komponent `EventCard`

**Files:**
- Create: `frontend/src/components/EventCard/EventCard.tsx`
- Delete: `frontend/src/pages/Farmer/FarmerEventCard.tsx`
- Modify: `frontend/src/pages/Farmer/FarmerPage.tsx`

**Interfaces:**
- Produces: `EventCard({ event: MyEvent, showOrganizer?: boolean })`.

- [ ] **Step 1: Potwierdź jedynego importera `FarmerEventCard`**

Run: `cd frontend && grep -rn "FarmerEventCard" src`
Expected: trafienia tylko w `pages/Farmer/FarmerEventCard.tsx` (definicja) i `pages/Farmer/FarmerPage.tsx` (import + użycie). Jeśli pojawi się inny — zaktualizuj go analogicznie w Step 4.

- [ ] **Step 2: Utwórz `components/EventCard/EventCard.tsx`**

Create `frontend/src/components/EventCard/EventCard.tsx` (treść z `FarmerEventCard` + prop `showOrganizer`; importy zdjęć/statusów wskazują nowe ścieżki względne):

```tsx
import { Badge } from '@mantine/core';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { MyEvent } from '../../types/models';
import { OfferCard } from '../OfferCard/OfferCard';
import ocard from '../OfferCard/OfferCard.module.css';
import { formatDate } from '../../core/format/datetime';
import { buildEventPath } from '../../pages/Events/slug';
import {
  eventStatus,
  EVENT_STATUS_COLOR,
  eventStatusVariant,
} from '../../pages/Account/events/eventStatus';

/** Godziny pod datą: „10:00–14:00" / „10:00"; null gdy wydarzenie bez godziny (całodniowe). */
const fmtTime = (startsAt: string, endsAt: string | null): string | null => {
  const from = startsAt.slice(11, 16);
  const to = endsAt ? endsAt.slice(11, 16) : null;
  if (from === '00:00' && !to) return null;
  return to ? `${from}–${to}` : from;
};

/**
 * Wspólny kafel wydarzenia (strona gospodarstwa + katalog /wydarzenia) — wygląd 1:1 z kartą
 * oferty (OfferCard). Zamiast kategorii: badge statusu; zamiast ceny: data + godziny.
 * `showOrganizer` → podtytuł = nazwa organizatora (katalog, różni rolnicy); inaczej liczba
 * uczestników (strona pojedynczego gospodarstwa). Klik → strona wydarzenia.
 */
export const EventCard = ({
  event,
  showOrganizer = false,
}: {
  event: MyEvent;
  showOrganizer?: boolean;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const status = eventStatus(event.startsAt, event.endsAt);
  const to = buildEventPath(event.id, event.title);
  const time = fmtTime(event.startsAt, event.endsAt);

  return (
    <OfferCard
      to={to}
      onReserve={() => navigate(to)}
      actionLabel={t('account.events.list.viewEvent')}
      data={{
        title: event.title,
        categoryIcon: '🎪',
        categoryName: null,
        unitName: '',
        pickupCrate: false,
        priceCrate: null,
        pickupSelfHarvest: false,
        priceSelfHarvest: null,
        farmName: null,
        photos: event.coverUrl ? [event.coverUrl] : [],
        description: event.description,
      }}
      tag={
        <Badge color={EVENT_STATUS_COLOR[status]} variant={eventStatusVariant(status)}>
          {t(`account.events.status.${status}`)}
        </Badge>
      }
      subtitle={
        showOrganizer
          ? event.organizerName
          : t('account.events.attendeeCount', { count: event.attendeeCount })
      }
      meta={
        <div className={ocard.ocardPriceItem}>
          <strong className={ocard.ocardPriceVal}>{formatDate(event.startsAt)}</strong>
          {time && <span className={ocard.ocardPick}>{time}</span>}
        </div>
      }
    />
  );
};
```

- [ ] **Step 3: Usuń stary plik**

Run: `cd frontend && rm src/pages/Farmer/FarmerEventCard.tsx`

- [ ] **Step 4: Zaktualizuj import w `FarmerPage.tsx`**

W `frontend/src/pages/Farmer/FarmerPage.tsx`:

```ts
// było: import { FarmerEventCard } from './FarmerEventCard';
import { EventCard } from '../../components/EventCard/EventCard';
```

I w siatce wydarzeń:

```tsx
// było: <FarmerEventCard key={ev.id} event={ev} />
<EventCard key={ev.id} event={ev} />
```

(Na stronie gospodarstwa `showOrganizer` zostaje domyślnie `false` → podtytuł = liczba uczestników, jak dotąd.)

- [ ] **Step 5: Weryfikacja + checkpoint**

Run: `cd frontend && npx tsc -b && npm run lint`
Expected: brak błędów, brak martwych importów. Checkpoint do akceptacji autora.

---

## Task 10: Frontend — i18n: klucze `events.*`

**Files:**
- Modify: `frontend/src/core/locale/locale.ts`

**Interfaces:**
- Produces: klucze `events.hero.searchPlaceholder`, `events.hero.locationPlaceholder`, `events.filters.*`, `events.results.*`, `events.error`, `events.emptyFiltered`, `events.loading`.

> Status w filtrach reużywa `account.events.filter.*` (Obecne/Nadchodzące/Zakończone — już istnieją). Tu dokładamy tylko teksty specyficzne dla publicznego katalogu.

- [ ] **Step 1: Rozszerz blok `events` w `locale.ts`**

W `frontend/src/core/locale/locale.ts` zamień istniejący blok (ok. linii 764-770):

```ts
  events: {
    hero: {
      eyebrow: "Spotkania prosto z pola",
      titleHtml: "Targi, dni otwarte i <em>wydarzenia</em> u rolników",
    },
    empty: "Wkrótce znajdziesz tu lokalne wydarzenia — targi, dni otwarte i zbiory na żywo. Zajrzyj później.",
  },
```

na:

```ts
  events: {
    hero: {
      eyebrow: "Spotkania prosto z pola",
      titleHtml: "Targi, dni otwarte i <em>wydarzenia</em> u rolników",
      searchPlaceholder: "Szukaj wydarzeń — np. dni otwarte, targi, zbiory",
      locationPlaceholder: "Twoja miejscowość",
    },
    filters: {
      title: "Filtry",
      open: "Filtry",
      apply: "Filtruj",
      clear: "Wyczyść",
      status: { label: "Status wydarzenia" },
      dateRange: {
        label: "Termin",
        placeholder: "Wybierz zakres dat",
        presets: { today: "Dziś", next7: "Najbliższe 7 dni" },
      },
      distance: {
        label: "Odległość",
        options: { 10: "10 km", 25: "25 km", 50: "50 km", 100: "100+" },
        needLocation: "Podaj miejscowość, aby filtrować po odległości",
      },
    },
    results: {
      countSuffix: "wydarzeń",
    },
    loading: "Ładowanie wydarzeń…",
    error: "Nie udało się pobrać wydarzeń. Spróbuj odświeżyć stronę.",
    empty: "Wkrótce znajdziesz tu lokalne wydarzenia — targi, dni otwarte i zbiory na żywo. Zajrzyj później.",
    emptyFiltered: "Brak wydarzeń dla wybranych filtrów — poluzuj kryteria lub zmień termin.",
  },
```

- [ ] **Step 2: Weryfikacja + checkpoint**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów. Checkpoint do akceptacji autora.

---

## Task 11: Frontend — placeholdery w `HeroSearchBar`

**Files:**
- Modify: `frontend/src/pages/Offers/HeroSearchBar.tsx`

**Interfaces:**
- Produces: `HeroSearchBar` przyjmuje opcjonalne `searchPlaceholder?: string` i `locationPlaceholder?: string` (domyślnie teksty `browse.hero.*`). Zmiana wstecznie zgodna — oferty/gospodarstwo bez zmian.

- [ ] **Step 1: Dodaj opcjonalne propsy placeholderów**

W `frontend/src/pages/Offers/HeroSearchBar.tsx`:

1. Dodaj dwa propsy do destrukturyzacji i typu (po `onClearLocation`):

```tsx
  onClearQuery,
  onClearLocation,
  searchPlaceholder,
  locationPlaceholder,
}: {
  initialQ: string;
  initialLoc: string;
  resolving: boolean;
  suggestions: GeocodeResult[];
  suggLoading: boolean;
  onSubmit: (q: string, loc: string) => void;
  onLocInput: (text: string) => void;
  onSelectPlace: (r: GeocodeResult) => void;
  onClearQuery: () => void;
  onClearLocation: () => void;
  searchPlaceholder?: string;
  locationPlaceholder?: string;
}) => {
```

2. Użyj ich z fallbackiem na dotychczasowe klucze. Pole frazy:

```tsx
          placeholder={searchPlaceholder ?? t('browse.hero.searchPlaceholder')}
```

Pole miejscowości:

```tsx
              placeholder={locationPlaceholder ?? t('browse.hero.locationPlaceholder')}
```

- [ ] **Step 2: Weryfikacja + checkpoint**

Run: `cd frontend && npx tsc -b && npm run lint`
Expected: brak błędów (istniejące użycia w `OffersPage`/`FarmerPage` nie podają nowych propsów → fallback). Checkpoint do akceptacji autora.

---

## Task 12: Frontend — panel `EventsFilters`

**Files:**
- Create: `frontend/src/pages/Events/EventsFilters.tsx`

**Interfaces:**
- Consumes: `EventPendingState` (Task 5), `hasAnyEventFilter` (Task 5), `DATE_PRESETS`/`presetRange`/`matchPreset` (Task 6), `EventStatus`, klucze i18n (Task 10), `OffersPage.module.css`.
- Produces: `EventsFilters({ pending, setPending, hasPoint, applying?, bare?, onApply, onClear })`.

- [ ] **Step 1: Utwórz `EventsFilters.tsx`**

Create `frontend/src/pages/Events/EventsFilters.tsx`:

```tsx
import type { Dispatch, SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { SlidersHorizontal } from 'lucide-react';
import dayjs from 'dayjs';
import type { EventStatus } from '../Account/events/eventStatus';
import { hasAnyEventFilter, type EventPendingState } from './eventFilterDraft';
import { DATE_PRESETS, matchPreset, presetRange } from './eventDatePresets';
import classes from '../Offers/OffersPage.module.css';

const DISTANCES = [10, 25, 50, 100] as const;
const STATUS_OPTIONS: EventStatus[] = ['ongoing', 'upcoming', 'ended'];

/**
 * Panel filtrów katalogu wydarzeń — STEROWANY (stan roboczy `pending` trzyma EventsPage).
 * Status = checkboxy (Obecne/Nadchodzące/Zakończone). Termin = zakres dat + presety
 * (aktywność presetu derywowana z bieżącego zakresu). Odległość aktywna tylko z punktem.
 */
export const EventsFilters = ({
  pending,
  setPending,
  hasPoint,
  applying = false,
  bare = false,
  onApply,
  onClear,
}: {
  pending: EventPendingState;
  setPending: Dispatch<SetStateAction<EventPendingState>>;
  hasPoint: boolean;
  applying?: boolean;
  bare?: boolean;
  onApply: () => void;
  onClear: () => void;
}) => {
  const { t } = useTranslation();
  const active = hasAnyEventFilter(pending);
  const today = dayjs();
  const activePreset = matchPreset(pending.from, pending.to, today);

  const toggleStatus = (s: EventStatus) =>
    setPending((p) => ({
      ...p,
      statuses: p.statuses.includes(s)
        ? p.statuses.filter((x) => x !== s)
        : [...p.statuses, s],
    }));

  const clickPreset = (id: (typeof DATE_PRESETS)[number]) =>
    setPending((p) => {
      // toggle: klik w aktywny preset czyści datę
      if (activePreset === id) return { ...p, from: '', to: '' };
      const r = presetRange(id, today);
      return { ...p, from: r.from, to: r.to };
    });

  return (
    <div className={`${classes.filters} ${bare ? classes.filtersBare : ''}`}>
      {!bare && (
        <div className={classes.filtersHead}>
          <h2>{t('events.filters.title')}</h2>
          <button type="button" className={classes.filtersClear} onClick={onClear}>
            {t('events.filters.clear')}
          </button>
        </div>
      )}

      {/* Status — checkboxy (Obecne/Nadchodzące/Zakończone) */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('events.filters.status.label')}</h3>
        {STATUS_OPTIONS.map((s) => (
          <label key={s} className={classes.fcheck}>
            <input
              type="checkbox"
              checked={pending.statuses.includes(s)}
              onChange={() => toggleStatus(s)}
            />
            <span>{t(`account.events.filter.${s}`)}</span>
          </label>
        ))}
      </div>

      {/* Termin — zakres dat + presety */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('events.filters.dateRange.label')}</h3>
        <div className={classes.seg}>
          {DATE_PRESETS.map((id) => (
            <button
              key={id}
              type="button"
              className={`${classes.segOpt} ${activePreset === id ? classes.segOptActive : ''}`}
              onClick={() => clickPreset(id)}
            >
              {t(`events.filters.dateRange.presets.${id}`)}
            </button>
          ))}
        </div>
        <DatePickerInput
          type="range"
          mt="xs"
          clearable
          valueFormat="D MMM YYYY"
          placeholder={t('events.filters.dateRange.placeholder')}
          value={[pending.from || null, pending.to || null]}
          onChange={([from, to]) =>
            setPending((p) => ({ ...p, from: from ?? '', to: to ?? '' }))
          }
        />
      </div>

      {/* Odległość — aktywna tylko z punktem odniesienia */}
      <div className={classes.filterGroup}>
        <h3 className={classes.filterLabel}>{t('events.filters.distance.label')}</h3>
        {hasPoint ? (
          <div className={classes.seg}>
            {DISTANCES.map((d) => (
              <button
                key={d}
                type="button"
                className={`${classes.segOpt} ${pending.km === d ? classes.segOptActive : ''}`}
                onClick={() => setPending((p) => ({ ...p, km: p.km === d ? null : d }))}
              >
                {t(`events.filters.distance.options.${d}` as never)}
              </button>
            ))}
          </div>
        ) : (
          <p className={classes.distanceHint}>{t('events.filters.distance.needLocation')}</p>
        )}
      </div>

      <Button
        fullWidth
        size="md"
        color="forest.8"
        radius="md"
        mt="md"
        leftSection={<SlidersHorizontal size={18} />}
        loading={applying && active}
        disabled={!active}
        onClick={onApply}
      >
        {t('events.filters.apply')}
      </Button>

      {bare && active && (
        <Button fullWidth variant="subtle" color="tomato" radius="md" mt="xs" onClick={onClear}>
          {t('events.filters.clear')}
        </Button>
      )}
    </div>
  );
};
```

> Uwaga Mantine 9: `DatePickerInput` operuje na stringach `'YYYY-MM-DD'` (jak w `EventForm`), więc `value`/`onChange` to `[string | null, string | null]` — pasuje wprost do `from`/`to`. Jeśli `tsc` zgłosi inny typ wartości w tej wersji, zrzutuj zgodnie z komunikatem (np. `value={[pending.from || null, pending.to || null] as [string | null, string | null]}`), nie zmieniając logiki.

- [ ] **Step 2: Weryfikacja + checkpoint**

Run: `cd frontend && npx tsc -b && npm run lint`
Expected: brak błędów. Checkpoint do akceptacji autora.

---

## Task 13: Frontend — widok `EventsPage` (rewrite)

**Files:**
- Rewrite: `frontend/src/pages/Events/EventsPage.tsx`

**Interfaces:**
- Consumes: `useEventCatalog` (Task 8), `useGeoPoint` (Task 7), `HeroSearchBar` (Task 11), `EventsFilters` (Task 12), `fromAppliedEvents`/`isDefaultStatuses` (Task 5), `EventCard` (Task 9), `LoadMoreButton`, klucze i18n (Task 10).

- [ ] **Step 1: Nadpisz `EventsPage.tsx`**

Replace całość `frontend/src/pages/Events/EventsPage.tsx` (wzorzec `OffersPage.tsx`, bez modala rezerwacji):

```tsx
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, Center, Drawer, Loader } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { MapPin, SlidersHorizontal } from 'lucide-react';
import { useEventCatalog } from './useEventCatalog';
import { useGeoPoint } from '../Offers/useGeoPoint';
import { HeroSearchBar } from '../Offers/HeroSearchBar';
import { EventsFilters } from './EventsFilters';
import { fromAppliedEvents } from './eventFilterDraft';
import { isDefaultStatuses } from './eventCatalogParams';
import { EventCard } from '../../components/EventCard/EventCard';
import { LoadMoreButton } from '../../components/LoadMoreButton';
import classes from '../Offers/OffersPage.module.css';

// Widok publicznego katalogu wydarzeń (/wydarzenia) — tylko prezentacja. Logika w hookach:
// useEventCatalog (lista + URL), useGeoPoint (punkt odniesienia, reużyty z katalogu ofert).
export const EventsPage = () => {
  const { t } = useTranslation();
  const { applied, items, loading, loadingMore, error, hasMore, loadMore, apply } =
    useEventCatalog();
  const geo = useGeoPoint(applied, apply);
  const [drawerOpen, drawer] = useDisclosure(false);

  // Stan roboczy filtrów — jeden, współdzielony przez panel desktop i mobilną szufladę.
  // Re-synchronizacja z `applied` (URL) przy każdej jego zmianie (wzorzec „derived state").
  const [prevApplied, setPrevApplied] = useState(applied);
  const [pending, setPending] = useState(() => fromAppliedEvents(applied));
  if (prevApplied !== applied) {
    setPrevApplied(applied);
    setPending(fromAppliedEvents(applied));
  }

  const submitHero = (qVal: string, locVal: string) => {
    apply({ q: qVal || null });
    void geo.submitText(locVal);
  };

  const applyFilters = () => {
    apply({
      status: isDefaultStatuses(pending.statuses) ? null : pending.statuses.join(','),
      from: pending.from || null,
      to: pending.to || null,
      km: pending.km ? String(pending.km) : null,
    });
    drawer.close();
  };

  const clearFilters = () => apply({ status: null, from: null, to: null, km: null });

  // Czy zawężamy wynik jakimkolwiek filtrem? Decyduje o treści pustego stanu.
  const isFiltered =
    !!applied.q ||
    !isDefaultStatuses(applied.statuses) ||
    applied.from !== '' ||
    applied.to !== '' ||
    applied.km !== null;

  return (
    <>
      {/* HERO + wyszukiwarka */}
      <section className={classes.hero}>
        <span className={classes.blob} aria-hidden />
        <div className={classes.heroInner}>
          <p className={classes.eyebrow}>{t('events.hero.eyebrow')}</p>
          <h1 className={classes.title}>
            <Trans i18nKey="events.hero.titleHtml" components={{ em: <em /> }} />
          </h1>

          <HeroSearchBar
            key={`${applied.q}\0${applied.loc}`}
            initialQ={applied.q}
            initialLoc={applied.loc}
            resolving={geo.resolving}
            suggestions={geo.suggestions}
            suggLoading={geo.suggLoading}
            onSubmit={submitHero}
            onLocInput={geo.suggest}
            onSelectPlace={geo.selectPlace}
            onClearQuery={() => apply({ q: null })}
            onClearLocation={() => geo.clearLocation()}
            searchPlaceholder={t('events.hero.searchPlaceholder')}
            locationPlaceholder={t('events.hero.locationPlaceholder')}
          />

          <div className={classes.heroMeta}>
            <button type="button" className={classes.gpsBtn} onClick={geo.setFromGps}>
              <MapPin size={14} /> {t('browse.hero.useMyLocation')}
            </button>
            <p className={classes.searchHint}>{t('browse.hero.locationHint')}</p>
          </div>
        </div>
      </section>

      {/* Filtry + wyniki */}
      <div className={classes.browse}>
        <aside className={classes.aside}>
          <EventsFilters
            pending={pending}
            setPending={setPending}
            hasPoint={applied.point !== null}
            applying={loading}
            onApply={applyFilters}
            onClear={clearFilters}
          />
        </aside>

        <section>
          <div className={classes.resultsBar}>
            <p className={classes.resultsCount}>
              <strong>{items.length}</strong> {t('events.results.countSuffix')}
            </p>
            <div className={classes.resultsTools}>
              <button type="button" className={classes.filtersOpenBtn} onClick={drawer.open}>
                <SlidersHorizontal size={16} />
                {t('events.filters.open')}
              </button>
            </div>
          </div>

          {loading && (
            <Center py="xl">
              <Loader color="forest" />
            </Center>
          )}

          {!loading && error && (
            <Alert color="tomato" variant="light">
              {t('events.error')}
            </Alert>
          )}

          {!loading && !error && items.length === 0 && (
            <Alert color="honey" variant="light">
              {t(isFiltered ? 'events.emptyFiltered' : 'events.empty')}
            </Alert>
          )}

          {!loading && !error && items.length > 0 && (
            <div className={classes.cards}>
              {items.map((ev) => (
                <EventCard key={ev.id} event={ev} showOrganizer />
              ))}
            </div>
          )}

          <LoadMoreButton
            hasMore={hasMore}
            loading={loadingMore}
            onClick={loadMore}
            label={t('events.filters.open') /* tymczasowo? — patrz Step 2 */}
          />
        </section>
      </div>

      {/* Szuflada filtrów na mobile */}
      <Drawer
        opened={drawerOpen}
        onClose={drawer.close}
        position="right"
        size="280px"
        title={t('events.filters.title')}
        radius={0}
      >
        <EventsFilters
          pending={pending}
          setPending={setPending}
          hasPoint={applied.point !== null}
          applying={loading}
          bare
          onApply={applyFilters}
          onClear={clearFilters}
        />
      </Drawer>
    </>
  );
};
```

- [ ] **Step 2: Popraw etykietę „Pokaż więcej"**

W powyższym `LoadMoreButton` użyto tymczasowego klucza. Zamień `label` na współdzielony tekst „Pokaż więcej" (istnieje `browse.loadMore`):

```tsx
          <LoadMoreButton
            hasMore={hasMore}
            loading={loadingMore}
            onClick={loadMore}
            label={t('browse.loadMore')}
          />
```

- [ ] **Step 3: Weryfikacja + checkpoint**

Run: `cd frontend && npx tsc -b && npm run lint && npm run build`
Expected: brak błędów, build OK. Checkpoint do akceptacji autora (autor weryfikuje `/wydarzenia` w przeglądarce: filtry statusu, presety dat, zakres, odległość po wpisaniu miejscowości, „Pokaż więcej").

---

## Task 14: Frontend — wyszukiwarka gospodarstwa respektuje zakładkę

**Files:**
- Modify: `frontend/src/pages/Farmer/useFarmerSearch.ts`
- Modify: `frontend/src/pages/Farmer/FarmerPage.tsx`

**Interfaces:**
- Produces: `useFarmerSearch(basePath?: '/' | '/wydarzenia')` — `go()` nawiguje do podanej bazy (domyślnie `/`).

- [ ] **Step 1: Parametryzuj bazę nawigacji w `useFarmerSearch`**

W `frontend/src/pages/Farmer/useFarmerSearch.ts`:

1. Zmień sygnaturę hooka:

```ts
// było: export const useFarmerSearch = () => {
export const useFarmerSearch = (basePath: '/' | '/wydarzenia' = '/') => {
```

2. W funkcji `go` użyj `basePath` zamiast literału `/`:

```ts
  const go = (q: string, p: PendingPoint | null) => {
    const sp = new URLSearchParams();
    if (q) sp.set('q', q);
    if (p) {
      sp.set('lat', String(p.lat));
      sp.set('lng', String(p.lng));
      sp.set('loc', p.label);
      sp.set('km', String(DEFAULT_KM));
    }
    const s = sp.toString();
    navigate(s ? `${basePath}?${s}` : basePath);
  };
```

> `setFromGps` i `submit` wołają `go(...)`, więc zmiana obejmuje wszystkie ścieżki (Enter/„Szukaj", wybór miejsca, GPS). Parametry (`q,lat,lng,loc,km`) są identyczne z tymi, które czyta `parseEventSearchParams`.

- [ ] **Step 2: Przekaż aktywną zakładkę w `FarmerPage`**

W `frontend/src/pages/Farmer/FarmerPage.tsx` zmień inicjalizację hooka tak, by zależała od `tab`. `tab` jest deklarowany w linii ~35 (`const [tab, setTab] = useState<'offers' | 'events'>('offers');`), a `useFarmerSearch` wołany jest w linii ~33 — przenieś wywołanie `useFarmerSearch` PONIŻEJ deklaracji `tab`:

```tsx
  const [reviewsOpen, setReviewsOpen] = useState(false);
  const [tab, setTab] = useState<'offers' | 'events'>('offers');
  const search = useFarmerSearch(tab === 'events' ? '/wydarzenia' : '/');
```

I usuń wcześniejsze wywołanie `const search = useFarmerSearch();` (to z linii ~33), żeby nie było zduplikowane.

> Hooki muszą być wołane bezwarunkowo i w stałej kolejności — przeniesienie poniżej `useState(tab)` jest bezpieczne (oba to wywołania na top-levelu komponentu, kolejność stała między renderami).

- [ ] **Step 3: Weryfikacja + checkpoint**

Run: `cd frontend && npx tsc -b && npm run lint && npm run build`
Expected: brak błędów, build OK. Checkpoint do akceptacji autora (autor weryfikuje: na stronie gospodarstwa przełączenie na „Wydarzenia" + wpisanie w wyszukiwarkę + „Szukaj" → ląduje na `/wydarzenia?...`; na „Oferty" → na `/?...`).

---

## Self-review (wykonane przy pisaniu planu)

**Pokrycie specu:**
- Backend endpoint + zapytanie z filtrami (fraza/status/data/odległość) → Task 1–4. ✅
- Status liczony z dat, OR po wybranych → `eventStatusesWhere` (Task 1). ✅
- Odległość po lokalizacji organizatora (Haversine na `u.loc_lat/lng`) → `EVENT_HAVERSINE_KM` (Task 2). ✅
- Porządek stały po `SORT_KEY`, zakończone na dole → współdzielony `SORT_KEY` (Task 1, 3). ✅
- Strona `/wydarzenia` z hero+filtry+siatka+„Pokaż więcej" → Task 8, 12, 13. ✅
- Filtry: status (checkboxy, domyślnie Obecne+Nadchodzące), zakres dat + presety „Dziś"/„Najbliższe 7 dni", odległość → Task 5, 6, 12. ✅
- Presety: stan derywowany (`matchPreset`), toggle-off, ręczna edycja gasi preset → Task 6, 12. ✅
- Wspólny `EventCard` z `showOrganizer` → Task 9. ✅
- Wyszukiwarka gospodarstwa respektuje zakładkę → Task 14. ✅
- i18n `events.*` → Task 10 (+ reużycie `account.events.filter.*`/`status.*`/`attendeeCount`). ✅
- Routing `/wydarzenia` już istnieje → bez zmian (potwierdzone). ✅
- Reużycie `OffersPage.module.css`, `HeroSearchBar`, `useGeoPoint`, `LoadMoreButton`, `usePaginatedList` → Task 7, 11, 12, 13. ✅

**Spójność typów:** `AppliedEventFilters` (Task 5) używany przez `getPublicEvents` (Task 4), `useEventCatalog` (Task 8). `EventPendingState` (Task 5) przez `EventsFilters` (Task 12) i `EventsPage` (Task 13). `EventCatalogFilters` (Task 2) przez `list_public_events` (Task 3) i endpoint (Task 4). `GeoApplied` (Task 7) akceptuje `AppliedEventFilters` (brak `sort`) i `AppliedFilters` (`sort`). Nazwy helperów spójne (`isDefaultStatuses`, `hasAnyEventFilter`, `matchPreset`, `presetRange`, `eventStatusesWhere`, `eventSortKeyCursorWhere`, `SORT_KEY`).

**Kolejność zależności:** Task 4 Step 3 (frontend API) zależy od Task 5 — odnotowane w treści Task 4. Reszta liniowa.
