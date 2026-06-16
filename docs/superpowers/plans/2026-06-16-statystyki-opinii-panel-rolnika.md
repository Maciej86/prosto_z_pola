# Statystyki reputacji w panelu rolnika — plan wdrożenia

> **Dla wykonawcy:** WYMAGANY SUB-SKILL: `superpowers:subagent-driven-development` (zalecane) lub
> `superpowers:executing-plans`. Kroki używają `- [ ]`. **Commity robi AUTOR po review** (CLAUDE.md) —
> „Checkpoint" = moment na review, nie `git commit` agenta.
> **Weryfikacja frontu: `tsc -b`** (nie `tsc --noEmit` — root tsconfig to solucja z references).

**Goal:** Pokazać rolnikowi reputację i skróty liczbowe: licznik łapek w nagłówku, trzy wypełnione boksy
nad rezerwacjami w Przeglądzie, oraz pasek statystyk + filtr werdyktu (z paginacją) nad listą opinii „o mnie".

**Architecture:** Jeden lekki endpoint `GET /api/account/overview` (rolnik) zasila kontekst
`AccountStatsProvider` w `AccountLayout` — nagłówek i strony (Przegląd, Opinie) czytają z niego (jeden fetch).
Filtr opinii to parametr `?filter` na istniejącym `list_reviews_about`; zmiana filtra re-inicjuje
`usePaginatedList` przez zależność `fetchPage`.

**Tech Stack:** Express + mysql2 (raw SQL), React + Mantine + TS, i18next.

Spec: `docs/superpowers/specs/2026-06-16-statystyki-opinii-panel-rolnika-design.md`.

---

## Mapa plików

**Backend — nowe:** `backend/src/query/account/get_farmer_overview.ts`
**Backend — modyfikowane:** `routes/account_api.ts` (trasa + import requireFarmer), `query/reviews/list_reviews_about.ts` (filtr), `routes/reviews_api.ts` (parsowanie `?filter`)
**Frontend — nowe:** `pages/Account/AccountStatsContext.tsx`
**Frontend — modyfikowane:** `api/account.ts`, `api/reviews.ts`, `pages/Account/AccountLayout.tsx`, `AccountProfileHeader.tsx`, `overview/OverviewPage.tsx`, `reviews/useReviews.ts`, `reviews/ReviewsPage.tsx`, `core/locale/locale.ts`

---

## Task 1: Backend — endpoint `GET /api/account/overview`

**Files:**
- Create: `backend/src/query/account/get_farmer_overview.ts`
- Modify: `backend/src/routes/account_api.ts`

- [ ] **Step 1: Zapytanie `get_farmer_overview.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Skróty liczbowe panelu rolnika: aktywne oferty, oczekujące rezerwacje, liczniki reputacji. */
export interface FarmerOverview {
  activeOffers: number;
  pendingReservations: number;
  reviewsUp: number;
  reviewsDown: number;
}

interface OverviewRow extends RowDataPacket {
  activeOffers: number;
  pendingReservations: number;
  reviewsUp: number;
  reviewsDown: number;
}

/** Jedno zapytanie: dwa podzapytania COUNT + denormalizowane liczniki z `users`. */
export const get_farmer_overview = async (farmerId: number): Promise<FarmerOverview> => {
  const [rows] = await pool.execute<OverviewRow[]>(
    `SELECT
       (SELECT COUNT(*) FROM offers WHERE seller_id = :id AND status = 'active') AS activeOffers,
       (SELECT COUNT(*) FROM reservations r JOIN offers o ON o.id = r.offer_id
          WHERE o.seller_id = :id AND r.status = 'pending') AS pendingReservations,
       u.thumbs_up   AS reviewsUp,
       u.thumbs_down AS reviewsDown
     FROM users u WHERE u.id = :id`,
    { id: farmerId },
  );
  const r = rows[0];
  return {
    activeOffers: Number(r?.activeOffers ?? 0),
    pendingReservations: Number(r?.pendingReservations ?? 0),
    reviewsUp: Number(r?.reviewsUp ?? 0),
    reviewsDown: Number(r?.reviewsDown ?? 0),
  };
};
```

- [ ] **Step 2: Trasa w `account_api.ts`**

