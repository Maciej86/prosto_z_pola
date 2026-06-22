# Panel administratora — Punkt 0: Fundament (plan implementacji)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zbudować szkielet panelu `/admin` i pełny obieg roli `admin` (strażnicy, przekierowania, pusty panel z nawigacją „wkrótce") — bez modułów funkcjonalnych.

**Architecture:** Backend dostaje dwa strażniki (`requireAdmin`, `forbidAdmin`) w istniejącym `require-auth.ts`, jeden minimalny endpoint `GET /api/admin/me` i `forbidAdmin` dołożony do tras akcji „klienckich". Frontend dostaje osobny layout `/admin` (wzór: panel rolnika), guardy `RequireAdmin`/`RedirectAdminHome`, helper `homePathForRole` (jedno źródło prawdy „gdzie mieszka rola") i przekierowanie po logowaniu wg roli.

**Tech Stack:** Express + mysql2 (surowy SQL) + TypeScript; React + Vite + Mantine + react-router-dom + i18next; Vitest (backend: unit; frontend: Vitest + @testing-library/react, jsdom).

**Spec źródłowy:** `docs/superpowers/specs/2026-06-22-panel-admina-00-fundament-design.md`

## Global Constraints

- **Arrow functions** wszędzie (`const fn = () => {}`), backend i front.
- **Testy w `__test/`** współlokowane; pliki `*.test.ts(x)`.
- **i18n:** zero tekstów na sztywno; klucz główny modułu `admin.*` w `frontend/src/core/locale/locale.ts`.
- **Logika w hookach, widok w komponentach.**
- **Surowy SQL** przez pulę `mysql2` (`backend/src/db/pool.ts`, `namedPlaceholders`), bez ORM.
- **Importy backendu z rozszerzeniem `.js`** (ESM), np. `'../middleware/require-auth.js'`.
- **Admin = konto systemowe:** nie wystawia ofert, nie rezerwuje, nie organizuje wydarzeń, nie ocenia/komentuje, nie dołącza do wydarzeń.
- **GIT — NIE commituj.** Wbrew domyślnemu rytmowi TDD: w tym projekcie commity robi autor ręcznie po review (CLAUDE.md). Każde zadanie kończy się **Checkpointem** — zostaw zmiany w drzewie roboczym do przeglądu autora, **nie wywołuj `git commit`/`git push`**.

### Komendy weryfikacji (używane w krokach)
- Backend testy (wszystkie): `cd backend && npm test`
- Backend pojedynczy plik: `cd backend && npx vitest run <ścieżka>`
- Backend typecheck/build: `cd backend && npm run build`
- Frontend testy (wszystkie): `cd frontend && npm test`
- Frontend pojedynczy plik: `cd frontend && npx vitest run <ścieżka>`
- Frontend typecheck: `cd frontend && npx tsc -b` (uwaga: `tsc --noEmit` NIE typuje src; `vite build` też nie — używaj `tsc -b`)

---

## Task 1: Backend — strażnicy `requireAdmin` i `forbidAdmin`

**Files:**
- Modify: `backend/src/middleware/require-auth.ts` (dopisać dwie funkcje na końcu, obok `requireFarmer`)
- Test: `backend/src/middleware/__test/require-auth.test.ts` (dopisać dwa bloki `describe`)

**Interfaces:**
- Consumes: `Request`, `Response`, `NextFunction` (express), `fail` (`../lib/response.js`) — już importowane w pliku.
- Produces:
  - `requireAdmin(req, res, next): void` — po `requireAuth`; `role !== 'admin'` → 403, inaczej `next()`.
  - `forbidAdmin(req, res, next): void` — po `requireAuth`/`optionalAuth`; `role === 'admin'` → 403, inaczej `next()` (anonim też przechodzi).

- [ ] **Step 1: Dopisz testy do `backend/src/middleware/__test/require-auth.test.ts`**

Najpierw rozszerz import na górze pliku:
```ts
import { requireAuth, requireFarmer, requireAdmin, forbidAdmin } from '../require-auth';
```
Następnie dopisz na końcu pliku:
```ts
describe('requireAdmin', () => {
  it('rola inna niż admin → 403 i nie woła next', () => {
    const req = { user: { id: 1, role: 'farmer' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireAdmin(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('admin → woła next', () => {
    const req = { user: { id: 1, role: 'admin' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    requireAdmin(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });
});

describe('forbidAdmin', () => {
  it('admin → 403 i nie woła next', () => {
    const req = { user: { id: 1, role: 'admin' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    forbidAdmin(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('customer → woła next', () => {
    const req = { user: { id: 1, role: 'customer' } } as Request;
    const res = mockRes();
    const next = vi.fn();
    forbidAdmin(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('anonim (brak req.user) → woła next', () => {
    const req = {} as Request;
    const res = mockRes();
    const next = vi.fn();
    forbidAdmin(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 2: Uruchom test — ma NIE przejść (czerwony)**

Run: `cd backend && npx vitest run src/middleware/__test/require-auth.test.ts`
Expected: FAIL — `requireAdmin`/`forbidAdmin` nie istnieją (błąd importu / „is not a function").

- [ ] **Step 3: Dopisz strażników do `backend/src/middleware/require-auth.ts`**

Na końcu pliku, pod `requireFarmer`:
```ts
/** Po requireAuth: wpuszcza tylko admina. Inne role → 403. */
export const requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
  if (req.user?.role !== 'admin') {
    res.status(403).json(fail('api.auth.forbidden'));
    return;
  }
  next();
};

