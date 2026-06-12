# Oferty — Etap 1, Podkrok ① (fundament auth + baza jednostek + lista ofert) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Zasada repo (CLAUDE.md): Claude NIE commituje.** Kroki „Checkpoint/commit" oznaczają
> miejsce, w którym AUTOR przegląda zmiany i commituje ręcznie. Worker NIE uruchamia
> `git commit` ani `git push` — zatrzymuje się i czeka.

**Goal:** Postawić fundament dla funkcji „za logowaniem" (autoryzacja API + token w kliencie) oraz pokazać rolnikowi listę jego ofert; w bazie wprowadzić jednostki jako tabelę (z „opakowaniem").

**Architecture:** Backend Express + mysql2 (surowy SQL, wzorzec `routes/<feature>_api.ts` + `query/<feature>/<akcja>.ts`, koperta `{message,error,data}`). Nowy middleware `requireAuth`/`requireFarmer` na bazie istniejącego `verifyAccessToken`. Front: magazyn access tokenu poza Reactem, klient `fetch` dokleja `Authorization` i robi jednorazowy refresh-on-401; zakładka Oferty renderuje listę z hooka.

**Tech Stack:** TypeScript, Express, mysql2, zod, jsonwebtoken (jest), Vitest (backend, testy czyste — bez DB), React + Mantine + react-router, i18next.