Dodaj import (obok `requireAuth`):
```ts
import { requireAuth, requireFarmer } from '../middleware/require-auth.js';
import { get_farmer_overview } from '../query/account/get_farmer_overview.js';
```
Dodaj trasę (po `router.use(requireAuth);`, przed pozostałymi):
```ts
/** GET /api/account/overview — skróty liczbowe panelu (tylko rolnik). */
router.get('/overview', requireFarmer, async (req, res) => {
  try {
    res.json(ok('', await get_farmer_overview(req.user!.id)));
  } catch (error) {
    logger.error('Błąd GET /account/overview', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 3: tsc + testy** — `cd backend && npx tsc --noEmit && npx vitest run` (exit 0, 75 testów).

- [ ] **Step 4: Weryfikacja behawioralna** — `cd backend && node_modules/.bin/tsx -e "import('./src/query/account/get_farmer_overview.js').then(async m=>{console.log(await m.get_farmer_overview(/*farmerId tester*/15));process.exit(0)})"` (podmień ID na realnego rolnika z ofertami — `SELECT id FROM users WHERE role='farmer' LIMIT 5`). Oczekiwane: obiekt z 4 liczbami ≥ 0.

- [ ] **Step 5: Checkpoint** — autor review.

---

## Task 2: Backend — filtr opinii „o mnie"

**Files:**
- Modify: `backend/src/query/reviews/list_reviews_about.ts`
- Modify: `backend/src/routes/reviews_api.ts`

- [ ] **Step 1: `list_reviews_about.ts` — pełna nowa treść**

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

/** Filtr werdyktu listy opinii. */
export type ReviewFilter = 'all' | 'positive' | 'negative';

/** Fragment WHERE dla filtra werdyktu (pusty dla 'all'). */
const filterWhere = (filter: ReviewFilter): string =>
  filter === 'positive' ? " AND rv.rating = 'up'" : filter === 'negative' ? " AND rv.rating = 'down'" : '';

/** Opinie napisane O danym rolniku, najnowsze pierwsze, stronami; opcjonalny filtr werdyktu. */
export const list_reviews_about = async (
  farmerId: number,
  cursor: Cursor | null = null,
  limit = 15,
  filter: ReviewFilter = 'all',
): Promise<Page<ReviewRow>> => {
  const lim = clampLimit(limit);
  const cur = reviewCursorWhere(cursor);
  const [rows] = await pool.execute<ReviewDbRow[]>(
    `${REVIEW_SELECT}
      WHERE rv.farmer_id = :farmerId${filterWhere(filter)}${cur.sql}
      ORDER BY rv.updated_at DESC, rv.id DESC
      LIMIT ${lim + 1}`,
    { farmerId, ...cur.params },
  );
  return buildReviewPage(rows, lim);
};
```

- [ ] **Step 2: `reviews_api.ts` — parsowanie `?filter` w about-me**

Dodaj helper (obok `pageArgs`):
```ts
const reviewFilter = (req: import('express').Request): 'all' | 'positive' | 'negative' => {
  const f = req.query.filter;
  return f === 'positive' || f === 'negative' ? f : 'all';
};
```
Zmień trasę `about-me`:
```ts
reviewsApi.get('/about-me', async (req, res) => {
  try {
    const { cursor, limit } = pageArgs(req);
    res.json(ok('', await list_reviews_about(req.user!.id, cursor, limit, reviewFilter(req))));
  } catch (error) {
    logger.error('Błąd GET /reviews/about-me', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 3: tsc + testy** — `cd backend && npx tsc --noEmit && npx vitest run` (exit 0).

- [ ] **Step 4: Weryfikacja behawioralna** — na koncie z opiniami sprawdź, że `filter='positive'` zwraca tylko `verdict='up'`. Jeśli baza nie ma opinii, dosiej 1 pozytywną + 1 negatywną (UPDATE/INSERT do `reviews` dla pary autor‑rolnik z relacją `confirmed`), potem usuń. Oczekiwane: filtr ogranicza zbiór, kursor nadal bez duplikatów.

- [ ] **Step 5: Checkpoint** — autor review.

---

## Task 3: Frontend — warstwa API

**Files:**
- Modify: `frontend/src/api/account.ts`
- Modify: `frontend/src/api/reviews.ts`

- [ ] **Step 1: `api/account.ts` — typ + funkcja overview**

Dodaj na końcu pliku:
```ts
/** Skróty liczbowe panelu rolnika (GET /api/account/overview). */
export interface FarmerOverview {
  activeOffers: number;
  pendingReservations: number;
  reviewsUp: number;
  reviewsDown: number;
}

export const getFarmerOverview = () => apiGet<FarmerOverview>('/api/account/overview');
```

- [ ] **Step 2: `api/reviews.ts` — filtr w listReviewsAboutMe**

Zmień import i funkcję (reszta pliku bez zmian):
```ts
import { apiGet, apiPost, pageQuery } from './client';
import type { Review, ReviewVerdict, Page } from '../types/models';

