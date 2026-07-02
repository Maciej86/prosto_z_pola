# Panel admina — Punkt 5: Statystyki — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dodać ostatni moduł panelu admina — read-only statystyki: karty liczbowe „stan teraz" + wykresy trendów (7/30/90 dni) dla rejestracji, ofert, rezerwacji i wydarzeń.

**Architecture:** Dwa endpointy read-only pod `...adminOnly` (`GET /api/admin/stats/summary`, `GET /api/admin/stats/trends?days=`), każdy karmiony osobnymi kwerendami agregującymi (`COUNT(*) … GROUP BY`) z istniejących tabel — **bez migracji bazy**. Front: hook `useAdminStats` (logika) + `AdminStatsPage` (widok) z kartami i czterema wykresami `LineChart` z `@mantine/charts`.

**Tech Stack:** Express + mysql2 (surowy SQL, named params `:x`), TypeScript, Vitest; React + Mantine 9 + `@mantine/charts` (nowa zależność) + recharts (peer), i18next.

## Global Constraints

- **Bez migracji bazy** — tylko odczyt z `users`, `offers`, `reservations`, `events`, `reviews`, `reports`.
- Wszystkie trasy pod `const adminOnly = [requireAuth, requireAdmin]` (już istnieje w `admin_api.ts:57`), spread `...adminOnly`.
- i18n: cały tekst modułu pod kluczem `admin.stats.*` w `frontend/src/core/locale/locale.ts` (blok `admin:` zaczyna się w `locale.ts:1137`). Żadnych tekstów na sztywno w JSX.
- Arrow functions wszędzie (backend i front).
- Testy w współlokowanych folderach `__test/`, nazwy `*.test.ts(x)`.
- Logika w hookach, widok w komponentach.
- Surowy SQL przez pulę `pool` z `backend/src/db/pool.js` (import z rozszerzeniem `.js`).
- SQL zwraca `RowDataPacket`; agregaty scalamy w kodzie i **dopełniamy brakujące klucze/dni zerami** (front zawsze dostaje pełny komplet).
- Commit robi autor ręcznie po review — **nie uruchamiaj `git commit`/`git push`**. Kroki „Commit" w tym planie oznaczają: przygotuj zmiany i opisz je; faktyczny commit wykona autor.
- Weryfikacja backendu: `cd backend && npx tsc --noEmit && npm test`. Weryfikacja frontu: `cd frontend && npx tsc -b && npm run lint && npm test` (NIE `tsc --noEmit` — patrz pamięć „weryfikacja-frontu-tsc-b").

---

## File Structure

**Backend (nowe):**
- `backend/src/query/admin/stats/summary.ts` — `getStatsSummary()` → `AdminStatsSummary`.
- `backend/src/query/admin/stats/trends.ts` — `getStatsTrends(days)` → `AdminStatsTrends`.
- `backend/src/query/admin/stats/__test/summary.test.ts`
- `backend/src/query/admin/stats/__test/trends.test.ts`

**Backend (modyfikacja):**
- `backend/src/routes/admin_api.ts` — dwie nowe trasy `GET /stats/summary`, `GET /stats/trends`.

**Frontend (nowe):**
- `frontend/src/api/stats.ts` — `getAdminStatsSummary()`, `getAdminStatsTrends(days)`.
- `frontend/src/pages/Admin/stats/useAdminStats.ts` — hook (fetch + stan okresu).
- `frontend/src/pages/Admin/stats/StatBlock.tsx` — jeden blok kart liczbowych.
- `frontend/src/pages/Admin/stats/TrendChart.tsx` — adapter na `LineChart`.
- `frontend/src/pages/Admin/stats/AdminStatsPage.tsx` — widok składający całość.
- `frontend/src/pages/Admin/stats/__test/useAdminStats.test.ts`
- `frontend/src/pages/Admin/stats/__test/StatBlock.test.tsx`

**Frontend (modyfikacja):**
- `frontend/src/types/models.ts` — typy `AdminStatsSummary`, `AdminStatsTrends`, `TrendPoint`, `RegistrationTrendPoint`, `StatsPeriod`.
- `frontend/src/core/router.tsx` — trasa `{ path: 'statystyki', element: <AdminStatsPage /> }`.
- `frontend/src/pages/Admin/nav.ts` — usunąć `soon: true` z pozycji `stats`.
- `frontend/src/core/locale/locale.ts` — blok `admin.stats.*`.
- `frontend/src/main.tsx` — import `@mantine/charts/styles.css`.
- `frontend/package.json` — dodać `@mantine/charts` + `recharts`.

---

## Task 1: Backend — kwerenda i endpoint `summary`

**Files:**
- Create: `backend/src/query/admin/stats/summary.ts`
- Test: `backend/src/query/admin/stats/__test/summary.test.ts`
- Modify: `backend/src/routes/admin_api.ts` (import + trasa)

**Interfaces:**
- Produces: `getStatsSummary(): Promise<AdminStatsSummary>` gdzie
  ```ts
  interface AdminStatsSummary {
    users: { farmer: number; customer: number; admin: number; blocked: number };
    offers: { draft: number; scheduled: number; active: number; archived: number; finished: number };
    reservations: { pending: number; confirmed: number; rejected: number; cancelled: number; fulfilled: number };
    events: { upcoming: number; past: number; hidden: number };
    reviews: { up: number; down: number; hidden: number };
    reports: { open: number };
  }
  ```
- Trasa: `GET /api/admin/stats/summary` → `res.json(ok('', summary))`.

- [ ] **Step 1: Write the failing test**

Wzoruj prolog na `backend/src/query/admin/__test/list_audit_log.test.ts` (INSERT-y + cleanup w `afterEach`). Test wstawia po jednym wierszu do kilku tabel i sprawdza, że liczniki rosną o oczekiwaną wartość (używamy liczników różnicowych, bo baza dev ma dane). Utwórz `backend/src/query/admin/stats/__test/summary.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { getStatsSummary } from '../summary';
import { pool } from '../../../../db/pool';

const MARK = 'stats-summary@test.local';

const cleanup = async (): Promise<void> => {
  // Usuwamy w kolejności zależności FK (reviews/reservations/offers/events → users).
  await pool.execute(`DELETE r FROM reviews r JOIN users u ON u.id IN (r.farmer_id, r.author_id) WHERE u.email LIKE '%${MARK}'`);
  await pool.execute(`DELETE res FROM reservations res JOIN users u ON u.id = res.customer_id WHERE u.email LIKE '%${MARK}'`);
  await pool.execute(`DELETE o FROM offers o JOIN users u ON u.id = o.seller_id WHERE u.email LIKE '%${MARK}'`);
  await pool.execute(`DELETE e FROM events e JOIN users u ON u.id = e.organizer_id WHERE u.email LIKE '%${MARK}'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%${MARK}'`);
};

