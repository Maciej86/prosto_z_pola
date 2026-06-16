# Paginacja kursorowa list konta — plan wdrożenia

> **Dla wykonawcy:** WYMAGANY SUB-SKILL: `superpowers:subagent-driven-development` (zalecane) lub
> `superpowers:executing-plans`, by realizować ten plan zadanie po zadaniu. Kroki używają `- [ ]`.
> **Commity:** wg CLAUDE.md commituje AUTOR po review — kroki „Checkpoint" to moment na jego review,
> nie `git commit` przez agenta.

**Goal:** Spaginować kursorem (15/stronę) cztery listy konta — `reservations/mine`, `reservations/incoming`,
`reviews/about-me`, `reviews/mine` — z przyciskiem „Pokaż więcej", odciążając też Przegląd.

**Architecture:** Backend zwraca `{ items, nextCursor }` z nieprzezroczystym kursorem `(sortValue,id)`;
zapytania pobierają `limit+1` (wykrycie kolejnej strony). Front: reużywalny hook `usePaginatedList`
złożony po dwie instancje w `useReservations`/`useReviews`; przycisk „Pokaż więcej" z `frontend-design`.

**Tech Stack:** Express + mysql2 (surowy SQL), React + Mantine + TypeScript, i18next, vitest.

Spec: `docs/superpowers/specs/2026-06-16-paginacja-list-konta-design.md`.

---

## Mapa plików

**Backend — nowe:**
- `backend/src/lib/cursor.ts` — kodowanie/dekodowanie kursora + typ `Page<T>`.
- `backend/src/lib/__test/cursor.test.ts` — test jednostkowy.

**Backend — modyfikowane:**
- `backend/src/query/reservations/reservation_select.ts` — helper `buildReservationPage`.
- `backend/src/query/reservations/list_customer_reservations.ts` — paginacja.
- `backend/src/query/reservations/list_farmer_reservations.ts` — paginacja.
- `backend/src/query/reviews/review_select.ts` — `updated_at AS sortAt` + helper `buildReviewPage`.
- `backend/src/query/reviews/list_reviews_about.ts` — paginacja.
- `backend/src/query/reviews/list_reviews_by.ts` — paginacja.
- `backend/src/routes/reservations_api.ts` — parsowanie `?cursor/?limit` (2 trasy).
- `backend/src/routes/reviews_api.ts` — parsowanie `?cursor/?limit` (2 trasy).

**Frontend — nowe:**
- `frontend/src/pages/Account/shared/usePaginatedList.ts` — reużywalny hook paginacji.
- `frontend/src/pages/Account/shared/LoadMoreButton.tsx` — przycisk „Pokaż więcej" (frontend-design).

**Frontend — modyfikowane:**
- `frontend/src/types/models.ts` — typ `Page<T>`.
- `frontend/src/api/client.ts` — helper `pageQuery`.
- `frontend/src/api/reservations.ts` — `listMyReservations`/`listIncomingReservations` z kursorem.
- `frontend/src/api/reviews.ts` — `listReviewsAboutMe`/`listReviewsByMe` z kursorem.
- `frontend/src/pages/Account/reservations/useReservations.ts` — dwie instancje `usePaginatedList`.
- `frontend/src/pages/Account/reviews/useReviews.ts` — dwie instancje `usePaginatedList`.
- `frontend/src/pages/Account/reservations/ReservationsPage.tsx` — „Pokaż więcej" pod listami.
- `frontend/src/pages/Account/reviews/ReviewsPage.tsx` — „Pokaż więcej" pod listami.
- `frontend/src/pages/Account/overview/OverviewPage.tsx` — `pageSize: 6`, `.items`/`hasMore`.
- `frontend/src/core/locale/locale.ts` — klucze `loadMore`.

---

## Task 1: Lib kursora + typ Page

**Files:**
- Create: `backend/src/lib/cursor.ts`
- Test: `backend/src/lib/__test/cursor.test.ts`

- [ ] **Step 1: Napisz test (`backend/src/lib/__test/cursor.test.ts`)**

```ts
import { describe, it, expect } from 'vitest';
import { encodeCursor, decodeCursor } from '../cursor.js';

describe('cursor', () => {
  it('round-trip: encode → decode zwraca te same wartości', () => {
    const raw = encodeCursor('2026-06-16T07:00:00.000Z', 42);
    expect(decodeCursor(raw)).toEqual({ value: '2026-06-16T07:00:00.000Z', id: 42 });
  });

  it('zepsute wejście → null (traktujemy jak brak kursora)', () => {
    expect(decodeCursor('')).toBeNull();
    expect(decodeCursor('!!!nie-base64!!!@@@')).toBeNull();
    expect(decodeCursor(encodeCursor('x', Number.NaN))).toBeNull();
  });

  it('value z separatorem | nie psuje dekodowania (id z końca)', () => {
    const raw = encodeCursor('a|b|c', 7);
    expect(decodeCursor(raw)).toEqual({ value: 'a|b|c', id: 7 });
  });
});
```