/** Filtr werdyktu listy opinii „o mnie". */
export type ReviewFilter = 'all' | 'positive' | 'negative';

/** Strona opinii O zalogowanym użytkowniku (z opcjonalnym filtrem werdyktu). */
export const listReviewsAboutMe = (cursor?: string, limit?: number, filter: ReviewFilter = 'all') => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (limit) p.set('limit', String(limit));
  if (filter !== 'all') p.set('filter', filter);
  const qs = p.toString();
  return apiGet<Page<Review>>(`/api/reviews/about-me${qs ? `?${qs}` : ''}`);
};
```
(`listReviewsByMe` zostaje na `pageQuery`.)

- [ ] **Step 3: tsc -b** — `cd frontend && npx tsc -b` (exit 0).

- [ ] **Step 4: Checkpoint** — autor review.

---

## Task 4: Frontend — kontekst `AccountStatsProvider`

**Files:**
- Create: `frontend/src/pages/Account/AccountStatsContext.tsx`
- Modify: `frontend/src/pages/Account/AccountLayout.tsx`

- [ ] **Step 1: `AccountStatsContext.tsx`**

```tsx
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getFarmerOverview, type FarmerOverview } from '../../api/account';
import { useRole } from '../../core/auth/useRole';

interface AccountStatsValue extends FarmerOverview {
  loading: boolean;
  refresh: () => void;
}

const ZERO: FarmerOverview = { activeOffers: 0, pendingReservations: 0, reviewsUp: 0, reviewsDown: 0 };

const AccountStatsContext = createContext<AccountStatsValue>({ ...ZERO, loading: false, refresh: () => {} });

/** Hook: skróty liczbowe panelu rolnika (jedno źródło dla nagłówka, Przeglądu i Opinii). */
export const useAccountStats = (): AccountStatsValue => useContext(AccountStatsContext);

/**
 * Pobiera statystyki rolnika RAZ (przy montażu panelu) i udostępnia je przez kontekst.
 * Dla klienta nie pobiera (zera). `refresh()` do odświeżenia po akcjach zmieniających liczby.
 */
export const AccountStatsProvider = ({ children }: { children: ReactNode }) => {
  const { isFarmer } = useRole();
  const [stats, setStats] = useState<FarmerOverview>(ZERO);
  const [loading, setLoading] = useState(isFarmer);

  const load = useCallback(async (signal: { cancelled: boolean }) => {
    try {
      const data = await getFarmerOverview();
      if (!signal.cancelled) setStats(data);
    } catch {
      // ciche niepowodzenie — statystyki to dodatek, nie blokują panelu
    } finally {
      if (!signal.cancelled) setLoading(false);
    }
  }, []);

  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  // Klient: stan początkowy jest już poprawny (ZERO + loading=false dzięki useState(isFarmer)),
  // więc efekt NIE resetuje synchronicznie (uniknięcie react-hooks/set-state-in-effect). Pobranie
  // tylko dla rolnika; setState dopiero PO await (w `load`/finally) — lint-safe. `isFarmer` stabilne w sesji.
  useEffect(() => {
    if (!isFarmer) return;
    const signal = { cancelled: false };
    void load(signal);
    return () => {
      signal.cancelled = true;
    };
  }, [isFarmer, load, tick]);

  return (
    <AccountStatsContext.Provider value={{ ...stats, loading, refresh }}>
      {children}
    </AccountStatsContext.Provider>
  );
};
```

- [ ] **Step 2: Owinięcie w `AccountLayout.tsx`**

Dodaj import: `import { AccountStatsProvider } from './AccountStatsContext';`. Owiń zwracany `<AppShell>…</AppShell>` w `<AccountStatsProvider>…</AccountStatsProvider>` (provider na zewnątrz AppShell, by nagłówek w Navbar/Drawer i strony w Main miały dostęp):
```tsx
return (
  <AccountStatsProvider>
    <AppShell …>
      … (bez zmian wewnątrz) …
    </AppShell>
  </AccountStatsProvider>
);
```

- [ ] **Step 3: tsc -b + eslint** — `cd frontend && npx tsc -b && npx eslint src` (exit 0).

- [ ] **Step 4: Checkpoint** — autor review.

---

## Task 5: Frontend — licznik łapek w nagłówku

**Files:**
- Modify: `frontend/src/pages/Account/AccountProfileHeader.tsx`

- [ ] **Step 1: Użyj statystyk zamiast „—"**

Dodaj import: `import { useAccountStats } from './AccountStatsContext';`. W komponencie dodaj
`const stats = useAccountStats();`. Zmień blok reputacji:
```tsx
{isFarmer && (
  <Group gap={4} wrap="nowrap" c="dimmed">
    <ThumbsUp size={12} />
    <Text fz="xs">{stats.reviewsUp}</Text>
  </Group>
)}
```
(Zaktualizuj też komentarz „placeholder" w docstringu komponentu — reputacja jest już realna.)

- [ ] **Step 2: tsc -b** — exit 0.

- [ ] **Step 3: Checkpoint** — autor review.

---

## Task 6: Frontend — trzy boksy w Przeglądzie (nad rezerwacjami)

**Files:**
- Modify: `frontend/src/pages/Account/overview/OverviewPage.tsx`
- Modify: `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: i18n** — w `locale.ts`, w obiekcie `account.overview`, obok `cards`, dodaj:
```ts
reputationEmpty: "brak opinii",
```
(Etykiety `cards.offers/reservations/reputation` już istnieją.)