/**
 * Po requireAuth/optionalAuth: BLOKUJE admina (konto systemowe nie wykonuje akcji
 * „klienckich": rezerwacje, opinie, wiadomości, „Biorę udział"). Inne role oraz
 * anonim (brak req.user) → przepuszcza.
 */
export const forbidAdmin = (req: Request, res: Response, next: NextFunction): void => {
  if (req.user?.role === 'admin') {
    res.status(403).json(fail('api.auth.forbidden'));
    return;
  }
  next();
};
```

- [ ] **Step 4: Uruchom test — ma przejść (zielony)**

Run: `cd backend && npx vitest run src/middleware/__test/require-auth.test.ts`
Expected: PASS (wszystkie `describe`, łącznie z istniejącymi `requireAuth`/`requireFarmer`).

- [ ] **Step 5: Checkpoint**

Zostaw zmiany do review autora (NIE commituj). Zmienione pliki:
`backend/src/middleware/require-auth.ts`, `backend/src/middleware/__test/require-auth.test.ts`.

---

## Task 2: Backend — dołóż `forbidAdmin` do tras akcji „klienckich"

**Files:**
- Modify: `backend/src/routes/reservations_api.ts` (POST `/` — tworzenie rezerwacji)
- Modify: `backend/src/routes/reviews_api.ts` (POST `/` — upsert opinii)
- Modify: `backend/src/routes/messages_api.ts` (POST `/` — wysłanie wiadomości)
- Modify: `backend/src/routes/public_api.ts` (POST `/events/:id/attendees` — „Biorę udział")

**Interfaces:**
- Consumes: `forbidAdmin` z Task 1.
- Produces: nic nowego — tylko zmiana zachowania tras (admin → 403 na tych akcjach).

> Uwaga testowa: backend nie ma testów integracyjnych tras (brak supertest) — zgodnie
> z konwencją projektu nie wprowadzamy nowej infrastruktury. Logika `forbidAdmin` jest
> pokryta testem jednostkowym w Task 1; tutaj weryfikujemy poprawność typów/wiązania
> buildem oraz przeglądem.

- [ ] **Step 1: `reservations_api.ts` — import + trasa**

W imporcie (linia 2) dodaj `forbidAdmin`:
```ts
import { requireAuth, requireFarmer, forbidAdmin } from '../middleware/require-auth.js';
```
W trasie tworzenia rezerwacji (obecnie `reservationsApi.post('/', requireAuth, async (req, res) => {`) dołóż `forbidAdmin` po `requireAuth`:
```ts
reservationsApi.post('/', requireAuth, forbidAdmin, async (req, res) => {
```

- [ ] **Step 2: `reviews_api.ts` — import + trasa**

W imporcie (linia 2) dodaj `forbidAdmin`:
```ts
import { requireAuth, forbidAdmin } from '../middleware/require-auth.js';
```
Router ma globalny `reviewsApi.use(requireAuth)`, więc na trasie upsert dokładamy sam `forbidAdmin` (obecnie `reviewsApi.post('/', async (req, res) => {`):
```ts
reviewsApi.post('/', forbidAdmin, async (req, res) => {
```

- [ ] **Step 3: `messages_api.ts` — import + trasa**

W imporcie (linia 2) dodaj `forbidAdmin`:
```ts
import { requireAuth, forbidAdmin } from '../middleware/require-auth.js';
```
W trasie wysłania wiadomości (obecnie `messagesApi.post('/', requireAuth, async (req, res) => {`):
```ts
messagesApi.post('/', requireAuth, forbidAdmin, async (req, res) => {
```

- [ ] **Step 4: `public_api.ts` — import + trasa „Biorę udział"**

W imporcie (linia 20) dodaj `forbidAdmin` obok `optionalAuth`:
```ts
import { optionalAuth, forbidAdmin } from '../middleware/require-auth.js';
```
W trasie dołączania (obecnie `publicApi.post('/events/:id/attendees', optionalAuth, async (req, res) => {`) dołóż `forbidAdmin` po `optionalAuth` (anonim dalej przechodzi, admin → 403):
```ts
publicApi.post('/events/:id/attendees', optionalAuth, forbidAdmin, async (req, res) => {
```
> Rezygnację (DELETE `/events/:id/attendees`) zostawiamy bez zmian — admin i tak nie dołączy, więc nie ma czego usuwać.

- [ ] **Step 5: Typecheck/build — ma przejść**

Run: `cd backend && npm run build`
Expected: brak błędów TypeScript (import `forbidAdmin` rozpoznany, trasy poprawne).

- [ ] **Step 6: Sanity — testy jednostkowe nadal zielone**

Run: `cd backend && npm test`
Expected: PASS (brak regresji).

- [ ] **Step 7: Checkpoint**

Zostaw do review autora. Zmienione: `reservations_api.ts`, `reviews_api.ts`, `messages_api.ts`, `public_api.ts`.

---

## Task 3: Backend — router admina `GET /api/admin/me` + montaż

**Files:**
- Create: `backend/src/routes/admin_api.ts`
- Modify: `backend/src/server.ts` (import + `app.use('/api/admin', adminApi)`)

**Interfaces:**
- Consumes: `requireAuth`, `requireAdmin` (Task 1), `ok`/`fail` (`../lib/response.js`), `logger` (`../lib/logger.js`), `pool` (`../db/pool.js`).
- Produces: `export const adminApi: Router`. Trasa `GET /api/admin/me` → `ok('', { id, email, displayName })` dla admina; 403 dla nie-admina (z `requireAdmin`); 401 bez tokenu (z `requireAuth`).

> Guard `requireAdmin` jest już pokryty testem jednostkowym (Task 1); endpoint to cienka
> warstwa nad `SELECT`. Weryfikacja: build + (opcjonalnie) ręczny test `curl` w sekcji
> „Po wdrożeniu".

- [ ] **Step 1: Utwórz `backend/src/routes/admin_api.ts`**

```ts
import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { pool } from '../db/pool.js';

/**
 * Router panelu administratora. KAŻDA trasa wymaga zalogowanego admina
 * (`requireAuth` + `requireAdmin`). Na etapie Fundamentu jedyny endpoint to
 * `GET /me` — potwierdza dostęp i służy do testu łańcucha strażników.
 */
export const adminApi = Router();

const adminOnly = [requireAuth, requireAdmin];

interface AdminMeRow {
  id: number;
  email: string;
  displayName: string;
}

/** GET /api/admin/me — podstawowe dane zalogowanego admina. */
adminApi.get('/me', ...adminOnly, async (req, res) => {
  try {
    const [rows] = await pool.execute<AdminMeRow[] & import('mysql2').RowDataPacket[]>(
      `SELECT id, email, display_name AS displayName
         FROM users
        WHERE id = :id
        LIMIT 1`,
      { id: req.user!.id },
    );
    const me = rows[0];
    if (!me) return res.status(404).json(fail('api.admin.notFound'));
    return res.json(ok('', { id: me.id, email: me.email, displayName: me.displayName }));
  } catch (error) {
    logger.error('Błąd GET /admin/me', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```
> Jeśli istniejące zapytania w `query/**` typują wiersze inaczej (np. własny alias na
> `RowDataPacket`), dopasuj generyk `pool.execute<…>` do panującej konwencji w
> `backend/src/query/users/*` — zachowaj zwracane pola `id/email/displayName`.

- [ ] **Step 2: Zamontuj router w `backend/src/server.ts`**

Dodaj import obok pozostałych routerów (po linii z `eventsApi`):
```ts
import { adminApi } from './routes/admin_api.js';
```
Dodaj montaż PRZED „łapaczem" `/api` (czyli przed `app.use('/api', offersApi)`):
```ts
app.use('/api/admin', adminApi);
```

- [ ] **Step 3: Typecheck/build — ma przejść**

Run: `cd backend && npm run build`
Expected: brak błędów TypeScript; `adminApi` rozpoznany i zamontowany.

- [ ] **Step 4: Sanity — testy jednostkowe nadal zielone**

Run: `cd backend && npm test`
Expected: PASS.

- [ ] **Step 5: Checkpoint**

Zostaw do review autora. Nowy: `admin_api.ts`; zmieniony: `server.ts`.

---

## Task 4: Frontend — helper `homePathForRole`

**Files:**
- Create: `frontend/src/core/auth/homePath.ts`
- Test: `frontend/src/core/auth/__test/homePath.test.ts`

**Interfaces:**
- Consumes: `UserRole` (`../../types/models`).
- Produces: `homePathForRole(role: UserRole | null): string` — `'admin'` → `'/admin'`; pozostałe i `null` → `'/konto'`. Jedno źródło prawdy „gdzie mieszka rola" — używane przez przekierowanie po logowaniu (Task 5) i `RedirectAdminHome` (Task 6).

- [ ] **Step 1: Napisz test `frontend/src/core/auth/__test/homePath.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { homePathForRole } from '../homePath';

describe('homePathForRole', () => {
  it('admin → /admin', () => expect(homePathForRole('admin')).toBe('/admin'));
  it('farmer → /konto', () => expect(homePathForRole('farmer')).toBe('/konto'));
  it('customer → /konto', () => expect(homePathForRole('customer')).toBe('/konto'));
  it('null → /konto', () => expect(homePathForRole(null)).toBe('/konto'));
});
```

- [ ] **Step 2: Uruchom test — czerwony**

Run: `cd frontend && npx vitest run src/core/auth/__test/homePath.test.ts`
Expected: FAIL — moduł `../homePath` nie istnieje.

- [ ] **Step 3: Utwórz `frontend/src/core/auth/homePath.ts`**

```ts
import type { UserRole } from '../../types/models';

/**
 * Dokąd „należy" dana rola — wspólne źródło prawdy dla przekierowań.
 * Admin = konto systemowe → panel `/admin`. Pozostali (i brak roli) → panel `/konto`.
 */
export const homePathForRole = (role: UserRole | null): string =>
  role === 'admin' ? '/admin' : '/konto';
```

- [ ] **Step 4: Uruchom test — zielony**

Run: `cd frontend && npx vitest run src/core/auth/__test/homePath.test.ts`
Expected: PASS.

- [ ] **Step 5: Checkpoint**

Zostaw do review autora. Nowe: `homePath.ts`, `__test/homePath.test.ts`.

---

## Task 5: Frontend — `login()` zwraca usera + przekierowanie wg roli

**Files:**
- Modify: `frontend/src/core/auth/auth.ts` (typ `login`)
- Modify: `frontend/src/core/auth/AuthContext.tsx` (impl `login` zwraca `PublicUser`)
- Modify: `frontend/src/pages/Login/useLoginForm.ts` (przekierowanie przez `homePathForRole`)

**Interfaces:**
- Consumes: `homePathForRole` (Task 4); `PublicUser` (`../../api/auth`).
- Produces: `login(email, password): Promise<PublicUser>` (zamiast `Promise<void>`).

> Logikę „dokąd po logowaniu" pokrywa test helpera (Task 4). Tu zmiana jest cienka
> i mocno spleciona z kontekstem/UI — weryfikacja typecheckiem i ręcznym testem logowania.

- [ ] **Step 1: `auth.ts` — zmień typ `login`**

Obecnie: `login: (email: string, password: string) => Promise<void>;`
Na:
```ts
login: (email: string, password: string) => Promise<PublicUser>;
```
(`PublicUser` jest już importowany w tym pliku — `import type { PublicUser } from '../../api/auth';`.)

- [ ] **Step 2: `AuthContext.tsx` — `login` zwraca usera**

Zamień obecną implementację:
```ts
const login = async (email: string, password: string) => {
  const res = await loginRequest({ email, password });
  if (res.data) {
    setUser(res.data.user);
    setAccessToken(res.data.accessToken);
    storeToken(res.data.accessToken);
    setStatus('authenticated');
  }
};
```
na (błąd i tak rzuca `ApiError` w warstwie `request()`, więc po sukcesie `res.data` istnieje):
```ts
const login = async (email: string, password: string): Promise<PublicUser> => {
  const res = await loginRequest({ email, password });
  setUser(res.data!.user);
  setAccessToken(res.data!.accessToken);
  storeToken(res.data!.accessToken);
  setStatus('authenticated');
  return res.data!.user;
};
```

- [ ] **Step 3: `useLoginForm.ts` — przekierowanie wg roli**

Dodaj import:
```ts
import { homePathForRole } from '../../core/auth/homePath';
```
Zamień fragment w `handleSubmit`:
```ts
await login(values.email, values.password);
notifications.show({ color: 'green', message: t('api.auth.loginSuccess') });
navigate('/konto');
```
na:
```ts
const user = await login(values.email, values.password);
notifications.show({ color: 'green', message: t('api.auth.loginSuccess') });
navigate(homePathForRole(user.role));
```

- [ ] **Step 4: Typecheck — ma przejść**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów (sygnatura `login` spójna w `auth.ts`, `AuthContext.tsx`, konsumentach).

- [ ] **Step 5: Sanity — testy zielone**

Run: `cd frontend && npm test`
Expected: PASS (brak regresji; istniejące testy auth/login nadal działają).

- [ ] **Step 6: Checkpoint**

Zostaw do review autora. Zmienione: `auth.ts`, `AuthContext.tsx`, `useLoginForm.ts`.

---

## Task 6: Frontend — guardy `RequireAdmin` i `RedirectAdminHome`

**Files:**
- Create: `frontend/src/core/auth/RequireAdmin.tsx`
- Create: `frontend/src/core/auth/RedirectAdminHome.tsx`
- Test: `frontend/src/core/auth/__test/RequireAdmin.test.tsx`
- Test: `frontend/src/core/auth/__test/RedirectAdminHome.test.tsx`

**Interfaces:**
- Consumes: `useRole` (`./useRole`, daje `isAdmin`); `Navigate` (react-router-dom).
- Produces:
  - `RequireAdmin({ children }: { children: ReactNode })` — nie-admin → `<Navigate to="/konto" replace />`; admin → dzieci. Zakłada owinięcie w `ProtectedRoute`.
  - `RedirectAdminHome({ children }: { children: ReactNode })` — admin → `<Navigate to="/admin" replace />`; reszta → dzieci. Owija panel `/konto`, żeby admin tam nie wchodził.

- [ ] **Step 1: Napisz test `__test/RequireAdmin.test.tsx`**

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { RequireAdmin } from '../RequireAdmin';

const { useRoleMock } = vi.hoisted(() => ({ useRoleMock: vi.fn() }));
vi.mock('../useRole', () => ({ useRole: useRoleMock }));

const renderAt = () =>
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/admin" element={<RequireAdmin><div>PANEL</div></RequireAdmin>} />
        <Route path="/konto" element={<div>KONTO</div>} />
      </Routes>
    </MemoryRouter>,
  );

describe('RequireAdmin', () => {
  beforeEach(() => useRoleMock.mockReset());

  it('admin → renderuje dzieci', () => {
    useRoleMock.mockReturnValue({ isAdmin: true });
    renderAt();
    expect(screen.getByText('PANEL')).toBeInTheDocument();
  });

  it('nie-admin → przekierowanie na /konto', () => {
    useRoleMock.mockReturnValue({ isAdmin: false });
    renderAt();
    expect(screen.getByText('KONTO')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Napisz test `__test/RedirectAdminHome.test.tsx`**

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { RedirectAdminHome } from '../RedirectAdminHome';

const { useRoleMock } = vi.hoisted(() => ({ useRoleMock: vi.fn() }));
vi.mock('../useRole', () => ({ useRole: useRoleMock }));

const renderAt = () =>
  render(
    <MemoryRouter initialEntries={['/konto']}>
      <Routes>
        <Route path="/konto" element={<RedirectAdminHome><div>KONTO</div></RedirectAdminHome>} />
        <Route path="/admin" element={<div>PANEL</div>} />
      </Routes>
    </MemoryRouter>,
  );

describe('RedirectAdminHome', () => {
  beforeEach(() => useRoleMock.mockReset());

  it('admin → przekierowanie na /admin', () => {
    useRoleMock.mockReturnValue({ isAdmin: true });
    renderAt();
    expect(screen.getByText('PANEL')).toBeInTheDocument();
  });

  it('nie-admin → renderuje dzieci (/konto)', () => {
    useRoleMock.mockReturnValue({ isAdmin: false });
    renderAt();
    expect(screen.getByText('KONTO')).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Uruchom testy — czerwone**

Run: `cd frontend && npx vitest run src/core/auth/__test/RequireAdmin.test.tsx src/core/auth/__test/RedirectAdminHome.test.tsx`
Expected: FAIL — moduły `../RequireAdmin`, `../RedirectAdminHome` nie istnieją.

- [ ] **Step 4: Utwórz `RequireAdmin.tsx`**

```tsx
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useRole } from './useRole';

/**
 * Strażnik tras tylko dla ADMINA. Nie-admina (zalogowanego) przerzucamy na `/konto`
 * — NIE na logowanie (jest zalogowany). Zakłada owinięcie w `ProtectedRoute`
 * (sesja gotowa, rola znana). `replace`, by zablokowana trasa nie wpadła do historii.
 */
export const RequireAdmin = ({ children }: { children: ReactNode }) => {
  const { isAdmin } = useRole();
  if (!isAdmin) return <Navigate to="/konto" replace />;
  return <>{children}</>;
};
```

- [ ] **Step 5: Utwórz `RedirectAdminHome.tsx`**

```tsx
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useRole } from './useRole';

/**
 * Admin = konto systemowe i nie korzysta z panelu `/konto`. Owija panel użytkownika
 * i przerzuca admina do `/admin`, żeby istniał dokładnie jeden „dom" dla każdej roli.
 */
export const RedirectAdminHome = ({ children }: { children: ReactNode }) => {
  const { isAdmin } = useRole();
  if (isAdmin) return <Navigate to="/admin" replace />;
  return <>{children}</>;
};
```

- [ ] **Step 6: Uruchom testy — zielone**

Run: `cd frontend && npx vitest run src/core/auth/__test/RequireAdmin.test.tsx src/core/auth/__test/RedirectAdminHome.test.tsx`
Expected: PASS.

- [ ] **Step 7: Checkpoint**

Zostaw do review autora. Nowe: `RequireAdmin.tsx`, `RedirectAdminHome.tsx`, oba pliki testów.

---

## Task 7: Frontend — i18n `admin.*` + szkielet panelu

**Files:**
- Modify: `frontend/src/core/locale/locale.ts` (nowy klucz główny `admin`)
- Create: `frontend/src/pages/Admin/nav.ts`
- Create: `frontend/src/pages/Admin/useAdminLayout.ts`
- Create: `frontend/src/pages/Admin/AdminNav.tsx`
- Create: `frontend/src/pages/Admin/AdminBottomBar.tsx`
- Create: `frontend/src/pages/Admin/AdminLayout.tsx`
- Create: `frontend/src/pages/Admin/overview/AdminOverviewPage.tsx`

**Interfaces:**
- Consumes: `useAuth` (`../../core/auth/auth`), `useDisclosure` (`@mantine/hooks`), Mantine (`AppShell`, `Drawer`, `NavLink`, `Stack`, `Button`, `Badge`, `Group`, `Text`, `Title`), `lucide-react`, `react-i18next`, `react-router-dom`, `Logo` (`../../components/Logo`).
- Produces:
  - `ADMIN_NAV_ITEMS: AdminNavItem[]`, `isAdminNavActive(pathname, item): boolean`
  - `useAdminLayout(): { opened, toggle, close, user, handleLogout }`
  - Komponenty: `AdminNav`, `AdminBottomBar`, `AdminLayout`, `AdminOverviewPage`.

> To warstwa widoku (bez logiki do unit-testu). Weryfikacja: typecheck + ręczny ogląd
> panelu w przeglądarce (robi autor — patrz „Po wdrożeniu").

- [ ] **Step 1: Dodaj klucz `admin` do `frontend/src/core/locale/locale.ts`**

W obiekcie `pl`, jako nowy klucz główny najwyższego poziomu (np. po `account`):
```ts
  admin: {
    soon: 'Wkrótce',
    logout: 'Wyloguj się',
    roleBadge: 'Administrator',
    nav: {
      overview: 'Przegląd',
      users: 'Użytkownicy',
      moderation: 'Moderacja',
      messages: 'Wiadomości',
      audit: 'Audit log',
      stats: 'Statystyki',
    },
    overview: {
      title: 'Panel administratora',
      lead: 'Stąd zarządzasz użytkownikami, treściami i komunikacją w aplikacji. Kolejne moduły pojawią się wkrótce.',
    },
  },
```

- [ ] **Step 2: Utwórz `frontend/src/pages/Admin/nav.ts`**

```ts
import type { LucideIcon } from 'lucide-react';
import { LayoutDashboard, Users, ShieldAlert, Mail, ScrollText, BarChart3 } from 'lucide-react';

/**
 * Pozycja nawigacji panelu admina.
 * - `soon` = moduł jeszcze niezaimplementowany (pozycja nieaktywna z plakietką „wkrótce").
 */
export interface AdminNavItem {
  to: string;
  labelKey: string;
  icon: LucideIcon;
  end?: boolean;
  soon?: boolean;
}

/** Pełna nawigacja panelu — jedno źródło prawdy. Aktywny tylko „Przegląd". */
export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { to: '/admin', labelKey: 'admin.nav.overview', icon: LayoutDashboard, end: true },
  { to: '/admin/uzytkownicy', labelKey: 'admin.nav.users', icon: Users, soon: true },
  { to: '/admin/moderacja', labelKey: 'admin.nav.moderation', icon: ShieldAlert, soon: true },
  { to: '/admin/wiadomosci', labelKey: 'admin.nav.messages', icon: Mail, soon: true },
  { to: '/admin/audit', labelKey: 'admin.nav.audit', icon: ScrollText, soon: true },
  { to: '/admin/statystyki', labelKey: 'admin.nav.stats', icon: BarChart3, soon: true },
];

/** Czy pozycja jest aktywna dla danej ścieżki (trasa `end` tylko przy dokładnym trafieniu). */
export const isAdminNavActive = (pathname: string, item: AdminNavItem): boolean =>
  item.end ? pathname === item.to : pathname.startsWith(item.to);
```

- [ ] **Step 3: Utwórz `frontend/src/pages/Admin/useAdminLayout.ts`**

```ts
import { useDisclosure } from '@mantine/hooks';
import { useAuth } from '../../core/auth/auth';

/**
 * Logika ramki panelu admina (widok trzyma `AdminLayout`):
 *  - `opened`/`toggle`/`close` — stan wysuwanego menu na telefonie,
 *  - `user` — zalogowany admin (do nagłówka),
 *  - `handleLogout` — wylogowanie (po nim ProtectedRoute zrzuca na logowanie).
 */
export const useAdminLayout = () => {
  const [opened, { toggle, close }] = useDisclosure(false);
  const { user, logout } = useAuth();

  const handleLogout = () => void logout();

  return { opened, toggle, close, user, handleLogout };
};
```

- [ ] **Step 4: Utwórz `frontend/src/pages/Admin/AdminNav.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink, useLocation } from 'react-router-dom';
import { Badge, Button, Group, NavLink, Stack, Text } from '@mantine/core';
import { LogOut } from 'lucide-react';
import { useAuth } from '../../core/auth/auth';
import { ADMIN_NAV_ITEMS, isAdminNavActive } from './nav';

/**
 * Zawartość nawigacji panelu admina — wspólna dla navbara (desktop) i Drawera (telefon).
 * Pozycje `soon` są nieaktywne z plakietką „wkrótce". `onNavigate` zamyka szufladę na telefonie.
 */
export const AdminNav = ({
  onNavigate,
  onLogout,
}: {
  onNavigate?: () => void;
  onLogout: () => void;
}) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { user } = useAuth();

  return (
    <Stack h="100%" gap="md">
      <Stack gap={2}>
        <Text fw={700}>{user?.displayName}</Text>
        <Badge color="forest" variant="light" w="fit-content">
          {t('admin.roleBadge')}
        </Badge>
      </Stack>

      <Stack gap={4} style={{ flex: 1 }}>
        {ADMIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          if (item.soon) {
            return (
              <NavLink
                key={item.to}
                label={
                  <Group justify="space-between" wrap="nowrap">
                    <span>{t(item.labelKey as never)}</span>
                    <Badge size="xs" variant="light" color="gray">
                      {t('admin.soon')}
                    </Badge>
                  </Group>
                }
                leftSection={<Icon size={18} />}
                disabled
                style={{ borderRadius: 10 }}
              />
            );
          }
          return (
            <NavLink
              key={item.to}
              component={RouterNavLink}
              to={item.to}
              end={item.end}
              label={t(item.labelKey as never)}
              leftSection={<Icon size={18} />}
              active={isAdminNavActive(pathname, item)}
              onClick={onNavigate}
              color="forest"
              variant="light"
              style={{ borderRadius: 10 }}
            />
          );
        })}
      </Stack>

      <Button
        variant="subtle"
        color="forest"
        fullWidth
        justify="flex-start"
        leftSection={<LogOut size={18} />}
        onClick={onLogout}
      >
        {t('admin.logout')}
      </Button>
    </Stack>
  );
};
```

- [ ] **Step 5: Utwórz `frontend/src/pages/Admin/AdminBottomBar.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { NavLink as RouterNavLink } from 'react-router-dom';
import { Group, UnstyledButton, Text } from '@mantine/core';
import { LayoutDashboard } from 'lucide-react';

/**
 * Dolny pasek panelu admina — TYLKO telefon. Na etapie Fundamentu aktywny jest jeden
 * moduł (Przegląd), więc pasek ma na razie jeden skrót; rozbuduje się z modułami.
 */
export const AdminBottomBar = () => {
  const { t } = useTranslation();
  return (
    <Group h="100%" px="md" justify="space-around" align="center">
      <UnstyledButton component={RouterNavLink} to="/admin" end>
        <Group gap={4} align="center">
          <LayoutDashboard size={20} />
          <Text size="sm">{t('admin.nav.overview')}</Text>
        </Group>
      </UnstyledButton>
    </Group>
  );
};
```

- [ ] **Step 6: Utwórz `frontend/src/pages/Admin/AdminLayout.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';
import { AppShell, Burger, Drawer, Group } from '@mantine/core';
import { useAdminLayout } from './useAdminLayout';
import { AdminNav } from './AdminNav';
import { AdminBottomBar } from './AdminBottomBar';
import { Logo } from '../../components/Logo';

/**
 * Ramka panelu administratora (`/admin/*`) na bazie Mantine `AppShell` — osobna od
 * panelu rolnika (konto systemowe ≠ konto użytkownika). Układ jak w panelu rolnika:
 * header (logo + hamburger na telefonie), navbar na desktopie, Drawer z prawej na
 * telefonie, dolny pasek tylko na telefonie. To sam WIDOK — logika w `useAdminLayout`.
 */
export const AdminLayout = () => {
  const { t } = useTranslation();
  const { opened, toggle, close, handleLogout } = useAdminLayout();

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{ width: 264, breakpoint: 'sm', collapsed: { mobile: true } }}
      footer={{ height: { base: 64, sm: 0 } }}
      padding="md"
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Logo to="/admin" size={44} />
          <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label={t('admin.nav.overview')} />
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="md">
        <AdminNav onLogout={handleLogout} />
      </AppShell.Navbar>

      <Drawer
        opened={opened}
        onClose={close}
        position="right"
        size="75%"
        padding="md"
        title={<Logo size={36} />}
        hiddenFrom="sm"
        styles={{
          content: { display: 'flex', flexDirection: 'column' },
          body: { flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 },
        }}
      >
        <AdminNav onNavigate={close} onLogout={handleLogout} />
      </Drawer>

      <AppShell.Footer hiddenFrom="sm">
        <AdminBottomBar />
      </AppShell.Footer>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
};
```

- [ ] **Step 7: Utwórz `frontend/src/pages/Admin/overview/AdminOverviewPage.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Stack, Title, Text } from '@mantine/core';

/** Strona startowa panelu admina (placeholder — bez danych; statystyki to Punkt 5). */
export const AdminOverviewPage = () => {
  const { t } = useTranslation();
  return (
    <Stack gap="sm">
      <Title order={2}>{t('admin.overview.title')}</Title>
      <Text c="dimmed" maw={640}>{t('admin.overview.lead')}</Text>
    </Stack>
  );
};
```

- [ ] **Step 8: Typecheck — ma przejść**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów (importy Mantine/lucide/router poprawne; klucze i18n istnieją).

> Jeśli `t(item.labelKey as never)` zgłosi problem typów i18n, sprawdź jak robi to
> `AccountNav.tsx` (używa dokładnie `t(item.labelKey as never)`) i zachowaj ten wzorzec.

- [ ] **Step 9: Checkpoint**

Zostaw do review autora. Nowe pliki w `pages/Admin/**`; zmieniony `locale.ts`.

---

## Task 8: Frontend — routing `/admin` + ochrona `/konto` przed adminem

**Files:**
- Modify: `frontend/src/core/router.tsx`

**Interfaces:**
- Consumes: `AdminLayout`, `AdminOverviewPage` (Task 7); `RequireAdmin`, `RedirectAdminHome` (Task 6); istniejące `ProtectedRoute`.
- Produces: gałąź trasy `/admin` (chroniona + tylko admin) oraz owinięcie panelu `/konto` w `RedirectAdminHome`.

> Logika guardów pokryta w Task 6; tu czyste wiązanie tras — weryfikacja typecheckiem
> i ręcznym przejściem ścieżek (autor).

- [ ] **Step 1: Dodaj importy w `frontend/src/core/router.tsx`**

Obok istniejących importów guardów/layoutów:
```ts
import { RequireAdmin } from './auth/RequireAdmin';
import { RedirectAdminHome } from './auth/RedirectAdminHome';
import { AdminLayout } from '../pages/Admin/AdminLayout';
import { AdminOverviewPage } from '../pages/Admin/overview/AdminOverviewPage';
```

- [ ] **Step 2: Owiń panel `/konto` w `RedirectAdminHome`**

W gałęzi `/konto` zmień `element`:
```tsx
{
  path: '/konto',
  element: (
    <ProtectedRoute>
      <RedirectAdminHome>
        <AccountLayout />
      </RedirectAdminHome>
    </ProtectedRoute>
  ),
  children: [
    // ... bez zmian
```

- [ ] **Step 3: Dodaj gałąź `/admin`**

Jako nowy wpis najwyższego poziomu w tablicy `createBrowserRouter([...])` (np. tuż po gałęzi `/konto`):
```tsx
{
  path: '/admin',
  element: (
    <ProtectedRoute>
      <RequireAdmin>
        <AdminLayout />
      </RequireAdmin>
    </ProtectedRoute>
  ),
  children: [
    { index: true, element: <AdminOverviewPage /> },
  ],
},
```

- [ ] **Step 4: Typecheck — ma przejść**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów.

- [ ] **Step 5: Pełne testy — zielone**

Run: `cd frontend && npm test`
Expected: PASS (cały zestaw frontu).

- [ ] **Step 6: Checkpoint**

Zostaw do review autora. Zmieniony: `router.tsx`.

---

## Po wdrożeniu (ręczna weryfikacja autora)

1. **Bootstrap admina** (konto musi istnieć — najpierw rejestracja `maciejrosciszewski@gmail.com`):
   ```sql
   UPDATE users SET role = 'admin' WHERE email = 'maciejrosciszewski@gmail.com';
   ```
   (Do szybkich testów lokalnych można tymczasowo podnieść `klient@prostozpola.local`, a potem przywrócić `role='customer'`.)
2. **Logowanie jako admin** → ląduje na `/admin`; logowanie jako klient/rolnik → `/konto`.
3. **Admin wchodzi ręcznie na `/konto`** → przerzuca na `/admin`.
4. **Nie-admin wchodzi na `/admin`** → przerzuca na `/konto`.
5. **Panel `/admin`**: widać Przegląd (aktywny) + pozycje „wkrótce" (nieaktywne); na telefonie hamburger + Drawer + dolny pasek.
6. **`GET /api/admin/me`** z tokenem admina → 200 `{ id, email, displayName }`; z tokenem nie-admina → 403; bez tokenu → 401.
7. **Akcje klienckie jako admin** (próba rezerwacji / opinii / wiadomości / „Biorę udział") → 403.

---

## Self-review (wykonane przy pisaniu planu)

- **Pokrycie speca:** strażnicy (T1), blokada akcji klienckich (T2), endpoint `/me` (T3),
  przekierowanie po logowaniu (T4+T5), guardy front (T6), i18n + szkielet panelu z nawigacją
  „wkrótce" (T7), routing `/admin` + ochrona `/konto` (T8), bootstrap + testy ręczne (Po wdrożeniu). ✅
- **Placeholdery:** brak — każdy krok ma realny kod/komendę i oczekiwany wynik.
- **Spójność typów:** `homePathForRole(role: UserRole | null): string` używany identycznie w
  T5 i (pośrednio) przy projekcie guardów; `login(): Promise<PublicUser>` spójne w `auth.ts`,
  `AuthContext.tsx`, `useLoginForm.ts`; `AdminNavItem`/`isAdminNavActive` spójne w `nav.ts`,
  `AdminNav.tsx`, `AdminBottomBar.tsx`.