- [ ] **Step 2: Uruchom test — ma NIE przejść**

Run: `cd backend && npx vitest run src/lib/__test/cursor.test.ts`
Expected: FAIL („Cannot find module '../cursor.js'" / brak eksportów).

- [ ] **Step 3: Implementacja (`backend/src/lib/cursor.ts`)**

```ts
/** Nieprzezroczysty kursor paginacji: znacznik ostatniego rekordu (wartość sortująca + id). */
export interface Cursor {
  value: string; // wartość kolumny sortującej (ISO timestamp) ostatniego rekordu
  id: number;
}

/** Strona wyników: pozycje + kursor następnej strony (null = koniec). */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Koduje (value,id) na base64url. `value` to ISO timestamp; id z końca po ostatnim `|`. */
export const encodeCursor = (value: string, id: number): string =>
  Buffer.from(`${value}|${id}`, 'utf8').toString('base64url');

/** Dekoduje kursor; zepsute/puste wejście → null (wołający traktuje jak pierwszą stronę). */
export const decodeCursor = (raw: string): Cursor | null => {
  if (!raw) return null;
  try {
    const decoded = Buffer.from(raw, 'base64url').toString('utf8');
    const sep = decoded.lastIndexOf('|');
    if (sep === -1) return null;
    const value = decoded.slice(0, sep);
    const id = Number(decoded.slice(sep + 1));
    if (!value || !Number.isInteger(id)) return null;
    return { value, id };
  } catch {
    return null;
  }
};
```

- [ ] **Step 4: Uruchom test — ma przejść**

Run: `cd backend && npx vitest run src/lib/__test/cursor.test.ts`
Expected: PASS (3 testy).

- [ ] **Step 5: Checkpoint** — autor review + commit. Cały backend: `cd backend && npx tsc --noEmit` (exit 0).

---

## Task 2: Paginacja zapytań rezerwacji

**Files:**
- Modify: `backend/src/query/reservations/reservation_select.ts` (dodaj `buildReservationPage`)
- Modify: `backend/src/query/reservations/list_customer_reservations.ts`
- Modify: `backend/src/query/reservations/list_farmer_reservations.ts`

- [ ] **Step 1: Helper strony w `reservation_select.ts`**

Dodaj na końcu pliku (po `mapReservationRows`):

```ts
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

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

/** Klamruje limit żądania do bezpiecznego zakresu. */
export const clampLimit = (limit: number): number => Math.min(Math.max(Math.trunc(limit) || 15, 1), 50);
```

Uwaga: `ReservationDbRow.createdAt` jest typu `string | Date` (mysql2 zwraca Date) — `new Date(...)` działa dla obu.

- [ ] **Step 2: `list_customer_reservations.ts` — pełna nowa treść**

```ts
import { pool } from '../../db/pool.js';
import {
  RESERVATION_SELECT,
  buildReservationPage,
  reservationCursorWhere,
  clampLimit,
  type ReservationDbRow,
  type ReservationRow,
} from './reservation_select.js';
import type { Cursor, Page } from '../../lib/cursor.js';

/** Rezerwacje danego KLIENTA (panel klienta), najnowsze pierwsze, stronami po `limit`. */
export const list_customer_reservations = async (
  customerId: number,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<ReservationRow>> => {
  const lim = clampLimit(limit);
  const cur = reservationCursorWhere(cursor);
  const [rows] = await pool.execute<ReservationDbRow[]>(
    `${RESERVATION_SELECT}
      WHERE r.customer_id = :customerId${cur.sql}
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT ${lim + 1}`,
    { customerId, ...cur.params },
  );
  return buildReservationPage(rows, lim);
};
```

- [ ] **Step 3: `list_farmer_reservations.ts` — pełna nowa treść**

```ts
import { pool } from '../../db/pool.js';
import {
  RESERVATION_SELECT,
  buildReservationPage,
  reservationCursorWhere,
  clampLimit,
  type ReservationDbRow,
  type ReservationRow,
} from './reservation_select.js';
import type { Cursor, Page } from '../../lib/cursor.js';

/** Rezerwacje OD klientów do ofert danego ROLNIKA, najnowsze pierwsze, stronami po `limit`. */
export const list_farmer_reservations = async (
  farmerId: number,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<ReservationRow>> => {
  const lim = clampLimit(limit);
  const cur = reservationCursorWhere(cursor);
  const [rows] = await pool.execute<ReservationDbRow[]>(
    `${RESERVATION_SELECT}
      WHERE o.seller_id = :farmerId${cur.sql}
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT ${lim + 1}`,
    { farmerId, ...cur.params },
  );
  return buildReservationPage(rows, lim);
};
```

- [ ] **Step 4: tsc** — `cd backend && npx tsc --noEmit` (exit 0). (Trasy jeszcze stare → zmienią się w Task 4; tsc przejdzie, bo trasy wołają z domyślnymi argami.)

- [ ] **Step 5: Checkpoint** — autor review.

---

## Task 3: Paginacja zapytań opinii

**Files:**
- Modify: `backend/src/query/reviews/review_select.ts` (dodaj `sortAt` + `buildReviewPage`)
- Modify: `backend/src/query/reviews/list_reviews_about.ts`
- Modify: `backend/src/query/reviews/list_reviews_by.ts`

- [ ] **Step 1: `review_select.ts` — dodaj `updated_at` do SELECT i DbRow**

W `REVIEW_SELECT` zmień ostatnią linię SELECT-a, dokładając `sortAt` (pole tylko-kursorowe):

```ts
         rv.author_id AS authorId, a.display_name AS authorName,
         rv.created_at AS createdAt, rv.updated_at AS sortAt
```

W `ReviewDbRow` dodaj pole:

```ts
  createdAt: string | Date;
  sortAt: string | Date;
```

(`mapReviewRow` zostaje bez zmian — ignoruje `sortAt`.)

- [ ] **Step 2: `review_select.ts` — helpery na końcu pliku**

```ts
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

/** Strona opinii z surowych wierszy (sort: updated_at DESC, id DESC). `rows` ma do limit+1. */
export const buildReviewPage = (rows: ReviewDbRow[], limit: number): Page<ReviewRow> => {
  const hasMore = rows.length > limit;
  const kept = hasMore ? rows.slice(0, limit) : rows;
  const items = kept.map(mapReviewRow);
  const last = kept[kept.length - 1];
  const nextCursor =
    hasMore && last ? encodeCursor(new Date(last.sortAt).toISOString(), last.id) : null;
  return { items, nextCursor };
};

/** Fragment WHERE + parametry dla kursora opinii (sort: updated_at). */
export const reviewCursorWhere = (
  cursor: Cursor | null,
): { sql: string; params: Record<string, unknown> } => {
  if (!cursor) return { sql: '', params: {} };
  return {
    sql: ' AND (rv.updated_at < :cv OR (rv.updated_at = :cv AND rv.id < :cid))',
    params: { cv: new Date(cursor.value), cid: cursor.id },
  };
};
```

- [ ] **Step 3: `list_reviews_about.ts` — pełna nowa treść**

```ts
import { pool } from '../../db/pool.js';
import {
  REVIEW_SELECT,
  buildReviewPage,
  reviewCursorWhere,
  type ReviewDbRow,
  type ReviewRow,
} from './review_select.js';
import { clampLimit } from '../reservations/reservation_select.js';
import type { Cursor, Page } from '../../lib/cursor.js';

/** Opinie napisane O danym rolniku, najnowsze pierwsze, stronami po `limit`. */
export const list_reviews_about = async (
  farmerId: number,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<ReviewRow>> => {
  const lim = clampLimit(limit);
  const cur = reviewCursorWhere(cursor);
  const [rows] = await pool.execute<ReviewDbRow[]>(
    `${REVIEW_SELECT}
      WHERE rv.farmer_id = :farmerId${cur.sql}
      ORDER BY rv.updated_at DESC, rv.id DESC
      LIMIT ${lim + 1}`,
    { farmerId, ...cur.params },
  );
  return buildReviewPage(rows, lim);
};
```

- [ ] **Step 4: `list_reviews_by.ts` — pełna nowa treść**

```ts
import { pool } from '../../db/pool.js';
import {
  REVIEW_SELECT,
  buildReviewPage,
  reviewCursorWhere,
  type ReviewDbRow,
  type ReviewRow,
} from './review_select.js';
import { clampLimit } from '../reservations/reservation_select.js';
import type { Cursor, Page } from '../../lib/cursor.js';

/** Opinie napisane PRZEZ danego użytkownika, najnowsze pierwsze, stronami po `limit`. */
export const list_reviews_by = async (
  authorId: number,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<ReviewRow>> => {
  const lim = clampLimit(limit);
  const cur = reviewCursorWhere(cursor);
  const [rows] = await pool.execute<ReviewDbRow[]>(
    `${REVIEW_SELECT}
      WHERE rv.author_id = :authorId${cur.sql}
      ORDER BY rv.updated_at DESC, rv.id DESC
      LIMIT ${lim + 1}`,
    { authorId, ...cur.params },
  );
  return buildReviewPage(rows, lim);
};
```

Uwaga: `clampLimit` importujemy z `reservation_select.ts` (jedno źródło). Jeśli wolisz, przenieś
`clampLimit` do `lib/cursor.ts` — wtedy oba moduły importują z `lib`. (Dla planu zostaje w reservation_select.)

- [ ] **Step 5: tsc** — `cd backend && npx tsc --noEmit` (exit 0).

- [ ] **Step 6: Checkpoint** — autor review.

---

## Task 4: Trasy backendu — parsowanie cursor/limit

**Files:**
- Modify: `backend/src/routes/reservations_api.ts:54-72` (trasy `/mine`, `/incoming`)
- Modify: `backend/src/routes/reviews_api.ts:18-38` (trasy `/about-me`, `/mine`)

- [ ] **Step 1: Helper parsowania + import w `reservations_api.ts`**

Na górze pliku dodaj import:

```ts
import { decodeCursor } from '../lib/cursor.js';
```

Tuż przed pierwszą trasą list dodaj helper (lokalny):

```ts
/** Czyta `?cursor` i `?limit` z query (limit walidowany w warstwie zapytań). */
const pageArgs = (req: import('express').Request) => ({
  cursor: decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : ''),
  limit: Number(req.query.limit) || 15,
});
```

- [ ] **Step 2: Podmień obie trasy rezerwacji**

```ts
reservationsApi.get('/mine', requireAuth, async (req, res) => {
  try {
    const { cursor, limit } = pageArgs(req);
    res.json(ok('', await list_customer_reservations(req.user!.id, cursor, limit)));
  } catch (error) {
    logger.error('Błąd GET /reservations/mine', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

reservationsApi.get('/incoming', requireAuth, requireFarmer, async (req, res) => {
  try {
    const { cursor, limit } = pageArgs(req);
    res.json(ok('', await list_farmer_reservations(req.user!.id, cursor, limit)));
  } catch (error) {
    logger.error('Błąd GET /reservations/incoming', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 3: To samo w `reviews_api.ts`** — dodaj `import { decodeCursor } from '../lib/cursor.js';`, ten sam helper `pageArgs`, i podmień:

```ts
reviewsApi.get('/about-me', async (req, res) => {
  try {
    const { cursor, limit } = pageArgs(req);
    res.json(ok('', await list_reviews_about(req.user!.id, cursor, limit)));
  } catch (error) {
    logger.error('Błąd GET /reviews/about-me', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

reviewsApi.get('/mine', async (req, res) => {
  try {
    const { cursor, limit } = pageArgs(req);
    res.json(ok('', await list_reviews_by(req.user!.id, cursor, limit)));
  } catch (error) {
    logger.error('Błąd GET /reviews/mine', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 4: tsc + istniejące testy** — `cd backend && npx tsc --noEmit && npx vitest run` (exit 0, 75 testów: 72 + 3 z Task 1).

- [ ] **Step 5: Weryfikacja behawioralna paginacji (dev DB)**

Zasiej >15 rezerwacji dla konta testowego i sprawdź strony. Skrypt (uruchom z `backend/`, potem usuń plik):

```ts
// backend/page_probe.ts — sonda paginacji; usuń po użyciu
import { list_customer_reservations } from './src/query/reservations/list_customer_reservations.js';
import { pool } from './src/db/pool.js';
const run = async () => {
  // zakładamy istniejące rezerwacje testera; jeśli <16, dosadź ręcznie wcześniej.
  const ids: number[] = [];
  let cursor: { value: string; id: number } | null = null;
  for (let p = 0; p < 5; p++) {
    const page = await list_customer_reservations(/* customerId */ 22, cursor, 15);
    ids.push(...page.items.map((r) => r.id));
    if (!page.nextCursor) break;
    // dekoduj nextCursor jak serwer (base64url "value|id")
    const dec = Buffer.from(page.nextCursor, 'base64url').toString('utf8');
    const sep = dec.lastIndexOf('|');
    cursor = { value: dec.slice(0, sep), id: Number(dec.slice(sep + 1)) };
  }
  const dup = ids.length !== new Set(ids).size;
  console.log(`pobrano ${ids.length} id, duplikaty: ${dup}`);
  await pool.end();
};
run().catch((e) => { console.error(e); process.exit(1); });
```

Run: `cd backend && node_modules/.bin/tsx page_probe.ts` (podmień `22` na realne `customer_id` z >15 rezerwacjami; sprawdź `SELECT customer_id, COUNT(*) FROM reservations GROUP BY customer_id`).
Expected: brak duplikatów (`duplikaty: false`), liczba id = liczba rezerwacji klienta. Po teście: `rm backend/page_probe.ts`.

- [ ] **Step 6: Checkpoint** — autor review. Backend gotowy; front od Task 5.

---

## Task 5: Frontend — typ Page, helper query, warstwa API

**Files:**
- Modify: `frontend/src/types/models.ts` (dodaj `Page<T>`)
- Modify: `frontend/src/api/client.ts` (dodaj `pageQuery`)
- Modify: `frontend/src/api/reservations.ts`
- Modify: `frontend/src/api/reviews.ts`

- [ ] **Step 1: `Page<T>` w `types/models.ts`** — dodaj pod istniejącym `export type { UnitForms };` (góra pliku):

```ts
/** Strona wyników z paginacji kursorowej (kształt 1:1 z backendem). */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
```

- [ ] **Step 2: `pageQuery` w `api/client.ts`** — dodaj eksport (obok `apiGet`):

```ts
/** Buduje query-string `?cursor=&limit=` (pomija puste). */
export const pageQuery = (cursor?: string, limit?: number): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (limit) p.set('limit', String(limit));
  const s = p.toString();
  return s ? `?${s}` : '';
};
```

- [ ] **Step 3: `api/reservations.ts` — zmień dwie funkcje list**

```ts
import { apiGet, apiPost, apiSend, pageQuery } from './client';
import type { Reservation, Page } from '../types/models';

/** Strona rezerwacji zalogowanego klienta. */
export const listMyReservations = (cursor?: string, limit?: number) =>
  apiGet<Page<Reservation>>(`/api/reservations/mine${pageQuery(cursor, limit)}`);

/** Strona rezerwacji od klientów do ofert zalogowanego rolnika. */
export const listIncomingReservations = (cursor?: string, limit?: number) =>
  apiGet<Page<Reservation>>(`/api/reservations/incoming${pageQuery(cursor, limit)}`);
```

(`getReservationByCode` i reszta — bez zmian.)

- [ ] **Step 4: `api/reviews.ts` — zmień dwie funkcje list**

```ts
import { apiGet, apiPost, pageQuery } from './client';
import type { Review, ReviewVerdict, Page } from '../types/models';

/** Strona opinii O zalogowanym użytkowniku. */
export const listReviewsAboutMe = (cursor?: string, limit?: number) =>
  apiGet<Page<Review>>(`/api/reviews/about-me${pageQuery(cursor, limit)}`);

/** Strona opinii napisanych PRZEZ zalogowanego użytkownika. */
export const listReviewsByMe = (cursor?: string, limit?: number) =>
  apiGet<Page<Review>>(`/api/reviews/mine${pageQuery(cursor, limit)}`);
```

(`getMyReviewForFarmer`, `upsertReview` — bez zmian.)

- [ ] **Step 5: tsc** — `cd frontend && npx tsc --noEmit`. Expected: BŁĘDY w `useReservations.ts`/`useReviews.ts` (wołają stare API zwracające tablicę) — to oczekiwane, naprawimy w Task 7-8. Zanotuj, że błędy są tylko w tych dwóch hookach.

- [ ] **Step 6: Checkpoint** — autor review.

---

## Task 6: Frontend — reużywalny hook `usePaginatedList`

**Files:**
- Create: `frontend/src/pages/Account/shared/usePaginatedList.ts`

- [ ] **Step 1: Implementacja**

```ts
import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../../api/client';
import type { Page } from '../../../types/models';

export interface PaginatedList<T> {
  items: T[];
  loading: boolean; // pierwsza strona
  loadingMore: boolean; // „Pokaż więcej" w toku
  hasMore: boolean;
  loadMore: () => void;
  patch: (updater: (items: T[]) => T[]) => void; // optymistyczna podmiana w załadowanych
}

/**
 * Lista paginowana kursorem. `fetchPage(cursor?)` zwraca stronę z API; MUSI być stabilny
 * (useCallback w wołającym), bo jego zmiana = świadomy reload pierwszej strony. `enabled:false`
 * → nic nie pobiera (lista, której rola nie ma). `patch` służy optymistycznym zmianom statusu.
 */
export const usePaginatedList = <T>(
  fetchPage: (cursor?: string) => Promise<Page<T>>,
  { enabled = true }: { enabled?: boolean } = {},
): PaginatedList<T> => {
  const { t } = useTranslation();
  const [items, setItems] = useState<T[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);

  const showError = useCallback(
    (e: unknown) =>
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      }),
    [t],
  );

  // pierwsza strona (reload przy zmianie fetchPage/enabled)
  useEffect(() => {
    if (!enabled) {
      setItems([]);
      setNextCursor(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const page = await fetchPage();
        if (cancelled) return;
        setItems(page.items);
        setNextCursor(page.nextCursor);
      } catch (e) {
        if (!cancelled) showError(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, fetchPage, showError]);

  const loadMore = useCallback(() => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    void (async () => {
      try {
        const page = await fetchPage(nextCursor);
        setItems((prev) => [...prev, ...page.items]);
        setNextCursor(page.nextCursor);
      } catch (e) {
        showError(e);
      } finally {
        setLoadingMore(false);
      }
    })();
  }, [nextCursor, loadingMore, fetchPage, showError]);

  const patch = useCallback((updater: (items: T[]) => T[]) => setItems(updater), []);

  return { items, loading, loadingMore, hasMore: nextCursor !== null, loadMore, patch };
};
```

- [ ] **Step 2: tsc** — `cd frontend && npx tsc --noEmit` (poza znanymi błędami w useReservations/useReviews z Task 5).

- [ ] **Step 3: Checkpoint** — autor review.

---

## Task 7: Frontend — `useReservations` na dwóch `usePaginatedList`

**Files:**
- Modify: `frontend/src/pages/Account/reservations/useReservations.ts`

- [ ] **Step 1: Pełna nowa treść `useReservations.ts`**

```ts
import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import type { Reservation, ReservationStatus } from '../../../types/models';
import {
  cancelReservation,
  confirmReservation,
  fulfillReservation,
  listIncomingReservations,
  listMyReservations,
  rejectReservation,
} from '../../../api/reservations';
import { ApiError, type ApiEnvelope } from '../../../api/client';
import { useRole } from '../../../core/auth/useRole';
import { usePaginatedList } from '../shared/usePaginatedList';

/** Rodzaj nieodwracalnej akcji wymagającej potwierdzenia w modalu. */
export type ConfirmKind = 'reject' | 'cancel';
export interface ConfirmTarget {
  reservation: Reservation;
  kind: ConfirmKind;
}

/**
 * Logika rezerwacji na realnym API z paginacją kursorową. Rolnik ma dwie listy: `incoming`
 * (zgłoszenia od klientów) i `mine` (własne zakupy); klient tylko `mine`. Każda lista to
 * `usePaginatedList` (items/hasMore/loadMore/loadingMore + `patch` do optymistycznych zmian
 * statusu). `pageSize` parametryzowalny — Przegląd używa małej strony do podglądu.
 */
export const useReservations = ({ pageSize = 15 }: { pageSize?: number } = {}) => {
  const { t } = useTranslation();
  const { isFarmer } = useRole();

  const fetchIncoming = useCallback(
    (cursor?: string) => listIncomingReservations(cursor, pageSize),
    [pageSize],
  );
  const fetchMine = useCallback(
    (cursor?: string) => listMyReservations(cursor, pageSize),
    [pageSize],
  );

  const incoming = usePaginatedList<Reservation>(fetchIncoming, { enabled: isFarmer });
  const mine = usePaginatedList<Reservation>(fetchMine);

  const loading = incoming.loading || mine.loading;
  const [busyId, setBusyId] = useState<number | null>(null);
  const [qrReservation, setQrReservation] = useState<Reservation | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);

  // dany id istnieje tylko w jednej liście — podmiana w obu jest bezpieczna
  const patchStatus = useCallback(
    (id: number, status: ReservationStatus) => {
      const map = (l: Reservation[]) => l.map((r) => (r.id === id ? { ...r, status } : r));
      incoming.patch(map);
      mine.patch(map);
    },
    [incoming.patch, mine.patch],
  );

  const runAction = useCallback(
    async (id: number, call: () => Promise<ApiEnvelope<null>>, newStatus: ReservationStatus) => {
      setBusyId(id);
      try {
        const env = await call();
        patchStatus(id, newStatus);
        notifications.show({ color: 'green', message: t(env.message as never) });
      } catch (e) {
        notifications.show({
          color: 'red',
          message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
        });
      } finally {
        setBusyId(null);
      }
    },
    [patchStatus, t],
  );

  const confirm = useCallback(
    (id: number) => runAction(id, () => confirmReservation(id), 'confirmed'),
    [runAction],
  );

  // „Oznacz odebrane" = fulfill po kodzie (jak skan QR). Dotyczy listy przychodzącej.
  const pickup = useCallback(
    (id: number) => {
      const r = incoming.items.find((x) => x.id === id);
      if (r) void runAction(id, () => fulfillReservation(r.code), 'fulfilled');
    },
    [incoming.items, runAction],
  );

  // Odrzucenie/wycofanie są nieodwracalne → najpierw modal.
  const openConfirm = useCallback(
    (kind: ConfirmKind) => (id: number) => {
      const reservation = [...incoming.items, ...mine.items].find((r) => r.id === id);
      if (reservation) setConfirmTarget({ reservation, kind });
    },
    [incoming.items, mine.items],
  );
  const requestReject = useCallback((id: number) => openConfirm('reject')(id), [openConfirm]);
  const requestCancel = useCallback((id: number) => openConfirm('cancel')(id), [openConfirm]);
  const dismissConfirm = useCallback(() => setConfirmTarget(null), []);
  const runConfirm = useCallback(async () => {
    if (!confirmTarget) return;
    const { reservation, kind } = confirmTarget;
    if (kind === 'reject')
      await runAction(reservation.id, () => rejectReservation(reservation.id), 'rejected');
    else await runAction(reservation.id, () => cancelReservation(reservation.id), 'cancelled');
    setConfirmTarget(null);
  }, [confirmTarget, runAction]);

  const openQr = useCallback((r: Reservation) => setQrReservation(r), []);
  const closeQr = useCallback(() => setQrReservation(null), []);

  return {
    isFarmer,
    incoming, // PaginatedList<Reservation>: { items, hasMore, loadMore, loadingMore, ... }
    mine,
    loading,
    busyId,
    qrReservation,
    openQr,
    closeQr,
    confirm,
    requestReject,
    requestCancel,
    dismissConfirm,
    runConfirm,
    confirmTarget,
    pickup,
  };
};
```

- [ ] **Step 2: tsc** — błędy przeniosą się do `ReservationsPage.tsx`/`OverviewPage.tsx` (używają `res.incoming` jako tablicy) — naprawimy w Task 9-10.

- [ ] **Step 3: Checkpoint** — autor review.

---

## Task 8: Frontend — `useReviews` na dwóch `usePaginatedList`

**Files:**
- Modify: `frontend/src/pages/Account/reviews/useReviews.ts`

- [ ] **Step 1: Pełna nowa treść `useReviews.ts`**

```ts
import { useCallback } from 'react';
import type { Review } from '../../../types/models';
import { listReviewsAboutMe, listReviewsByMe } from '../../../api/reviews';
import { useRole } from '../../../core/auth/useRole';
import { usePaginatedList } from '../shared/usePaginatedList';

/**
 * Logika zakładki Opinie (realne API, paginacja kursorowa). Rolnik: dwie listy (o mnie /
 * przeze mnie), klient: jedna (przeze mnie). Każda to `usePaginatedList`.
 */
export const useReviews = ({ pageSize = 15 }: { pageSize?: number } = {}) => {
  const { isFarmer } = useRole();

  const fetchAbout = useCallback(
    (cursor?: string) => listReviewsAboutMe(cursor, pageSize),
    [pageSize],
  );
  const fetchByMe = useCallback((cursor?: string) => listReviewsByMe(cursor, pageSize), [pageSize]);

  const aboutMe = usePaginatedList<Review>(fetchAbout, { enabled: isFarmer });
  const byMe = usePaginatedList<Review>(fetchByMe);

  return { isFarmer, aboutMe, byMe, loading: aboutMe.loading || byMe.loading };
};
```

- [ ] **Step 2: tsc** — błędy przeniosą się do `ReviewsPage.tsx` (Task 10).

- [ ] **Step 3: Checkpoint** — autor review.

---

## Task 9: Frontend — przycisk „Pokaż więcej" (frontend-design)

**Files:**
- Create: `frontend/src/pages/Account/shared/LoadMoreButton.tsx`
- Modify: `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: Klucze i18n w `locale.ts`** — w obiekcie `account.reservations` i `account.reviews`
dodaj (każdy moduł osobno, wg konwencji CLAUDE.md):

```ts
// pod account.reservations.tabs:
loadMore: "Pokaż więcej",
// pod account.reviews.tabs (analogicznie):
loadMore: "Pokaż więcej",
```

- [ ] **Step 2: Komponent `LoadMoreButton.tsx` — UŻYJ skilla `frontend-design`**

Wywołaj `frontend-design`, by zbudować dopracowany przycisk spójny z estetyką editorial/organic
i kolorem `forest`. Kontrakt komponentu (props) MUSI być dokładnie taki (konsumują go strony):

```ts
interface LoadMoreButtonProps {
  hasMore: boolean;
  loading: boolean; // = list.loadingMore
  onClick: () => void;
  label: string; // t('account.<modul>.loadMore')
}
```

Zachowanie: gdy `!hasMore` → render `null`; w przeciwnym razie wyśrodkowany przycisk (`variant="subtle"`,
`color="forest"`) ze stanem `loading`. Fallback (gdyby frontend-design był niedostępny):

```tsx
import { Center, Button } from '@mantine/core';

interface LoadMoreButtonProps {
  hasMore: boolean;
  loading: boolean;
  onClick: () => void;
  label: string;
}

/** Przycisk doładowania kolejnej strony listy (paginacja kursorowa). */
export const LoadMoreButton = ({ hasMore, loading, onClick, label }: LoadMoreButtonProps) => {
  if (!hasMore) return null;
  return (
    <Center mt="md">
      <Button variant="subtle" color="forest" loading={loading} onClick={onClick}>
        {label}
      </Button>
    </Center>
  );
};
```

- [ ] **Step 3: tsc** — `cd frontend && npx tsc --noEmit` (komponent sam w sobie czysty).

- [ ] **Step 4: Checkpoint** — autor review.

---

## Task 10: Frontend — strony list i Przegląd

**Files:**
- Modify: `frontend/src/pages/Account/reservations/ReservationsPage.tsx`
- Modify: `frontend/src/pages/Account/reviews/ReviewsPage.tsx`
- Modify: `frontend/src/pages/Account/overview/OverviewPage.tsx`

- [ ] **Step 1: `ReservationsPage.tsx` — listy z `.items` + „Pokaż więcej"**

Dodaj import: `import { LoadMoreButton } from '../shared/LoadMoreButton';`. Zmień `incomingList`
i `purchasesList`, by używały `.items` i dokleiły przycisk:

```tsx
const purchasesList = (
  <>
    <ReservationList
      reservations={res.mine.items}
      perspective="customer"
      busyId={res.busyId}
      emptyMessage={t('account.reservations.empty.customer')}
      onShowQr={res.openQr}
      onCancel={res.requestCancel}
      onReview={(r) => review.open({ farmerId: r.farmerId, farmName: r.farmName ?? '' })}
    />
    <LoadMoreButton
      hasMore={res.mine.hasMore}
      loading={res.mine.loadingMore}
      onClick={res.mine.loadMore}
      label={t('account.reservations.loadMore')}
    />
  </>
);

const incomingList = (
  <>
    <ReservationList
      reservations={res.incoming.items}
      perspective="farmer"
      busyId={res.busyId}
      emptyMessage={t('account.reservations.empty.farmer')}
      onConfirm={res.confirm}
      onReject={res.requestReject}
      onPickup={res.pickup}
    />
    <LoadMoreButton
      hasMore={res.incoming.hasMore}
      loading={res.incoming.loadingMore}
      onClick={res.incoming.loadMore}
      label={t('account.reservations.loadMore')}
    />
  </>
);
```

(Reszta `ReservationsPage` — zakładki, modale — bez zmian.)

- [ ] **Step 2: `ReviewsPage.tsx` — `.items` + „Pokaż więcej"**

Dodaj import `LoadMoreButton`. Zmień destrukturyzację: `const { isFarmer, aboutMe, byMe, loading } = useReviews();`
(aboutMe/byMe to teraz `PaginatedList<Review>`). Każde `<ReviewList reviews={X} .../>` zmień na
`reviews={X.items}` i doklej pod nim przycisk. Przykład dla panelu „aboutMe":

```tsx
<Tabs.Panel value="aboutMe">
  <ReviewList
    reviews={aboutMe.items}
    perspective="aboutMe"
    emptyMessage={t('account.reviews.empty.aboutMe')}
  />
  <LoadMoreButton
    hasMore={aboutMe.hasMore}
    loading={aboutMe.loadingMore}
    onClick={aboutMe.loadMore}
    label={t('account.reviews.loadMore')}
  />
</Tabs.Panel>
```

Analogicznie panel „byMe" (`byMe.items` + `LoadMoreButton` z `byMe.*`) ORAZ klientowa pojedyncza
lista na dole (`reviews={byMe.items}` + `LoadMoreButton` z `byMe.*`).

- [ ] **Step 3: `OverviewPage.tsx` — mała strona podglądu**

Zmień wywołanie hooka i pochodne (linie ~29-31):

```tsx
const res = useReservations({ pageSize: 6 });
const review = useFarmerReview();
// Pulpit: rolnik widzi najnowsze zgłoszenia, klient — własne rezerwacje.
const list = res.isFarmer ? res.incoming : res.mine;
const recent = list.items.slice(0, RECENT_LIMIT);
const showSeeMore = list.items.length > RECENT_LIMIT || list.hasMore;
```

Zmień warunek przycisku „Zobacz wszystkie": `{showSeeMore && (` (zamiast `totalCount > RECENT_LIMIT`).
W `<ReservationList reservations={recent} ... />` zostaje `recent` (już tablica). Reszta bez zmian.

- [ ] **Step 4: Pełna weryfikacja** — `cd frontend && npx tsc --noEmit && npx eslint src && npx vite build` (wszystko exit 0). Backend: `cd backend && npx tsc --noEmit && npx vitest run` (75 testów).

- [ ] **Step 5: Weryfikacja w przeglądarce (AUTOR)** — wg pamięci „weryfikacja w przeglądarce = autor":
  zaloguj testera (rolnik), wejdź `/konto/rezerwacje` i `/konto/opinie`, sprawdź „Pokaż więcej"
  (doładowanie bez duplikatów), oraz `/konto` (pulpit pokazuje 5 + link). Front :5175, backend :4000.

- [ ] **Step 6: Checkpoint** — autor review + commit całości. Zaktualizuj `docs/dlug-techniczny.md`
  (pkt 5 pod-punkt 3 ✅) i `MEMORY.md`.

---

## Uwagi końcowe

- **Kształt odpowiedzi API** zmienia się z `T[]` na `{ items, nextCursor }` — między Task 4 a Task 10
  front jest chwilowo niespójny (tsc to pokaże). To normalne dla planu wielozadaniowego; spójność
  wraca po Task 10. Nie wdrażaj/nie commituj połowicznie do produkcji.
- **Pozostałe pod-punkty pkt 5** (notify, limit innych list) — poza zakresem; notify uznane za
  „w zasadzie niezbędne" w analizie wcześniej.
- **`pageSize: 6` na Przeglądzie** korzysta z `limit+1` (fetch 7) — `hasMore`/`length>5` poprawnie
  steruje linkiem „Zobacz wszystkie".