- [ ] **Step 2: Przebuduj boksy i przenieś nad rezerwacje (`OverviewPage.tsx`)**

Dodaj import: `import { useAccountStats } from '../AccountStatsContext';`. W komponencie dodaj
`const stats = useAccountStats();` oraz wyliczenie reputacji:
```tsx
const totalReviews = stats.reviewsUp + stats.reviewsDown;
const reputationLabel =
  totalReviews === 0
    ? t('account.overview.reputationEmpty')
    : `${Math.round((stats.reviewsUp / totalReviews) * 100)}%`;
const cards = [
  { icon: ShoppingBasket, label: t('account.overview.cards.offers'), value: String(stats.activeOffers), sub: null },
  { icon: ClipboardList, label: t('account.overview.cards.reservations'), value: String(stats.pendingReservations), sub: null },
  { icon: ThumbsUp, label: t('account.overview.cards.reputation'), value: reputationLabel, sub: `👍 ${stats.reviewsUp} · 👎 ${stats.reviewsDown}` },
];
```
Usuń stałą `farmerCards` (zastąpiona przez `cards` w środku komponentu). Wstaw blok boksów
**PRZED** sekcją „najnowsze rezerwacje" (tj. zaraz po nagłówku strony), zamiast obecnego bloku na dole:
```tsx
{res.isFarmer && (
  <SimpleGrid cols={{ base: 1, sm: 3 }}>
    {cards.map((card) => {
      const Icon = card.icon;
      return (
        <Card key={card.label} withBorder radius="lg" padding="lg">
          <Stack gap={6}>
            <Icon size={22} color="var(--mantine-color-forest-6)" />
            <Text fz={28} fw={700} c="forest.9">
              {card.value}
            </Text>
            <Text fz="sm" c="dimmed">
              {card.label}
            </Text>
            {card.sub && (
              <Text fz="sm" c="dimmed">
                {card.sub}
              </Text>
            )}
          </Stack>
        </Card>
      );
    })}
  </SimpleGrid>
)}
```
Usuń stary blok `{res.isFarmer && (<SimpleGrid …farmerCards…/>)}` z dołu (spod rezerwacji).

- [ ] **Step 3: tsc -b + eslint + build** — `cd frontend && npx tsc -b && npx eslint src && npm run build` (exit 0).

- [ ] **Step 4: Checkpoint** — autor review.

---

## Task 7: Frontend — statystyki + filtr nad opiniami „o mnie"

**Files:**
- Modify: `frontend/src/pages/Account/reviews/useReviews.ts`
- Modify: `frontend/src/pages/Account/reviews/ReviewsPage.tsx`
- Modify: `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: i18n** — w `locale.ts`, w obiekcie `account.reviews`, dodaj:
```ts
stats: {
  positivePercent: "{{percent}}% pozytywnych",
  noReviews: "Brak opinii",
  upDown: "👍 {{up}} · 👎 {{down}}",
},
filter: {
  all: "Pokaż wszystkie",
  positive: "Pokaż tylko pozytywne",
  negative: "Pokaż tylko negatywne",
},
```

- [ ] **Step 2: `useReviews.ts` — stan filtra (pełna nowa treść)**

```ts
import { useCallback, useState } from 'react';
import type { Review } from '../../../types/models';
import { listReviewsAboutMe, listReviewsByMe, type ReviewFilter } from '../../../api/reviews';
import { useRole } from '../../../core/auth/useRole';
import { usePaginatedList } from '../shared/usePaginatedList';

/**
 * Logika zakładki Opinie (paginacja kursorowa). Rolnik: dwie listy (o mnie / przeze mnie),
 * klient: jedna (przeze mnie). Lista „o mnie" ma filtr werdyktu — jego zmiana re-inicjuje
 * paginację (przez zależność `fetchAbout` w `usePaginatedList`).
 */