**Zakres Podkroku ①:** schemat jednostek; `requireAuth`/`requireFarmer`; `GET /api/units`, `GET /api/categories`, `GET /api/offers` (chronione); front: tokenStore + klient z tokenem i refresh-on-401 + synchronizacja z `AuthContext`; typy; `useMyOffers`; widok `OffersTab` (lista kart + pusty stan + „Dodaj ofertę"); klucze i18n. **Poza ①:** tworzenie/edycja oferty (②), akcje statusów (③).

---

## File Structure

**Backend — tworzone:**
- `backend/db/migrations/2026-06-13-units-and-offer-unit.sql` — tabela `units` + seed; zmiana kolumn `offers` (unit_id, package_unit, package_amount).
- `backend/src/types/express.d.ts` — rozszerzenie `Express.Request` o `req.user`.
- `backend/src/middleware/require-auth.ts` — `requireAuth`, `requireFarmer`.
- `backend/src/middleware/__test/require-auth.test.ts` — testy middleware (czyste, bez DB).
- `backend/src/query/units/list_units.ts` — lista jednostek.
- `backend/src/query/categories/list_categories.ts` — lista kategorii.
- `backend/src/query/offers/list_my_offers.ts` — lista ofert zalogowanego rolnika.
- `backend/src/routes/offers_api.ts` — router `/api/offers`, `/api/units`, `/api/categories`.

**Backend — modyfikowane:**
- `backend/db/schema.sql` — dopisać tabelę `units` + seed; w `offers` zamienić `unit ENUM` na `unit_id` + `package_*`.
- `backend/src/server.ts` — zamontować `offersApi`.

**Frontend — tworzone:**
- `frontend/src/api/tokenStore.ts` — magazyn access tokenu + callback wygaśnięcia sesji.
- `frontend/src/pages/account/useMyOffers.ts` — hook listy ofert.

**Frontend — modyfikowane:**
- `frontend/src/api/client.ts` — doklejanie `Authorization`, refresh-on-401, `apiSend`.
- `frontend/src/core/auth/AuthContext.tsx` — synchronizacja tokena ze `tokenStore`.
- `frontend/src/api/offers.ts` — `getCategories`, `getUnits`, `getMyOffers`.
- `frontend/src/types/models.ts` — `Unit`, `Offer` (nowe pola), `OfferListItem`.
- `frontend/src/pages/account/tabs/OffersTab.tsx` — lista kart + pusty stan.
- `frontend/src/core/locale/locale.ts` — klucze `offers.*` + `api.auth.unauthorized/forbidden` + `api.offers.*`.

---

## Task 1: Baza — tabela `units` + zmiana kolumn `offers`

**Files:**
- Create: `backend/db/migrations/2026-06-13-units-and-offer-unit.sql`
- Modify: `backend/db/schema.sql` (blok `CREATE TABLE offers` + nowa tabela `units` + seed)

- [ ] **Step 1: Napisz migrację**

Create `backend/db/migrations/2026-06-13-units-and-offer-unit.sql`:

```sql
-- Migracja: jednostki ceny jako tabela (jak kategorie) + rozdzielenie od sposobu odbioru.
-- Tabela offers jest pusta (brak ofert) → zmiana kolumn bezpieczna.
SET NAMES utf8mb4;

-- 1) Słownik jednostek. is_package=1 tylko dla „opakowania" (wymaga doszczegółowienia).
CREATE TABLE units (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(80)  NOT NULL,              -- etykieta UI, np. „za kilogram"
  slug        VARCHAR(80)  NOT NULL,              -- 'kg' | 'piece' | 'bunch' | 'package'
  is_package  TINYINT(1)   NOT NULL DEFAULT 0,
  sort_order  SMALLINT     NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_units_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO units (name, slug, is_package, sort_order) VALUES
  ('za kilogram',  'kg',      0, 10),
  ('za sztukę',    'piece',   0, 20),
  ('za pęczek',    'bunch',   0, 30),
  ('za opakowanie','package', 1, 40);

-- 2) offers: zamiana ENUM `unit` na FK + pola opakowania.
ALTER TABLE offers
  DROP COLUMN unit,
  ADD COLUMN unit_id       INT UNSIGNED NOT NULL AFTER variety,
  ADD COLUMN package_unit  ENUM('kg','piece') NULL AFTER unit_id,
  ADD COLUMN package_amount DECIMAL(10,2)     NULL AFTER package_unit,
  ADD CONSTRAINT fk_offers_unit FOREIGN KEY (unit_id)
      REFERENCES units (id) ON DELETE RESTRICT;
```

- [ ] **Step 2: Uruchom migrację na bazie dev**

Run:
```bash
cd /home/maciej/www/ogrodnik/backend
PW=$(grep '^MYSQL_PASSWORD=' .env | cut -d= -f2-); DB=$(grep '^MYSQL_DATABASE=' .env | cut -d= -f2-)
mysql -uroot -p"$PW" "$DB" < db/migrations/2026-06-13-units-and-offer-unit.sql
```
Expected: brak błędów.

- [ ] **Step 3: Zweryfikuj strukturę**

Run:
```bash
mysql -uroot -p"$PW" "$DB" -e "SELECT slug,is_package FROM units ORDER BY sort_order; SHOW COLUMNS FROM offers LIKE 'unit_id'; SHOW COLUMNS FROM offers LIKE 'package_%';"
```
Expected: 4 jednostki (package → is_package=1), kolumny `unit_id`, `package_unit`, `package_amount` istnieją.

- [ ] **Step 4: Zsynchronizuj `schema.sql`**

W `backend/db/schema.sql` dodaj tabelę `units` tuż po `CREATE TABLE categories (...)` (przed `offers`):

```sql
-- ------------------------------------------------------------
--  UNITS (jednostki ceny — słownik, jak categories)
-- ------------------------------------------------------------
CREATE TABLE units (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(80)  NOT NULL,
  slug        VARCHAR(80)  NOT NULL,
  is_package  TINYINT(1)   NOT NULL DEFAULT 0,                 -- 1 = „opakowanie" (wymaga package_unit + package_amount w ofercie)
  sort_order  SMALLINT     NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_units_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

W bloku `CREATE TABLE offers (...)` zamień linię:
```sql
  unit                  ENUM('kg','crate','sack_15kg','piece') NOT NULL DEFAULT 'kg',
```
na:
```sql
  unit_id               INT UNSIGNED    NOT NULL,                    -- FK → units (jednostka ceny)
  package_unit          ENUM('kg','piece') NULL,                     -- zawartość „opakowania"
  package_amount        DECIMAL(10,2)   NULL,                        -- ile kg/sztuk w opakowaniu
```
oraz w sekcji kluczy `offers` dopisz FK obok pozostałych CONSTRAINT:
```sql
  CONSTRAINT fk_offers_unit FOREIGN KEY (unit_id)
      REFERENCES units (id)      ON DELETE RESTRICT,
```
W sekcji SEED `schema.sql` (po seedzie kategorii) dodaj:
```sql
INSERT INTO units (name, slug, is_package, sort_order) VALUES
  ('za kilogram',  'kg',      0, 10),
  ('za sztukę',    'piece',   0, 20),
  ('za pęczek',    'bunch',   0, 30),
  ('za opakowanie','package', 1, 40);
```

- [ ] **Step 5: Checkpoint — autor przegląda i commituje** (Claude nie commituje)

---

## Task 2: Typ `req.user` (rozszerzenie Express)

**Files:**
- Create: `backend/src/types/express.d.ts`

- [ ] **Step 1: Dodaj deklarację**

Create `backend/src/types/express.d.ts`:

```ts
import 'express';

// Tożsamość zalogowanego użytkownika dokładana przez middleware requireAuth.
declare global {
  namespace Express {
    interface Request {
      user?: { id: number; role: 'farmer' | 'customer' | 'admin' };
    }
  }
}
```

- [ ] **Step 2: Sprawdź, że TS widzi plik**

Run: `cd /home/maciej/www/ogrodnik/backend && npx tsc --noEmit`
Expected: brak błędów (jeśli `tsconfig` nie obejmuje `src/types`, dodać tam — zwykle `src/**/*` wystarcza).

---

## Task 3: Middleware `requireAuth` + `requireFarmer`

**Files:**
- Create: `backend/src/middleware/require-auth.ts`
- Test: `backend/src/middleware/__test/require-auth.test.ts`

- [ ] **Step 1: Napisz test (czysty, mockowane req/res)**

Create `backend/src/middleware/__test/require-auth.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response } from 'express';
import { requireAuth, requireFarmer } from '../require-auth';
import * as jwtLib from '../../lib/jwt';