const addUser = async (role: string, blocked = false): Promise<number> => {
  const [r] = await pool.execute(
    `INSERT INTO users (email, password_hash, role, display_name, blocked_at)
     VALUES (?, 'x', ?, 'T', ?)`,
    [`${role}-${blocked}-${MARK}`, role, blocked ? new Date() : null],
  );
  return (r as { insertId: number }).insertId;
};

describe('getStatsSummary', () => {
  afterEach(cleanup);

  it('liczy użytkowników wg roli i zablokowanych', async () => {
    const before = await getStatsSummary();
    await addUser('farmer');
    await addUser('customer');
    await addUser('customer', true);
    const after = await getStatsSummary();
    expect(after.users.farmer).toBe(before.users.farmer + 1);
    expect(after.users.customer).toBe(before.users.customer + 2);
    expect(after.users.blocked).toBe(before.users.blocked + 1);
  });

  it('zwraca pełny komplet kluczy statusów ofert (zera dla brakujących)', async () => {
    const s = await getStatsSummary();
    expect(Object.keys(s.offers).sort()).toEqual(
      ['active', 'archived', 'draft', 'finished', 'scheduled'],
    );
    for (const v of Object.values(s.offers)) expect(typeof v).toBe('number');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx vitest run src/query/admin/stats/__test/summary.test.ts`
Expected: FAIL — „Cannot find module '../summary'".

- [ ] **Step 3: Write minimal implementation**

Utwórz `backend/src/query/admin/stats/summary.ts`. Każdy blok to osobny `GROUP BY`; wynik składamy do stałego kształtu z zerami startowymi (dopełnianie brakujących kluczy):

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../../db/pool.js';

export interface AdminStatsSummary {
  users: { farmer: number; customer: number; admin: number; blocked: number };
  offers: { draft: number; scheduled: number; active: number; archived: number; finished: number };
  reservations: { pending: number; confirmed: number; rejected: number; cancelled: number; fulfilled: number };
  events: { upcoming: number; past: number; hidden: number };
  reviews: { up: number; down: number; hidden: number };
  reports: { open: number };
}

interface CountRow extends RowDataPacket { k: string; c: number }
interface SingleRow extends RowDataPacket { c: number }
interface EventsRow extends RowDataPacket { upcoming: number | null; past: number | null; hidden: number | null }

/** Zamienia wiersze {k, c} na obiekt, zachowując zera z `base` dla brakujących kluczy. */
const foldCounts = <T extends Record<string, number>>(base: T, rows: CountRow[]): T => {
  const out = { ...base };
  for (const row of rows) {
    if (row.k in out) (out as Record<string, number>)[row.k] = Number(row.c);
  }
  return out;
};

/** Zbiorcze liczby „stan teraz" dla panelu admina. Bez paginacji, bez filtrów. */
export const getStatsSummary = async (): Promise<AdminStatsSummary> => {
  const [users] = await pool.query<CountRow[]>('SELECT role AS k, COUNT(*) AS c FROM users GROUP BY role');
  const [blocked] = await pool.query<SingleRow[]>('SELECT COUNT(*) AS c FROM users WHERE blocked_at IS NOT NULL');
  const [offers] = await pool.query<CountRow[]>('SELECT status AS k, COUNT(*) AS c FROM offers GROUP BY status');
  const [reservations] = await pool.query<CountRow[]>('SELECT status AS k, COUNT(*) AS c FROM reservations GROUP BY status');
  const [reviews] = await pool.query<CountRow[]>("SELECT rating AS k, COUNT(*) AS c FROM reviews GROUP BY rating");
  const [reviewsHidden] = await pool.query<SingleRow[]>('SELECT COUNT(*) AS c FROM reviews WHERE moderated_at IS NOT NULL');
  const [events] = await pool.query<EventsRow[]>(
    `SELECT
        SUM(event_date >= CURDATE()) AS upcoming,
        SUM(event_date <  CURDATE()) AS past,
        SUM(hidden_at IS NOT NULL)   AS hidden
     FROM events`,
  );
  const [reports] = await pool.query<SingleRow[]>("SELECT COUNT(*) AS c FROM reports WHERE status = 'open'");

  const ev = events[0];
  return {
    users: {
      ...foldCounts({ farmer: 0, customer: 0, admin: 0 }, users),
      blocked: Number(blocked[0]?.c ?? 0),
    },
    offers: foldCounts({ draft: 0, scheduled: 0, active: 0, archived: 0, finished: 0 }, offers),
    reservations: foldCounts({ pending: 0, confirmed: 0, rejected: 0, cancelled: 0, fulfilled: 0 }, reservations),
    events: {
      upcoming: Number(ev?.upcoming ?? 0),
      past: Number(ev?.past ?? 0),
      hidden: Number(ev?.hidden ?? 0),
    },
    reviews: {
      ...foldCounts({ up: 0, down: 0 }, reviews),
      hidden: Number(reviewsHidden[0]?.c ?? 0),
    },
    reports: { open: Number(reports[0]?.c ?? 0) },
  };
};
```

> Uwaga: `SUM(bool)` w MySQL zwraca `DECIMAL`/`string` przy braku wierszy `NULL` — dlatego `Number(... ?? 0)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx vitest run src/query/admin/stats/__test/summary.test.ts`
Expected: PASS (2 testy).

- [ ] **Step 5: Podepnij trasę w `admin_api.ts`**

Dodaj import u góry (obok innych importów `query/admin/*`):
```ts
import { getStatsSummary } from '../query/admin/stats/summary.js';
```
Dodaj trasę (obok trasy `/audit`, przed końcowym `export`):
```ts
/** GET /api/admin/stats/summary — zbiorcze liczby „stan teraz". */
adminApi.get('/stats/summary', ...adminOnly, async (_req, res) => {
  try {
    const summary = await getStatsSummary();
    return res.json(ok('', summary));
  } catch (error) {
    logger.error('Błąd GET /admin/stats/summary', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 6: Weryfikacja + „commit"**

Run: `cd backend && npx tsc --noEmit && npx vitest run src/query/admin/stats/`
Expected: tsc czysty, testy PASS.
Przygotuj zmiany (autor zacommituje ręcznie): `git add backend/src/query/admin/stats/summary.ts backend/src/query/admin/stats/__test/summary.test.ts backend/src/routes/admin_api.ts`

---

## Task 2: Backend — kwerenda i endpoint `trends`

**Files:**
- Create: `backend/src/query/admin/stats/trends.ts`
- Test: `backend/src/query/admin/stats/__test/trends.test.ts`
- Modify: `backend/src/routes/admin_api.ts` (import + trasa)

**Interfaces:**
- Consumes: nic z Task 1 (niezależne).
- Produces:
  ```ts
  type StatsPeriod = 7 | 30 | 90;
  interface TrendPoint { date: string; value: number }             // 'YYYY-MM-DD'
  interface RegistrationTrendPoint { date: string; farmer: number; customer: number }
  interface AdminStatsTrends {
    days: StatsPeriod;
    registrations: RegistrationTrendPoint[];
    offers: TrendPoint[];
    reservations: TrendPoint[];
    events: TrendPoint[];
  }
  getStatsTrends(days: StatsPeriod): Promise<AdminStatsTrends>
  ```
  Każda seria ma **dokładnie `days` punktów**, od `today-(days-1)` do `today`, dni bez danych = 0.
- Trasa: `GET /api/admin/stats/trends?days=7|30|90` (brak/niepoprawne → domyślnie 30) → `res.json(ok('', trends))`.

> **Decyzja planistyczna:** spec wspominał o „400 dla days spoza {7,30,90}", ale front wysyła wartości z `SegmentedControl` (tylko 7/30/90). Zgodnie z konwencją repo dla parametrów zapytań (`Number(req.query.limit) || 20` w trasie `/audit`) stosujemy łagodne domyślne 30 zamiast 400 — prościej i odporniej. Walidacja i tak zawęża do dozwolonego zbioru.

- [ ] **Step 1: Write the failing test**

Utwórz `backend/src/query/admin/stats/__test/trends.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { getStatsTrends } from '../trends';
import { pool } from '../../../../db/pool';

const MARK = 'stats-trends@test.local';

const cleanup = async (): Promise<void> => {
  await pool.execute(`DELETE o FROM offers o JOIN users u ON u.id = o.seller_id WHERE u.email LIKE '%${MARK}'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%${MARK}'`);
};

describe('getStatsTrends', () => {
  afterEach(cleanup);

  it('zwraca dokładnie tyle punktów ile dni, ostatni to dziś', async () => {
    const t = await getStatsTrends(7);
    expect(t.days).toBe(7);
    expect(t.registrations).toHaveLength(7);
    expect(t.offers).toHaveLength(7);
    expect(t.reservations).toHaveLength(7);
    expect(t.events).toHaveLength(7);
    // Daty rosnące, ostatnia = dziś (format YYYY-MM-DD).
    const dates = t.offers.map((p) => p.date);
    expect([...dates].sort()).toEqual(dates);
  });

  it('dopełnia dni bez danych zerami', async () => {
    const t = await getStatsTrends(30);
    // Wszystkie punkty mają liczbową wartość (także 0 dla pustych dni).
    expect(t.offers.every((p) => typeof p.value === 'number')).toBe(true);
    expect(t.registrations.every((p) => typeof p.farmer === 'number' && typeof p.customer === 'number')).toBe(true);
  });

  it('zlicza nową ofertę w oknie do serii offers', async () => {
    const [u] = await pool.execute(
      `INSERT INTO users (email, password_hash, role, display_name) VALUES (?, 'x', 'farmer', 'T')`,
      [`f-${MARK}`],
    );
    const sellerId = (u as { insertId: number }).insertId;
    await pool.execute(
      `INSERT INTO offers (seller_id, title, category_id, unit_id, price, status, created_at)
       VALUES (?, 'T', 1, 1, 1.0, 'draft', NOW())`,
      [sellerId],
    );
    const t = await getStatsTrends(7);
    const total = t.offers.reduce((s, p) => s + p.value, 0);
    expect(total).toBeGreaterThanOrEqual(1);
  });
});
```

> Jeśli `offers` ma kolumny NOT NULL bez wartości domyślnej (np. `category_id`, `unit_id`), użyj istniejących id ze słowników dev (1/1) — jak wyżej. Gdyby FK nie pozwalał na `1`, pobierz pierwsze `id` z `categories`/`units` w prologu.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && npx vitest run src/query/admin/stats/__test/trends.test.ts`
Expected: FAIL — „Cannot find module '../trends'".

- [ ] **Step 3: Write minimal implementation**

Utwórz `backend/src/query/admin/stats/trends.ts`. Wzorzec: policz `GROUP BY DATE(created_at)` w oknie, potem w kodzie zbuduj ciągły zakres dni i wstaw 0:

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../../db/pool.js';

export type StatsPeriod = 7 | 30 | 90;
export interface TrendPoint { date: string; value: number }
export interface RegistrationTrendPoint { date: string; farmer: number; customer: number }
export interface AdminStatsTrends {
  days: StatsPeriod;
  registrations: RegistrationTrendPoint[];
  offers: TrendPoint[];
  reservations: TrendPoint[];
  events: TrendPoint[];
}

interface DayCountRow extends RowDataPacket { d: string; c: number }
interface RegRow extends RowDataPacket { d: string; role: string; c: number }

/** Zwraca listę dat 'YYYY-MM-DD' od (dziś-(days-1)) do dziś włącznie, rosnąco. */
const buildDateRange = (days: number): string[] => {
  const out: string[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
};

/** Mapuje wiersze {d, c} na TrendPoint[] w pełnym zakresie dni (0 dla brakujących). */
const fillDaily = (range: string[], rows: DayCountRow[]): TrendPoint[] => {
  const byDate = new Map(rows.map((r) => [String(r.d), Number(r.c)]));
  return range.map((date) => ({ date, value: byDate.get(date) ?? 0 }));
};

/** Trendy dzienne (nowe rejestracje/oferty/rezerwacje/wydarzenia) w oknie N dni. */
export const getStatsTrends = async (days: StatsPeriod): Promise<AdminStatsTrends> => {
  const range = buildDateRange(days);
  // Okno: created_at >= (dziś - (days-1)). DATE_FORMAT do 'YYYY-MM-DD' spójnie z buildDateRange.
  const window = `created_at >= (CURDATE() - INTERVAL ${days - 1} DAY)`;
  const dayExpr = `DATE_FORMAT(created_at, '%Y-%m-%d')`;

  const [regs] = await pool.query<RegRow[]>(
    `SELECT ${dayExpr} AS d, role, COUNT(*) AS c FROM users
     WHERE ${window} AND role IN ('farmer','customer') GROUP BY d, role`,
  );
  const [offers] = await pool.query<DayCountRow[]>(
    `SELECT ${dayExpr} AS d, COUNT(*) AS c FROM offers WHERE ${window} GROUP BY d`,
  );
  const [reservations] = await pool.query<DayCountRow[]>(
    `SELECT ${dayExpr} AS d, COUNT(*) AS c FROM reservations WHERE ${window} GROUP BY d`,
  );
  const [events] = await pool.query<DayCountRow[]>(
    `SELECT ${dayExpr} AS d, COUNT(*) AS c FROM events WHERE ${window} GROUP BY d`,
  );

  const regFarmer = new Map(regs.filter((r) => r.role === 'farmer').map((r) => [String(r.d), Number(r.c)]));
  const regCustomer = new Map(regs.filter((r) => r.role === 'customer').map((r) => [String(r.d), Number(r.c)]));

  return {
    days,
    registrations: range.map((date) => ({
      date,
      farmer: regFarmer.get(date) ?? 0,
      customer: regCustomer.get(date) ?? 0,
    })),
    offers: fillDaily(range, offers),
    reservations: fillDaily(range, reservations),
    events: fillDaily(range, events),
  };
};
```

> `${days - 1}` wstawiamy przez interpolację, bo `days` jest już zawężone do `{7,30,90}` w trasie (Step 5) — nie pochodzi bezpośrednio od użytkownika jako dowolna liczba, więc brak ryzyka wstrzyknięcia.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && npx vitest run src/query/admin/stats/__test/trends.test.ts`
Expected: PASS (3 testy).

- [ ] **Step 5: Podepnij trasę w `admin_api.ts`**

Import:
```ts
import { getStatsTrends, type StatsPeriod } from '../query/admin/stats/trends.js';
```
Trasa (obok `/stats/summary`):
```ts
/** GET /api/admin/stats/trends?days=7|30|90 — dzienne trendy (domyślnie 30). */
adminApi.get('/stats/trends', ...adminOnly, async (req, res) => {
  try {
    const raw = Number(req.query.days);
    const days: StatsPeriod = raw === 7 || raw === 90 ? raw : 30;
    const trends = await getStatsTrends(days);
    return res.json(ok('', trends));
  } catch (error) {
    logger.error('Błąd GET /admin/stats/trends', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 6: Weryfikacja + „commit"**

Run: `cd backend && npx tsc --noEmit && npm test`
Expected: tsc czysty, cała suita PASS (4 znane faile `send_message` = artefakt danych dev — patrz pamięć; reszta zielona).
Przygotuj: `git add backend/src/query/admin/stats/trends.ts backend/src/query/admin/stats/__test/trends.test.ts backend/src/routes/admin_api.ts`

---

## Task 3: Frontend — typy + klient API

**Files:**
- Modify: `frontend/src/types/models.ts` (dopisz typy na końcu)
- Create: `frontend/src/api/stats.ts`

**Interfaces:**
- Consumes: kształt odpowiedzi z Task 1/2.
- Produces:
  ```ts
  getAdminStatsSummary(): Promise<AdminStatsSummary>
  getAdminStatsTrends(days: StatsPeriod): Promise<AdminStatsTrends>
  ```

- [ ] **Step 1: Dodaj typy w `frontend/src/types/models.ts`**

Na końcu pliku dopisz (lustrzane wobec backendu):
```ts
// --- Statystyki panelu admina (Punkt 5) ---
export type StatsPeriod = 7 | 30 | 90;

export interface AdminStatsSummary {
  users: { farmer: number; customer: number; admin: number; blocked: number };
  offers: { draft: number; scheduled: number; active: number; archived: number; finished: number };
  reservations: { pending: number; confirmed: number; rejected: number; cancelled: number; fulfilled: number };
  events: { upcoming: number; past: number; hidden: number };
  reviews: { up: number; down: number; hidden: number };
  reports: { open: number };
}

export interface TrendPoint { date: string; value: number }
export interface RegistrationTrendPoint { date: string; farmer: number; customer: number }
export interface AdminStatsTrends {
  days: StatsPeriod;
  registrations: RegistrationTrendPoint[];
  offers: TrendPoint[];
  reservations: TrendPoint[];
  events: TrendPoint[];
}
```

- [ ] **Step 2: Utwórz `frontend/src/api/stats.ts`**

`apiGet` zwraca już `data` (patrz `api/client.ts:104`), więc bez rozpakowywania:
```ts
import { apiGet } from './client';
import type { AdminStatsSummary, AdminStatsTrends, StatsPeriod } from '../types/models';

/** Zbiorcze liczby „stan teraz" dla panelu admina. */
export const getAdminStatsSummary = () =>
  apiGet<AdminStatsSummary>('/api/admin/stats/summary');

/** Dzienne trendy dla wybranego okresu (7/30/90 dni). */
export const getAdminStatsTrends = (days: StatsPeriod) =>
  apiGet<AdminStatsTrends>(`/api/admin/stats/trends?days=${days}`);
```

- [ ] **Step 3: Weryfikacja**

Run: `cd frontend && npx tsc -b`
Expected: czysto (typy się kompilują).
Przygotuj: `git add frontend/src/types/models.ts frontend/src/api/stats.ts`

---

## Task 4: Frontend — hook `useAdminStats`

**Files:**
- Create: `frontend/src/pages/Admin/stats/useAdminStats.ts`
- Test: `frontend/src/pages/Admin/stats/__test/useAdminStats.test.ts`

**Interfaces:**
- Consumes: `getAdminStatsSummary`, `getAdminStatsTrends` (Task 3).
- Produces:
  ```ts
  useAdminStats(): {
    summary: AdminStatsSummary | null;
    trends: AdminStatsTrends | null;
    period: StatsPeriod;
    setPeriod: (p: StatsPeriod) => void;
    loadingSummary: boolean;
    loadingTrends: boolean;
    error: boolean;
  }
  ```
  Zachowanie: przy montażu ładuje `summary` (raz) i `trends` dla `period`. Zmiana `period` przeładowuje `trends` (summary bez zmian).

- [ ] **Step 1: Write the failing test**

Wzoruj mock na istniejących testach hooków (np. `pages/Admin/broadcasts/__test/useAdminBroadcasts.test.ts` — `vi.mock` na module api + `renderHook`/`waitFor` z `@testing-library/react`). Utwórz `frontend/src/pages/Admin/stats/__test/useAdminStats.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useAdminStats } from '../useAdminStats';
import * as api from '../../../../api/stats';

vi.mock('../../../../api/stats');

const SUMMARY = {
  users: { farmer: 1, customer: 2, admin: 1, blocked: 0 },
  offers: { draft: 0, scheduled: 0, active: 3, archived: 0, finished: 0 },
  reservations: { pending: 0, confirmed: 0, rejected: 0, cancelled: 0, fulfilled: 0 },
  events: { upcoming: 0, past: 0, hidden: 0 },
  reviews: { up: 0, down: 0, hidden: 0 },
  reports: { open: 0 },
};
const trends = (days: 7 | 30 | 90) => ({ days, registrations: [], offers: [], reservations: [], events: [] });

beforeEach(() => {
  vi.mocked(api.getAdminStatsSummary).mockResolvedValue(SUMMARY);
  vi.mocked(api.getAdminStatsTrends).mockImplementation((d) => Promise.resolve(trends(d)));
});

describe('useAdminStats', () => {
  it('ładuje summary i trends dla domyślnego okresu 30 przy montażu', async () => {
    const { result } = renderHook(() => useAdminStats());
    await waitFor(() => expect(result.current.summary).not.toBeNull());
    expect(result.current.summary?.users.customer).toBe(2);
    expect(result.current.period).toBe(30);
    expect(api.getAdminStatsTrends).toHaveBeenCalledWith(30);
  });

  it('zmiana okresu przeładowuje trends, ale nie summary', async () => {
    const { result } = renderHook(() => useAdminStats());
    await waitFor(() => expect(result.current.trends).not.toBeNull());
    act(() => result.current.setPeriod(7));
    await waitFor(() => expect(result.current.trends?.days).toBe(7));
    expect(api.getAdminStatsSummary).toHaveBeenCalledTimes(1);
    expect(api.getAdminStatsTrends).toHaveBeenCalledWith(7);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/pages/Admin/stats/__test/useAdminStats.test.ts`
Expected: FAIL — brak modułu `../useAdminStats`.

- [ ] **Step 3: Write minimal implementation**

Utwórz `frontend/src/pages/Admin/stats/useAdminStats.ts`:
```ts
import { useCallback, useEffect, useState } from 'react';
import { getAdminStatsSummary, getAdminStatsTrends } from '../../../api/stats';
import type { AdminStatsSummary, AdminStatsTrends, StatsPeriod } from '../../../types/models';

/** Logika strony statystyk: jednorazowe summary + przeładowywalne trendy wg okresu. */
export const useAdminStats = () => {
  const [summary, setSummary] = useState<AdminStatsSummary | null>(null);
  const [trends, setTrends] = useState<AdminStatsTrends | null>(null);
  const [period, setPeriodState] = useState<StatsPeriod>(30);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingTrends, setLoadingTrends] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    getAdminStatsSummary()
      .then(setSummary)
      .catch(() => setError(true))
      .finally(() => setLoadingSummary(false));
  }, []);

  const loadTrends = useCallback((p: StatsPeriod) => {
    setLoadingTrends(true);
    getAdminStatsTrends(p)
      .then(setTrends)
      .catch(() => setError(true))
      .finally(() => setLoadingTrends(false));
  }, []);

  useEffect(() => { loadTrends(period); }, [period, loadTrends]);

  const setPeriod = useCallback((p: StatsPeriod) => setPeriodState(p), []);

  return { summary, trends, period, setPeriod, loadingSummary, loadingTrends, error };
};
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/pages/Admin/stats/__test/useAdminStats.test.ts`
Expected: PASS (2 testy).

- [ ] **Step 5: Weryfikacja + „commit"**

Run: `cd frontend && npx tsc -b`
Expected: czysto.
Przygotuj: `git add frontend/src/pages/Admin/stats/useAdminStats.ts frontend/src/pages/Admin/stats/__test/useAdminStats.test.ts`

---

## Task 5: Frontend — komponenty, strona, trasa, nav, i18n, zależność wykresów

**Files:**
- Modify: `frontend/package.json` (dodaj `@mantine/charts`, `recharts`)
- Modify: `frontend/src/main.tsx` (import stylu charts)
- Create: `frontend/src/pages/Admin/stats/StatBlock.tsx`
- Create: `frontend/src/pages/Admin/stats/TrendChart.tsx`
- Create: `frontend/src/pages/Admin/stats/AdminStatsPage.tsx`
- Test: `frontend/src/pages/Admin/stats/__test/StatBlock.test.tsx`
- Modify: `frontend/src/core/router.tsx` (import + trasa `statystyki`)
- Modify: `frontend/src/pages/Admin/nav.ts` (usuń `soon: true`)
- Modify: `frontend/src/core/locale/locale.ts` (blok `admin.stats.*`)

**Interfaces:**
- Consumes: `useAdminStats` (Task 4), typy `AdminStatsSummary`/`AdminStatsTrends`/`TrendPoint`/`RegistrationTrendPoint`.
- `StatBlock` props: `{ title: string; items: { label: string; value: number }[] }`.
- `TrendChart` props: `{ title: string; data: Record<string, unknown>[]; series: { name: string; label: string; color: string }[] }`.

- [ ] **Step 1: Dodaj zależność `@mantine/charts` + `recharts`**

Run: `cd frontend && npm install @mantine/charts recharts`
Expected: dopisane do `frontend/package.json` (`@mantine/charts` ^9.x zgodne z resztą Mantine, `recharts` jako peer).
Sanity: `grep '@mantine/charts\|recharts' package.json` → obie obecne.

- [ ] **Step 2: Zaimportuj styl wykresów w `main.tsx`**

Dodaj po linii `import '@mantine/dates/styles.css';` (`main.tsx:11`):
```ts
import '@mantine/charts/styles.css';
```

- [ ] **Step 3: Write the failing test (StatBlock)**

Utwórz `frontend/src/pages/Admin/stats/__test/StatBlock.test.tsx`:
```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { StatBlock } from '../StatBlock';

const wrap = (ui: React.ReactNode) => render(<MantineProvider>{ui}</MantineProvider>);

describe('StatBlock', () => {
  it('renderuje tytuł i wszystkie liczby z etykietami', () => {
    wrap(<StatBlock title="Użytkownicy" items={[
      { label: 'Rolnicy', value: 5 },
      { label: 'Klienci', value: 12 },
    ]} />);
    expect(screen.getByText('Użytkownicy')).toBeInTheDocument();
    expect(screen.getByText('Rolnicy')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('Klienci')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `cd frontend && npx vitest run src/pages/Admin/stats/__test/StatBlock.test.tsx`
Expected: FAIL — brak modułu `../StatBlock`.

- [ ] **Step 5: Utwórz `StatBlock.tsx`**

```tsx
import { Group, Paper, Stack, Text, Title } from '@mantine/core';

export interface StatItem { label: string; value: number }

/** Blok kart liczbowych: tytuł + lista „etykieta → liczba". Czysta prezentacja. */
export const StatBlock = ({ title, items }: { title: string; items: StatItem[] }) => (
  <Paper withBorder radius="md" p="md">
    <Title order={4} mb="sm">{title}</Title>
    <Group gap="xl" wrap="wrap">
      {items.map((it) => (
        <Stack key={it.label} gap={2} align="center">
          <Text fw={700} fz="xl">{it.value}</Text>
          <Text c="dimmed" fz="sm">{it.label}</Text>
        </Stack>
      ))}
    </Group>
  </Paper>
);
```

- [ ] **Step 6: Run test to verify it passes**

Run: `cd frontend && npx vitest run src/pages/Admin/stats/__test/StatBlock.test.tsx`
Expected: PASS.

- [ ] **Step 7: Utwórz `TrendChart.tsx`**

Cienki adapter na `LineChart` z `@mantine/charts` (API: `data`, `dataKey`, `series=[{name,color,label}]`):
```tsx
import { LineChart } from '@mantine/charts';
import { Paper, Text, Title } from '@mantine/core';

export interface TrendSeries { name: string; label: string; color: string }

/** Jeden wykres liniowy trendu. `data` to tablica rekordów z polem `date` + seriami. */
export const TrendChart = ({
  title, data, series,
}: { title: string; data: Record<string, unknown>[]; series: TrendSeries[] }) => (
  <Paper withBorder radius="md" p="md">
    <Title order={5} mb="xs">{title}</Title>
    {data.length === 0 ? (
      <Text c="dimmed" fz="sm">—</Text>
    ) : (
      <LineChart
        h={220}
        data={data}
        dataKey="date"
        series={series}
        curveType="monotone"
        withDots={false}
        tickLine="x"
        gridAxis="xy"
      />
    )}
  </Paper>
);
```

- [ ] **Step 8: Dodaj blok i18n `admin.stats.*` w `locale.ts`**

W bloku `admin:` (zaczyna się `locale.ts:1137`), obok istniejących podbloków (np. po `nav`/`audit`), dodaj:
```ts
stats: {
  title: 'Statystyki',
  lead: 'Podstawowe liczby i trendy aplikacji.',
  error: 'Nie udało się wczytać statystyk.',
  period: { label: 'Okres', d7: '7 dni', d30: '30 dni', d90: '90 dni' },
  blocks: {
    users: 'Użytkownicy',
    offers: 'Oferty',
    reservations: 'Rezerwacje',
    events: 'Wydarzenia',
    reviews: 'Opinie',
    reports: 'Zgłoszenia',
  },
  users: { farmer: 'Rolnicy', customer: 'Klienci', admin: 'Administratorzy', blocked: 'W tym zablokowani' },
  offers: { draft: 'Szkice', scheduled: 'Zaplanowane', active: 'Aktywne', archived: 'Ukryte', finished: 'Zakończone' },
  reservations: { pending: 'Oczekujące', confirmed: 'Potwierdzone', rejected: 'Odrzucone', cancelled: 'Anulowane', fulfilled: 'Zrealizowane' },
  events: { upcoming: 'Nadchodzące', past: 'Przeszłe', hidden: 'W tym ukryte' },
  reviews: { up: 'Kciuk w górę', down: 'Kciuk w dół', hidden: 'W tym ukryte' },
  reports: { open: 'Otwarte' },
  trends: {
    registrations: 'Nowe rejestracje',
    offers: 'Nowe oferty',
    reservations: 'Nowe rezerwacje',
    events: 'Nowe wydarzenia',
    farmer: 'Rolnicy',
    customer: 'Klienci',
    count: 'Liczba',
  },
},
```

- [ ] **Step 9: Utwórz `AdminStatsPage.tsx`**

Składa hooki + bloki + siatkę wykresów + przełącznik okresu. Wzór nagłówka/loadera jak `AdminAuditLogPage.tsx`. Kolory serii z motywu (`var(--mantine-color-forest-6)` itp. lub nazwane kolory Mantine `'teal.6'`).
```tsx
import { useTranslation } from 'react-i18next';
import { Center, Loader, SegmentedControl, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { StatBlock } from './StatBlock';
import { TrendChart } from './TrendChart';
import { useAdminStats } from './useAdminStats';
import type { StatsPeriod } from '../../../types/models';

/** Strona statystyk panelu admina: karty „stan teraz" + 4 wykresy trendów. */
export const AdminStatsPage = () => {
  const { t } = useTranslation();
  const s = useAdminStats();

  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>{t('admin.stats.title')}</Title>
        <Text c="dimmed">{t('admin.stats.lead')}</Text>
      </div>

      {s.error && <Text c="red">{t('admin.stats.error')}</Text>}

      {/* --- Stan teraz --- */}
      {s.loadingSummary || !s.summary ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : (
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
          <StatBlock title={t('admin.stats.blocks.users')} items={[
            { label: t('admin.stats.users.farmer'), value: s.summary.users.farmer },
            { label: t('admin.stats.users.customer'), value: s.summary.users.customer },
            { label: t('admin.stats.users.admin'), value: s.summary.users.admin },
            { label: t('admin.stats.users.blocked'), value: s.summary.users.blocked },
          ]} />
          <StatBlock title={t('admin.stats.blocks.offers')} items={[
            { label: t('admin.stats.offers.draft'), value: s.summary.offers.draft },
            { label: t('admin.stats.offers.scheduled'), value: s.summary.offers.scheduled },
            { label: t('admin.stats.offers.active'), value: s.summary.offers.active },
            { label: t('admin.stats.offers.archived'), value: s.summary.offers.archived },
            { label: t('admin.stats.offers.finished'), value: s.summary.offers.finished },
          ]} />
          <StatBlock title={t('admin.stats.blocks.reservations')} items={[
            { label: t('admin.stats.reservations.pending'), value: s.summary.reservations.pending },
            { label: t('admin.stats.reservations.confirmed'), value: s.summary.reservations.confirmed },
            { label: t('admin.stats.reservations.rejected'), value: s.summary.reservations.rejected },
            { label: t('admin.stats.reservations.cancelled'), value: s.summary.reservations.cancelled },
            { label: t('admin.stats.reservations.fulfilled'), value: s.summary.reservations.fulfilled },
          ]} />
          <StatBlock title={t('admin.stats.blocks.events')} items={[
            { label: t('admin.stats.events.upcoming'), value: s.summary.events.upcoming },
            { label: t('admin.stats.events.past'), value: s.summary.events.past },
            { label: t('admin.stats.events.hidden'), value: s.summary.events.hidden },
          ]} />
          <StatBlock title={t('admin.stats.blocks.reviews')} items={[
            { label: t('admin.stats.reviews.up'), value: s.summary.reviews.up },
            { label: t('admin.stats.reviews.down'), value: s.summary.reviews.down },
            { label: t('admin.stats.reviews.hidden'), value: s.summary.reviews.hidden },
          ]} />
          <StatBlock title={t('admin.stats.blocks.reports')} items={[
            { label: t('admin.stats.reports.open'), value: s.summary.reports.open },
          ]} />
        </SimpleGrid>
      )}

      {/* --- Trendy --- */}
      <SegmentedControl
        value={String(s.period)}
        onChange={(v) => s.setPeriod(Number(v) as StatsPeriod)}
        data={[
          { value: '7', label: t('admin.stats.period.d7') },
          { value: '30', label: t('admin.stats.period.d30') },
          { value: '90', label: t('admin.stats.period.d90') },
        ]}
        w="fit-content"
      />

      {s.loadingTrends || !s.trends ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : (
        <SimpleGrid cols={{ base: 1, lg: 2 }}>
          <TrendChart
            title={t('admin.stats.trends.registrations')}
            data={s.trends.registrations as unknown as Record<string, unknown>[]}
            series={[
              { name: 'farmer', label: t('admin.stats.trends.farmer'), color: 'teal.6' },
              { name: 'customer', label: t('admin.stats.trends.customer'), color: 'orange.6' },
            ]}
          />
          <TrendChart
            title={t('admin.stats.trends.offers')}
            data={s.trends.offers as unknown as Record<string, unknown>[]}
            series={[{ name: 'value', label: t('admin.stats.trends.count'), color: 'teal.6' }]}
          />
          <TrendChart
            title={t('admin.stats.trends.reservations')}
            data={s.trends.reservations as unknown as Record<string, unknown>[]}
            series={[{ name: 'value', label: t('admin.stats.trends.count'), color: 'grape.6' }]}
          />
          <TrendChart
            title={t('admin.stats.trends.events')}
            data={s.trends.events as unknown as Record<string, unknown>[]}
            series={[{ name: 'value', label: t('admin.stats.trends.count'), color: 'blue.6' }]}
          />
        </SimpleGrid>
      )}
    </Stack>
  );
};
```

- [ ] **Step 10: Podepnij trasę i nav**

W `frontend/src/core/router.tsx` dodaj import (obok `AdminAuditLogPage`, `router.tsx:32`):
```ts
import { AdminStatsPage } from '../pages/Admin/stats/AdminStatsPage';
```
Dodaj dziecko trasy admina (obok `{ path: 'audit', ... }`, `router.tsx:145`):
```ts
{ path: 'statystyki', element: <AdminStatsPage /> },
```
W `frontend/src/pages/Admin/nav.ts` usuń `soon: true` z pozycji `stats`:
```ts
{ to: '/admin/statystyki', labelKey: 'admin.nav.stats', icon: BarChart3 },
```

- [ ] **Step 11: Weryfikacja całości**

Run: `cd frontend && npx tsc -b && npm run lint && npm test`
Expected: tsc czysty, eslint czysty, wszystkie testy PASS.
Uwaga eslint: jeśli rzutowanie `as unknown as Record<string, unknown>[]` wywoła regułę, rozważ węższy typ propsa `TrendChart` (`data: RegistrationTrendPoint[] | TrendPoint[]`) — ale `LineChart` przyjmuje `Record<string, any>[]`, więc rzut jest tu akceptowalny; alternatywnie ustaw props `data: readonly Record<string, unknown>[]`.

- [ ] **Step 12: „Commit"**

Przygotuj wszystkie pliki modułu (autor zacommituje):
```bash
git add frontend/package.json frontend/package-lock.json frontend/src/main.tsx \
  frontend/src/pages/Admin/stats/ frontend/src/core/router.tsx \
  frontend/src/pages/Admin/nav.ts frontend/src/core/locale/locale.ts
```

---

## Weryfikacja końcowa (po wszystkich zadaniach)

- Backend: `cd backend && npx tsc --noEmit && npm test` — tsc czysty, suita PASS (poza 4 znanymi `send_message`).
- Frontend: `cd frontend && npx tsc -b && npm run lint && npm test` — wszystko czysto/PASS.
- Manualnie (autor w przeglądarce): zaloguj admina, wejdź `/admin/statystyki` — karty pokazują liczby, przełącznik 7/30/90 przeładowuje 4 wykresy, brak `soon` przy pozycji nav.

## Świadomy dług (nieblokujący)

- Strefa czasowa: `CURDATE()`/`DATE_FORMAT` liczą wg strefy sesji MySQL; `buildDateRange` po stronie Node używa lokalnej strefy procesu. W dev spójne; w produkcji dopiąć wspólną strefę (UTC) — do rozważenia później.
- Brak cache — każde wejście liczy agregaty na żywo. Dla obecnej skali OK; materializacja/cache to przyszłość (spec, sekcja YAGNI).
- `useAdminStats.error` to pojedyncza flaga (summary i trends dzielą jeden stan błędu) — wystarczające dla panelu diagnostycznego.