export const useReviews = ({ pageSize = 15 }: { pageSize?: number } = {}) => {
  const { isFarmer } = useRole();
  const [aboutFilter, setAboutFilter] = useState<ReviewFilter>('all');

  const fetchAbout = useCallback(
    (cursor?: string) => listReviewsAboutMe(cursor, pageSize, aboutFilter),
    [pageSize, aboutFilter],
  );
  const fetchByMe = useCallback((cursor?: string) => listReviewsByMe(cursor, pageSize), [pageSize]);

  const aboutMe = usePaginatedList<Review>(fetchAbout, { enabled: isFarmer });
  const byMe = usePaginatedList<Review>(fetchByMe);

  return {
    isFarmer,
    aboutMe,
    byMe,
    aboutFilter,
    setAboutFilter,
    loading: aboutMe.loading || byMe.loading,
  };
};
```

- [ ] **Step 3: `ReviewsPage.tsx` — pasek statystyk + Select nad „o mnie"**

Dodaj importy:
```tsx
import { Group, Select, Text } from '@mantine/core';
import { useAccountStats } from '../AccountStatsContext';
import type { ReviewFilter } from '../../../api/reviews';
```
W komponencie zmień destrukturyzację: `const { isFarmer, aboutMe, byMe, loading, aboutFilter, setAboutFilter } = useReviews();`
oraz `const stats = useAccountStats();`. Dodaj lokalny komponent paska (nad `ReviewsPage`):
```tsx
const AboutStatsBar = ({
  up,
  down,
  filter,
  onFilter,
}: {
  up: number;
  down: number;
  filter: ReviewFilter;
  onFilter: (f: ReviewFilter) => void;
}) => {
  const { t } = useTranslation();
  const total = up + down;
  return (
    <Group justify="space-between" align="center" wrap="wrap" gap="sm" mb="md">
      <Group gap="md" wrap="nowrap">
        <Text fw={600} c="forest.9">
          {total === 0
            ? t('account.reviews.stats.noReviews')
            : t('account.reviews.stats.positivePercent', { percent: Math.round((up / total) * 100) })}
        </Text>
        <Text c="dimmed">{t('account.reviews.stats.upDown', { up, down })}</Text>
      </Group>
      <Select
        size="sm"
        allowDeselect={false}
        value={filter}
        onChange={(v) => onFilter((v as ReviewFilter) ?? 'all')}
        data={[
          { value: 'all', label: t('account.reviews.filter.all') },
          { value: 'positive', label: t('account.reviews.filter.positive') },
          { value: 'negative', label: t('account.reviews.filter.negative') },
        ]}
      />
    </Group>
  );
};
```
W panelu `aboutMe` (zakładka rolnika) wstaw pasek NAD `<ReviewList>`:
```tsx
<Tabs.Panel value="aboutMe">
  <AboutStatsBar up={stats.reviewsUp} down={stats.reviewsDown} filter={aboutFilter} onFilter={setAboutFilter} />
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
(Zakładka `byMe` i widok klienta — BEZ zmian: bez paska i filtra.)

- [ ] **Step 4: tsc -b + eslint + build** — `cd frontend && npx tsc -b && npx eslint src && npm run build` (exit 0).

- [ ] **Step 5: Weryfikacja w przeglądarce (AUTOR)** — zaloguj rolnika z opiniami (`jablka@`/`tester@`):
  nagłówek pokazuje liczbę łapek, Przegląd ma 3 boksy NAD rezerwacjami (oferty/oczekujące/`%`+👍/👎),
  Opinie → pasek `%` + select; zmiana „tylko pozytywne/negatywne" filtruje i działa z „Pokaż więcej".

- [ ] **Step 6: Checkpoint** — autor review + commit. Zaktualizuj doc spec/pamięć jeśli trzeba.

---

## Uwagi końcowe

- **Świeżość statystyk:** kontekst pobiera raz przy montażu panelu. Liczby reputacji zmieniają inni
  użytkownicy (nie rolnik w swojej sesji), więc brak auto‑odświeżania jest akceptowalny; `refresh()`
  dostępny pod przyszłe akcje (np. po potwierdzeniu rezerwacji odświeżyć `pendingReservations`).
- **Filtr + kursor:** zmiana `aboutFilter` tworzy nowy `fetchAbout` → `usePaginatedList` re‑inicjuje
  pierwszą stronę (istniejący mechanizm). Bez nowej logiki paginacji.
- **Zero opinii:** `% pozytywnych` dzieli przez `up+down`; przy 0 pokazujemy „brak opinii"/„Brak opinii".