const mockRes = () => {
  const res = {} as Response;
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
};

describe('requireAuth', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('brak nagłówka Authorization → 401 i nie woła next', () => {
    const req = { headers: {} } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireAuth(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('niepoprawny token → 401', () => {
    vi.spyOn(jwtLib, 'verifyAccessToken').mockReturnValue(null);
    const req = { headers: { authorization: 'Bearer zepsuty' } } as unknown as Request;
    const res = mockRes();
    const next = vi.fn();
    requireAuth(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('poprawny token → ustawia req.user i woła next', () => {
    vi.spyOn(jwtLib, 'verifyAccessToken').mockReturnValue({ sub: 7, role: 'farmer' });
    const req = { headers: { authorization: 'Bearer ok' } } as unknown as Request;
    const res = mockRes();
    const next = vi.fn();
    requireAuth(req, res, next);
    expect(req.user).toEqual({ id: 7, role: 'farmer' });
    expect(next).toHaveBeenCalledOnce();
  });
});

describe('requireFarmer', () => {
  it('rola inna niż farmer → 403', () => {
    const req = { user: { id: 1, role: 'customer' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireFarmer(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('farmer → woła next', () => {
    const req = { user: { id: 1, role: 'farmer' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireFarmer(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 2: Uruchom test — ma nie przejść (brak modułu)**

Run: `cd backend && npx vitest run src/middleware/__test/require-auth.test.ts`
Expected: FAIL — „Cannot find module '../require-auth'".

- [ ] **Step 3: Zaimplementuj middleware**

Create `backend/src/middleware/require-auth.ts`:

```ts
import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../lib/jwt.js';
import { fail } from '../lib/response.js';

/**
 * Strażnik tras „za logowaniem". Czyta `Authorization: Bearer <access>`,
 * weryfikuje token i ustawia `req.user`. Brak/niepoprawny/wygasły → 401.
 */
export const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = token ? verifyAccessToken(token) : null;
  if (!payload) {
    res.status(401).json(fail('api.auth.unauthorized'));
    return;
  }
  req.user = { id: payload.sub, role: payload.role };
  next();
};

/** Po requireAuth: wpuszcza tylko rolnika. Inne role → 403. */
export const requireFarmer = (req: Request, res: Response, next: NextFunction): void => {
  if (req.user?.role !== 'farmer') {
    res.status(403).json(fail('api.auth.forbidden'));
    return;
  }
  next();
};
```

- [ ] **Step 4: Uruchom test — ma przejść**

Run: `cd backend && npx vitest run src/middleware/__test/require-auth.test.ts`
Expected: PASS (5 testów).

- [ ] **Step 5: Checkpoint — autor commituje**

---

## Task 4: Zapytania listujące (`units`, `categories`, `my offers`)

**Files:**
- Create: `backend/src/query/units/list_units.ts`
- Create: `backend/src/query/categories/list_categories.ts`
- Create: `backend/src/query/offers/list_my_offers.ts`

- [ ] **Step 1: `list_units`**

Create `backend/src/query/units/list_units.ts`:

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface UnitRow {
  id: number;
  name: string;
  slug: string;
  isPackage: boolean;
}

interface DbUnit extends RowDataPacket {
  id: number;
  name: string;
  slug: string;
  is_package: number;
}

/** Lista jednostek ceny (słownik), posortowana do selecta w formularzu. */
export const list_units = async (): Promise<UnitRow[]> => {
  const [rows] = await pool.query<DbUnit[]>(
    `SELECT id, name, slug, is_package FROM units ORDER BY sort_order, id`,
  );
  return rows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, isPackage: r.is_package === 1 }));
};
```

- [ ] **Step 2: `list_categories`**

Create `backend/src/query/categories/list_categories.ts`:

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface CategoryRow {
  id: number;
  name: string;
  slug: string;
  icon: string | null;
}

interface DbCategory extends RowDataPacket, CategoryRow {}

/** Lista kategorii (słownik) do selecta w formularzu oferty. */
export const list_categories = async (): Promise<CategoryRow[]> => {
  const [rows] = await pool.query<DbCategory[]>(
    `SELECT id, name, slug, icon FROM categories ORDER BY sort_order, id`,
  );
  return rows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, icon: r.icon }));
};
```

- [ ] **Step 3: `list_my_offers`**

Create `backend/src/query/offers/list_my_offers.ts`:

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Pozycja listy ofert rolnika — z dołączoną nazwą kategorii i jednostki (do kart). */
export interface MyOfferRow {
  id: number;
  title: string;
  status: 'draft' | 'scheduled' | 'active' | 'archived' | 'finished';
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  createdAt: string;
}

interface DbRow extends RowDataPacket {
  id: number;
  title: string;
  status: MyOfferRow['status'];
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  pickup_crate: number;
  price_crate: string | null;
  pickup_self_harvest: number;
  price_self_harvest: string | null;
  quantity_available: string | null;
  created_at: string;
}

/**
 * Oferty zalogowanego rolnika (najnowsze pierwsze). Wiąże `seller_id` —
 * rolnik widzi WYŁĄCZNIE swoje. DECIMAL z mysql2 wraca jako string → Number().
 */
export const list_my_offers = async (sellerId: number): Promise<MyOfferRow[]> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT o.id, o.title, o.status,
            c.name AS categoryName, c.icon AS categoryIcon,
            u.name AS unitName, u.slug AS unitSlug,
            o.pickup_crate, o.price_crate,
            o.pickup_self_harvest, o.price_self_harvest,
            o.quantity_available, o.created_at
       FROM offers o
       JOIN categories c ON c.id = o.category_id
       JOIN units u      ON u.id = o.unit_id
      WHERE o.seller_id = :sellerId
      ORDER BY o.created_at DESC`,
    { sellerId },
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    categoryName: r.categoryName,
    categoryIcon: r.categoryIcon,
    unitName: r.unitName,
    unitSlug: r.unitSlug,
    pickupCrate: r.pickup_crate === 1,
    priceCrate: r.price_crate === null ? null : Number(r.price_crate),
    pickupSelfHarvest: r.pickup_self_harvest === 1,
    priceSelfHarvest: r.price_self_harvest === null ? null : Number(r.price_self_harvest),
    quantityAvailable: r.quantity_available === null ? null : Number(r.quantity_available),
    createdAt: r.created_at,
  }));
};
```

- [ ] **Step 4: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 5: Checkpoint — autor commituje**

---

## Task 5: Router `offers_api` + montaż w `server.ts`

**Files:**
- Create: `backend/src/routes/offers_api.ts`
- Modify: `backend/src/server.ts`

- [ ] **Step 1: Napisz router**

Create `backend/src/routes/offers_api.ts`:

```ts
import { Router } from 'express';
import { requireAuth, requireFarmer } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { list_units } from '../query/units/list_units.js';
import { list_categories } from '../query/categories/list_categories.js';
import { list_my_offers } from '../query/offers/list_my_offers.js';

export const offersApi = Router();

// Wszystkie trasy panelu ofert wymagają zalogowanego ROLNIKA.
offersApi.use(requireAuth, requireFarmer);

/** GET /api/units — słownik jednostek (do selecta). */
offersApi.get('/units', async (_req, res) => {
  try {
    res.send(ok('', await list_units()));
  } catch (error) {
    logger.error('Błąd /units', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/categories — słownik kategorii. */
offersApi.get('/categories', async (_req, res) => {
  try {
    res.send(ok('', await list_categories()));
  } catch (error) {
    logger.error('Błąd /categories', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/offers — moje oferty (rolnik widzi tylko swoje). */
offersApi.get('/offers', async (req, res) => {
  try {
    res.send(ok('', await list_my_offers(req.user!.id)));
  } catch (error) {
    logger.error('Błąd /offers (lista)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

Uwaga: `ok('', data)` — pusty `message`, bo lista nie potrzebuje powiadomienia
(konwencja: puste `message` → front nie pokazuje toasta).

- [ ] **Step 2: Zamontuj w `server.ts`**

W `backend/src/server.ts`:
- dodaj import po `import { authApi } ...`:
```ts
import { offersApi } from './routes/offers_api.js';
```
- pod `app.use('/api/auth', authApi);` dodaj (units/categories/offers są pod jednym routerem, montujemy na `/api`):
```ts
app.use('/api', offersApi);
```

- [ ] **Step 3: Uruchom serwer i sprawdź ochronę (401 bez tokenu)**

Run (w jednym terminalu serwer, w drugim curl — lub w tle):
```bash
cd /home/maciej/www/ogrodnik/backend
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4000/api/units
```
Expected: `401` (brak tokenu → `api.auth.unauthorized`).

- [ ] **Step 4: Sprawdź z tokenem (zaloguj konto testowe, pobierz access token)**

Run:
```bash
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' -c /tmp/cj.txt \
  -d '{"email":"tester@prostozpola.local","password":"Tester123!"}' | sed -n 's/.*"accessToken":"\([^"]*\)".*/\1/p')
curl -s http://localhost:4000/api/units -H "Authorization: Bearer $TOKEN"
echo
curl -s http://localhost:4000/api/offers -H "Authorization: Bearer $TOKEN"
```
Expected: `/units` → koperta z 4 jednostkami; `/offers` → `data: []` (brak ofert).
(Jeśli login zwróci `emailNotVerified`, przywróć weryfikację wg CLAUDE.md.)

- [ ] **Step 5: Checkpoint — autor commituje**

---

## Task 6: Front — magazyn access tokenu (`tokenStore`)

**Files:**
- Create: `frontend/src/api/tokenStore.ts`

- [ ] **Step 1: Zaimplementuj magazyn**

Create `frontend/src/api/tokenStore.ts`:

```ts
/**
 * Magazyn access tokenu POZA Reactem — żeby klient `fetch` (api/client.ts) mógł
 * doklejać `Authorization` bez przeciągania tokenu przez propsy. `AuthContext`
 * synchronizuje tu token przy login/refresh/logout. Token żyje TYLKO w pamięci
 * (nie localStorage — ochrona przed XSS), więc znika po odświeżeniu strony
 * (sesję odtwarza wtedy bootstrap /refresh).
 */
let accessToken: string | null = null;
let onSessionExpired: (() => void) | null = null;

export const getAccessToken = (): string | null => accessToken;
export const setAccessToken = (token: string | null): void => {
  accessToken = token;
};

/** Rejestruje callback wołany, gdy refresh-on-401 ostatecznie zawiedzie. */
export const setOnSessionExpired = (cb: (() => void) | null): void => {
  onSessionExpired = cb;
};
export const notifySessionExpired = (): void => {
  onSessionExpired?.();
};
```

- [ ] **Step 2: Typecheck**

Run: `cd /home/maciej/www/ogrodnik/frontend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task 7: Front — klient z tokenem + refresh-on-401 + `apiSend`

**Files:**
- Modify: `frontend/src/api/client.ts`

- [ ] **Step 1: Rozszerz `request` o token, refresh-on-401, i dodaj `apiSend`**

W `frontend/src/api/client.ts` zamień dotychczasowy `request` oraz eksporty na poniższe
(zostaw bez zmian: `API_URL`, `ApiEnvelope`, `ApiFieldError`, `ApiError`):

```ts
import { getAccessToken, setAccessToken, notifySessionExpired } from './tokenStore';

// ... (API_URL, ApiEnvelope, ApiFieldError, ApiError bez zmian) ...

const buildHeaders = (extra?: HeadersInit): HeadersInit => {
  const token = getAccessToken();
  return {
    ...(extra ?? {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

// Jednorazowy refresh współdzielony między równoległymi żądaniami (single-flight).
let refreshing: Promise<boolean> | null = null;
const tryRefresh = (): Promise<boolean> => {
  if (!refreshing) {
    refreshing = fetch(`${API_URL}/api/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
      .then(async (r) => {
        const env = (await r.json().catch(() => null)) as ApiEnvelope<{ accessToken: string }> | null;
        if (!r.ok || !env || env.error || !env.data) return false;
        setAccessToken(env.data.accessToken);
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
};

const request = async <T>(path: string, init?: RequestInit, retry = true): Promise<ApiEnvelope<T>> => {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      credentials: 'include',
      ...init,
      headers: buildHeaders(init?.headers),
    });
  } catch {
    throw new ApiError(0, 'api.network');
  }

  // Access token wygasł → spróbuj raz odświeżyć i ponów oryginalne żądanie.
  if (res.status === 401 && retry) {
    const refreshed = await tryRefresh();
    if (refreshed) return request<T>(path, init, false);
    notifySessionExpired();
    throw new ApiError(401, 'api.auth.sessionExpired');
  }

  const envelope = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!res.ok || !envelope || envelope.error) {
    const fields = (envelope?.data as { fields?: ApiFieldError[] } | null)?.fields;
    throw new ApiError(res.status, envelope?.message ?? 'api.server.error', fields);
  }
  return envelope;
};

/** GET — zwraca samo `data`. */
export const apiGet = async <T>(path: string): Promise<T> => (await request<T>(path)).data as T;

/** POST — zwraca całą kopertę. */
export const apiPost = <T>(path: string, body: unknown): Promise<ApiEnvelope<T>> =>
  request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

/** PATCH/DELETE itp. — zwraca całą kopertę. Body opcjonalne. */
export const apiSend = <T>(method: 'PATCH' | 'DELETE' | 'PUT', path: string, body?: unknown): Promise<ApiEnvelope<T>> =>
  request<T>(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
```

Uwaga: refresh woła `/api/auth/refresh` bezpośrednio (nie przez `auth.ts`), żeby
uniknąć cyklu importów. `/refresh` używa ciasteczka httpOnly (`credentials:'include'`),
więc nie potrzebuje access tokenu.

- [ ] **Step 2: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task 8: Front — synchronizacja tokena w `AuthContext`

**Files:**
- Modify: `frontend/src/core/auth/AuthContext.tsx`

- [ ] **Step 1: Synchronizuj `tokenStore` przy login/refresh/logout + wygaśnięcie sesji**

W `frontend/src/core/auth/AuthContext.tsx`:
- dodaj import:
```ts
import { setAccessToken as storeToken, setOnSessionExpired } from '../../api/tokenStore';
```
- w bootstrapie po `setAccessToken(res.data.accessToken);` dodaj `storeToken(res.data.accessToken);`
- w `login` po `setAccessToken(res.data.accessToken);` dodaj `storeToken(res.data.accessToken);`
- w `logout` w bloku `finally` po `setAccessToken(null);` dodaj `storeToken(null);`
- dodaj efekt rejestrujący wygaśnięcie sesji (po istniejącym `useEffect` bootstrapu):
```ts
  // Gdy klient API nie zdoła odświeżyć sesji (refresh-on-401 padł) → wyloguj w UI.
  useEffect(() => {
    setOnSessionExpired(() => {
      setUser(null);
      setAccessToken(null);
      storeToken(null);
      setStatus('anonymous');
    });
    return () => setOnSessionExpired(null);
  }, []);
```

- [ ] **Step 2: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task 9: Front — typy `Unit` / `Offer` / `OfferListItem`

**Files:**
- Modify: `frontend/src/types/models.ts`

- [ ] **Step 1: Zaktualizuj typy**

W `frontend/src/types/models.ts`:
- usuń `export type OfferUnit = ...`,
- dodaj:
```ts
export type PackageUnit = 'kg' | 'piece';

export interface Unit {
  id: number;
  name: string;
  slug: string;
  isPackage: boolean;
}
```
- zamień interfejs `Offer` na:
```ts
export interface Offer {
  id: number;
  sellerId: number;
  categoryId: number;
  title: string;
  description: string | null;
  unitId: number;
  packageUnit: PackageUnit | null;
  packageAmount: number | null;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  minPurchase: number | null;
  pesticideFree: boolean;
  status: OfferStatus;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
}
```
- dodaj typ pozycji listy (zgodny z `MyOfferRow` z backendu):
```ts
/** Pozycja listy ofert w panelu (z nazwami kategorii i jednostki do kart). */
export interface OfferListItem {
  id: number;
  title: string;
  status: OfferStatus;
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  createdAt: string;
}
```

- [ ] **Step 2: Napraw stary import (jeśli coś używa `OfferUnit`)**

Run: `cd frontend && grep -rn "OfferUnit\|\.unit\b" src/` — jeśli są użycia, dostosuj.
(`api/offers.ts` używa tylko typu `Offer` — bez `unit`.)

- [ ] **Step 3: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task 10: Front — wywołania API ofert

**Files:**
- Modify: `frontend/src/api/offers.ts`

- [ ] **Step 1: Zastąp zawartość `api/offers.ts`**

```ts
import { apiGet } from './client';
import type { Category, Unit, OfferListItem } from '../types/models';

/** Słownik kategorii (do selecta). */
export const getCategories = () => apiGet<Category[]>('/api/categories');

/** Słownik jednostek (do selecta). */
export const getUnits = () => apiGet<Unit[]>('/api/units');

/** Moje oferty (panel rolnika). */
export const getMyOffers = () => apiGet<OfferListItem[]>('/api/offers');
```

(Stare `getOffers`/`getOffer` dla publicznych stron usuwamy — publiczne `OffersPage`/`OfferPage`
to zaślepki spoza tego etapu i nie wołają już tego pliku. Jeśli `grep -rn "getOffers\b" src/`
pokaże użycia, dopisz zgodność lub zostaw stare funkcje obok nowych.)

- [ ] **Step 2: Sprawdź użycia i typecheck**

Run: `cd frontend && grep -rn "getOffers\|getOffer\b" src/; npx tsc --noEmit`
Expected: brak błędów (ew. dopasuj zaślepki, które importowały stare funkcje).

---

## Task 11: Front — hook `useMyOffers`

**Files:**
- Create: `frontend/src/pages/account/useMyOffers.ts`

- [ ] **Step 1: Zaimplementuj hook (logika listy — widok osobno, wg CLAUDE.md)**

Create `frontend/src/pages/account/useMyOffers.ts`:

```ts
import { useCallback, useEffect, useState } from 'react';
import { getMyOffers } from '../../api/offers';
import { ApiError } from '../../api/client';
import type { OfferListItem } from '../../types/models';

/**
 * Pobiera oferty zalogowanego rolnika. Zwraca stan ładowania/błędu i `reload`
 * (przyda się po akcjach statusów w Podkroku ③). Sam WIDOK renderuje `OffersTab`.
 */
export const useMyOffers = () => {
  const [offers, setOffers] = useState<OfferListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setErrorKey(null);
    try {
      setOffers(await getMyOffers());
    } catch (e) {
      setErrorKey(e instanceof ApiError ? e.message : 'api.server.error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { offers, loading, errorKey, reload };
};
```

- [ ] **Step 2: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task 12: Front — widok `OffersTab` (lista kart + pusty stan)

**Files:**
- Modify: `frontend/src/pages/account/tabs/OffersTab.tsx`

- [ ] **Step 1: Zastąp zaślepkę widokiem listy**

Replace `frontend/src/pages/account/tabs/OffersTab.tsx`:

```tsx
import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  Center,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { Plus } from 'lucide-react';
import { useMyOffers } from '../useMyOffers';
import type { OfferListItem, OfferStatus } from '../../../types/models';

const STATUS_COLOR: Record<OfferStatus, string> = {
  draft: 'gray',
  scheduled: 'blue',
  active: 'forest',
  archived: 'yellow',
  finished: 'tomato',
};

const OfferCard = ({ offer }: { offer: OfferListItem }) => {
  const { t } = useTranslation();
  return (
    <Card withBorder radius="lg" padding="md">
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <div style={{ minWidth: 0 }}>
          <Group gap={6} wrap="nowrap">
            {offer.categoryIcon && <span>{offer.categoryIcon}</span>}
            <Text fw={600} c="forest.9" truncate>
              {offer.title}
            </Text>
          </Group>
          <Text fz="sm" c="dimmed">
            {offer.categoryName} · {offer.unitName}
          </Text>
          <Group gap="md" mt={6}>
            {offer.pickupCrate && offer.priceCrate !== null && (
              <Text fz="sm">
                {t('offers.list.priceCrate', { price: offer.priceCrate.toFixed(2) })}
              </Text>
            )}
            {offer.pickupSelfHarvest && offer.priceSelfHarvest !== null && (
              <Text fz="sm">
                {t('offers.list.priceSelfHarvest', { price: offer.priceSelfHarvest.toFixed(2) })}
              </Text>
            )}
          </Group>
        </div>
        <Badge color={STATUS_COLOR[offer.status]} variant="light" style={{ flexShrink: 0 }}>
          {t(`offers.status.${offer.status}`)}
        </Badge>
      </Group>
    </Card>
  );
};

export const OffersTab = () => {
  const { t } = useTranslation();
  const { offers, loading, errorKey } = useMyOffers();

  return (
    <Stack gap="lg" maw={760}>
      <Group justify="space-between" align="flex-end" wrap="nowrap">
        <div>
          <Title order={2} c="forest.9">
            {t('offers.title')}
          </Title>
          <Text c="dimmed" mt={4}>
            {t('offers.lead')}
          </Text>
        </div>
        <Button
          component={RouterNavLink}
          to="/konto/oferty/nowa"
          color="tomato"
          radius="xl"
          leftSection={<Plus size={18} />}
          style={{ flexShrink: 0 }}
        >
          {t('offers.addCta')}
        </Button>
      </Group>

      {loading && (
        <Center py="xl">
          <Loader color="tomato.6" />
        </Center>
      )}

      {!loading && errorKey && (
        <Alert color="tomato" variant="light">
          {t(errorKey)}
        </Alert>
      )}

      {!loading && !errorKey && offers.length === 0 && (
        <Card withBorder radius="lg" padding="xl" style={{ borderStyle: 'dashed' }}>
          <Text c="dimmed" ta="center" fz="sm">
            {t('offers.empty')}
          </Text>
        </Card>
      )}

      {!loading && !errorKey && offers.length > 0 && (
        <Stack gap="sm">
          {offers.map((o) => (
            <OfferCard key={o.id} offer={o} />
          ))}
        </Stack>
      )}
    </Stack>
  );
};
```

- [ ] **Step 2: Typecheck + build**

Run: `cd frontend && npx tsc --noEmit && npx vite build`
Expected: brak błędów; build OK.

---

## Task 13: Front — klucze i18n

**Files:**
- Modify: `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: Dodaj nowy klucz główny `offers.*`**

W `frontend/src/core/locale/locale.ts` dodaj obok innych kluczy głównych (np. po `account: {...}`):

```ts
  offers: {
    title: "Oferty",
    lead: "Twoje ogłoszenia — szkice, aktywne i zarchiwizowane.",
    addCta: "Dodaj ofertę",
    empty: "Nie masz jeszcze żadnych ofert. Dodaj pierwszą, żeby zacząć sprzedawać prosto z pola.",
    status: {
      draft: "Szkic",
      scheduled: "Zaplanowana",
      active: "Aktywna",
      archived: "Zarchiwizowana",
      finished: "Zakończona",
    },
    list: {
      priceCrate: "W skrzynkach: {{price}} zł",
      priceSelfHarvest: "Zbiór sam.: {{price}} zł",
    },
  },
```

- [ ] **Step 2: Dodaj klucze błędów API**

W sekcji `api:` → `auth:` dodaj:
```ts
      unauthorized: "Zaloguj się, aby kontynuować.",
      forbidden: "Brak uprawnień do tej operacji.",
```
oraz w `api:` dodaj podsekcję `offers` (obok `auth`, `validation`):
```ts
    offers: {
      notFound: "Nie znaleziono oferty.",
      invalidTransition: "Nie można zmienić statusu w ten sposób.",
      saved: "Zapisano ofertę.",
      published: "Oferta opublikowana.",
    },
```
(`saved`/`published`/`invalidTransition`/`notFound` użyjemy w Podkrokach ②/③ — dodajemy
teraz, żeby klucze istniały i nie wracać do pliku.)

- [ ] **Step 3: Typecheck + build**

Run: `cd frontend && npx tsc --noEmit && npx vite build`
Expected: brak błędów.

- [ ] **Step 4: Weryfikacja na żywo (manualna)**

Uruchom backend + frontend, zaloguj się kontem testowym (`tester@prostozpola.local`),
wejdź na `/konto/oferty`. Oczekiwane: nagłówek „Oferty", przycisk „Dodaj ofertę",
pusty stan („Nie masz jeszcze żadnych ofert…"). Aby zobaczyć kartę, można ręcznie
wstawić ofertę do bazy (SQL) — opcjonalne.

- [ ] **Step 5: Checkpoint — autor commituje**

---

## Self-Review (wykonane przy pisaniu planu)

- **Pokrycie specu (Podkrok ①):** schemat jednostek (Task 1) ✓; `requireAuth`/`requireFarmer`
  (Task 3) ✓; token w kliencie + refresh-on-401 + `apiSend` (Tasks 6–8) ✓; `GET /units`,
  `/categories`, `/offers` (Tasks 4–5) ✓; typy (Task 9) ✓; `useMyOffers` (Task 11) ✓;
  `OffersTab` lista + pusty stan (Task 12) ✓; i18n (Task 13) ✓. Tworzenie/edycja, akcje
  statusów, sanityzacja, edytor, jednostki w formularzu → świadomie w ②/③.
- **Spójność typów:** `MyOfferRow` (back) ↔ `OfferListItem` (front) mają te same pola
  i nazwy (camelCase) ✓. `getMyOffers` → `OfferListItem[]` ✓. `STATUS_COLOR` używa koloru
  `forest`/`tomato` z motywu ✓.
- **Placeholdery:** brak „TBD/TODO"; każdy krok ma kod lub komendę z oczekiwanym wynikiem.
- **Uwaga:** klucze i18n `api.offers.saved/published/...` dodane „na zapas" pod ②/③ — to
  świadome, nie placeholder (klucze istnieją i są poprawne).
```
