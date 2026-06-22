# Panel administratora — Punkt 1: Użytkownicy (plan implementacji)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dać adminowi listę użytkowników z akcjami: blokowanie/odblokowanie, usuwanie, nadawanie/odbieranie roli admin — plus nakładkę ostrzegawczą na rezerwacjach, gdy druga strona jest zablokowana.

**Architecture:** Blokada to kolumna `users.blocked_at` (NULL=aktywne) sprawdzana przy logowaniu i w katalogu publicznym; akcje admina to funkcje domenowe w `query/admin/` (transakcje + reużycie `revoke_all_user_sessions`/`delete_account`), bronione czystymi, testowalnymi guardami; trasy w `admin_api.ts`. Front: zakładka `/admin/uzytkownicy` (lista przez `usePaginatedList`, akcje, modale potwierdzeń) + nakładka na karcie rezerwacji.

**Tech Stack:** Express + mysql2 (surowy SQL) + TypeScript; React + Vite + Mantine + react-router-dom + i18next; Vitest (backend: unit; frontend: Vitest + @testing-library/react).

**Spec źródłowy:** `docs/superpowers/specs/2026-06-22-panel-admina-01-uzytkownicy-design.md`

## Global Constraints

- **Arrow functions** wszędzie. Importy backendu z rozszerzeniem `.js` (ESM).
- **Testy w `__test/`** współlokowane; pliki `*.test.ts(x)`.
- **i18n:** zero tekstów na sztywno; teksty UI panelu pod `admin.users.*`; komunikaty serwera pod `api.*`.
- **Logika w hookach, widok w komponentach.** **Surowy SQL** przez pulę mysql2 (`namedPlaceholders`), bez ORM.
- **Modale** we wspólnym `forestModalHeaderStyles` (`frontend/src/components/forestModalStyles.ts`).
- **Admin = konto systemowe** (guardy z Punktu 0 zostają nietknięte).
- **Bezpieczniki (twarde, na backendzie):** nie na samym sobie (block/delete/demote); nie ostatni admin (demote/delete); blokować można tylko nie-admina; awansować tylko `customer`.
- **GIT — NIE commituj.** Commit robi autor po review (CLAUDE.md). Każde zadanie kończy się **Checkpointem** — zostaw zmiany w drzewie roboczym, nie wołaj `git commit`/`git push`.

### Komendy weryfikacji
- Backend testy: `cd backend && npm test` · pojedynczy: `cd backend && npx vitest run <ścieżka>` · build: `cd backend && npm run build`
- Frontend testy: `cd frontend && npm test` · pojedynczy: `cd frontend && npx vitest run <ścieżka>` · typecheck: `cd frontend && npx tsc -b`

### Pre-flight: migracje bazy dev (wykonuje AUTOR ręcznie na bazie `prosto_z_pola_dev`)
Te `ALTER`y są też odzwierciedlone w `schema.sql` (Task 1), ale istniejąca baza dev wymaga ich ręcznie:
```sql
ALTER TABLE users ADD COLUMN blocked_at DATETIME NULL AFTER email_verified_at;
ALTER TABLE audit_log MODIFY COLUMN action ENUM(
  'create','update','archive','restore','publish','hard_delete','login','logout','register',
  'email_verify_sent','email_verified','email_verify_resent',
  'password_reset_requested','password_reset','password_change','account_delete',
  'block_user','unblock_user','promote_to_admin','demote_from_admin') NOT NULL;
```
> Implementer NIE uruchamia migracji (brak dostępu do bazy w testach). Testy backendu są jednostkowe (mock puli) lub build — nie wymagają kolumny w realnej bazie.

---

## Task 1: Schema — `users.blocked_at`, ENUM audytu, typ `AuditAction`

**Files:**
- Modify: `backend/db/schema.sql`
- Modify: `backend/src/lib/audit.ts`

**Interfaces:**
- Produces: kolumna `users.blocked_at`; akcje audytu `block_user`/`unblock_user`/`promote_to_admin`/`demote_from_admin` w ENUM i w typie `AuditAction`.

- [ ] **Step 1: `schema.sql` — kolumna `blocked_at`**

W definicji tabeli `users`, zaraz po linii `email_verified_at DATETIME NULL ...`, dodaj:
```sql
  blocked_at      DATETIME      NULL,                         -- NULL = aktywne; data = konto zablokowane przez admina
```

- [ ] **Step 2: `schema.sql` — rozszerz ENUM `audit_log.action`**

Zamień definicję kolumny `action` w tabeli `audit_log` na (dołożone 4 nowe wartości na końcu):
```sql
  action        ENUM('create','update','archive','restore',
                     'publish','hard_delete','login',
                     'logout','register',
                     'email_verify_sent','email_verified','email_verify_resent',
                     'password_reset_requested','password_reset','password_change','account_delete',
                     'block_user','unblock_user','promote_to_admin','demote_from_admin') NOT NULL,
```

- [ ] **Step 3: `backend/src/lib/audit.ts` — rozszerz typ `AuditAction`**

Do unii `AuditAction` dopisz na końcu:
```ts
  | 'block_user' | 'unblock_user' | 'promote_to_admin' | 'demote_from_admin';
```
(usuwając `;` z poprzedniej ostatniej pozycji, jeśli trzeba — ma zostać jedna unia).

- [ ] **Step 4: Build — ma przejść**

Run: `cd backend && npm run build`
Expected: brak błędów TypeScript.

- [ ] **Step 5: Checkpoint** — zostaw do review. Zmienione: `schema.sql`, `audit.ts`.

---

## Task 2: Logowanie — blokada zablokowanego konta

**Files:**
- Modify: `backend/src/query/auth/find_user_for_login.ts`
- Modify: `backend/src/routes/auth_api.ts`
- Modify: `frontend/src/core/locale/locale.ts`

**Interfaces:**
- Consumes: typ `LoginUser`.
- Produces: `LoginUser.blockedAt: string | null`; logowanie zablokowanego → 403 `api.auth.accountBlocked`.

- [ ] **Step 1: `find_user_for_login.ts` — selektuj `blocked_at`, rozszerz typ**

W interfejsie `LoginUser` dodaj pole:
```ts
  emailVerifiedAt: string | null;
  blockedAt: string | null;
```
W zapytaniu SQL dodaj alias w SELECT (po `email_verified_at AS emailVerifiedAt`):
```sql
            email_verified_at AS emailVerifiedAt,
            blocked_at        AS blockedAt
```

- [ ] **Step 2: `auth_api.ts` — odrzuć zablokowanego po sprawdzeniu weryfikacji**

Bezpośrednio po bloku:
```ts
    if (user.emailVerifiedAt === null) {
      return res.status(403).json(fail('api.auth.emailNotVerified'));
    }
```
dodaj:
```ts
    if (user.blockedAt !== null) {
      return res.status(403).json(fail('api.auth.accountBlocked'));
    }
```

- [ ] **Step 3: `locale.ts` — komunikat `api.auth.accountBlocked`**

W bloku `api` → `auth` (gdzie są `emailNotVerified`, `invalidCredentials` itp.) dodaj klucz:
```ts
    accountBlocked: 'To konto zostało zablokowane. Skontaktuj się z administracją.',
```

- [ ] **Step 4: Weryfikacja**

Run: `cd backend && npm run build` → brak błędów.
Run: `cd backend && npm test` → PASS (brak regresji).
Run: `cd frontend && npx tsc -b` → brak błędów.

- [ ] **Step 5: Checkpoint** — zostaw do review.

---

## Task 3: Katalog publiczny — ukryj treści zablokowanych

**Files:**
- Modify: `backend/src/query/offers/list_public_offers.ts`
- Modify: `backend/src/query/offers/get_public_offer.ts`
- Modify: `backend/src/query/events/list_public_events.ts`
- Modify: `backend/src/query/farmers/get_public_farmer.ts`

**Interfaces:**
- Produces: oferty/wydarzenia/profil zablokowanego rolnika znikają z katalogu publicznego (warunek twardy, nie z parametrów frontu).

> Brak testów integracyjnych tras — weryfikacja: build + istniejące testy katalogu (`offer_catalog_select.test.ts`, `event_catalog_select.test.ts`, `get_public_farmer.test.ts`, `get_public_offer.test.ts`) muszą nadal przechodzić.

- [ ] **Step 1: `list_public_offers.ts` — dołóż warunek**

W klauzuli WHERE, gdzie jest `WHERE o.status = 'active'...`, dodaj `AND s.blocked_at IS NULL` zaraz po `o.status = 'active'` (alias `s` = `JOIN users s ON s.id = o.seller_id` już istnieje):
```sql
      WHERE o.status = 'active' AND s.blocked_at IS NULL
```
(zachowaj resztę linii: doklejane `${where.sql}${cur.sql}`).

- [ ] **Step 2: `get_public_offer.ts` — dołóż warunek na sprzedawcy**

Znajdź WHERE pobierające pojedynczą ofertę publiczną i dodaj warunek na zablokowanego sprzedawcę. Sprawdź alias JOIN-u na `users` (sprzedawca) i dodaj `AND <alias>.blocked_at IS NULL`. Jeśli zapytanie filtruje `o.status = 'active'`, dołóż warunek obok:
```sql
      AND <aliasSprzedawcy>.blocked_at IS NULL
```
> Przeczytaj plik, ustal faktyczny alias (np. `s`/`u`/`seller`) i dołóż warunek spójnie z istniejącym stylem.

- [ ] **Step 3: `list_public_events.ts` — dołóż warunek**

W WHERE `WHERE e.hidden_at IS NULL ...` dodaj `AND u.blocked_at IS NULL` (alias `u` = `JOIN users u ON u.id = e.organizer_id` już istnieje):
```sql
      WHERE e.hidden_at IS NULL AND u.blocked_at IS NULL
```

- [ ] **Step 4: `get_public_farmer.ts` — dołóż warunek**

W WHERE (`WHERE u.id = :id AND u.role = 'farmer' ...`) dodaj `AND u.blocked_at IS NULL`:
```sql
      WHERE u.id = :id AND u.role = 'farmer' AND u.blocked_at IS NULL
```

- [ ] **Step 5: Weryfikacja**

Run: `cd backend && npm run build` → brak błędów.
Run: `cd backend && npm test` → PASS (testy katalogu nadal zielone).

- [ ] **Step 6: Checkpoint** — zostaw do review.

---

## Task 4: Rezerwacje — flagi `farmerBlocked` / `customerBlocked`

**Files:**
- Modify: `backend/src/query/reservations/reservation_select.ts`

**Interfaces:**
- Produces: `ReservationRow.farmerBlocked: boolean`, `ReservationRow.customerBlocked: boolean` (czy strona zablokowana). Front wybierze właściwą wg perspektywy.

> Weryfikacja: build + istniejące testy. Nakładkę na froncie i typ `Reservation` (front) robią Task 11/12.

- [ ] **Step 1: `reservation_select.ts` — dodaj pola do `ReservationRow`**

W interfejsie `ReservationRow` (po `directions: string | null;`) dodaj:
```ts
  farmerBlocked: boolean;   // rolnik (seller) zablokowany — ostrzeżenie u klienta
  customerBlocked: boolean; // klient zablokowany — ostrzeżenie u rolnika
```

- [ ] **Step 2: `reservation_select.ts` — selektuj `blocked_at` obu stron**

W stałej `RESERVATION_SELECT`, w liście SELECT (np. zaraz po `s.loc_directions AS offerDirections`), dodaj:
```sql
         , s.blocked_at AS farmerBlockedAt, cu.blocked_at AS customerBlockedAt
```
(aliasy `s` = seller, `cu` = customer już są w JOIN-ach).

- [ ] **Step 3: `reservation_select.ts` — pola w `ReservationDbRow`**

W interfejsie `ReservationDbRow` (po `offerDirections: string | null;`) dodaj:
```ts
  farmerBlockedAt: string | Date | null;
  customerBlockedAt: string | Date | null;
```

- [ ] **Step 4: `reservation_select.ts` — mapuj na boolean w `mapReservationRows`**

W obiekcie zwracanym przez `rows.map((r) => ({ ... }))`, po `directions: r.offerDirections,` dodaj:
```ts
    farmerBlocked: r.farmerBlockedAt !== null,
    customerBlocked: r.customerBlockedAt !== null,
```

- [ ] **Step 5: Weryfikacja**

Run: `cd backend && npm run build` → brak błędów.
Run: `cd backend && npm test` → PASS.

- [ ] **Step 6: Checkpoint** — zostaw do review.

---

## Task 5: Guardy admina (czyste funkcje) — TDD

**Files:**
- Create: `backend/src/query/admin/guards.ts`
- Test: `backend/src/query/admin/__test/guards.test.ts`

**Interfaces:**
- Produces:
  - `type AdminGuardError = 'api.admin.cannotActOnSelf' | 'api.admin.lastAdmin' | 'api.admin.promoteOnlyCustomer' | 'api.admin.cannotBlockAdmin' | 'api.admin.userNotFound'`
  - `type AdminActionResult = { error: AdminGuardError | null }`
  - `selfGuard(actorId: number, targetId: number): AdminGuardError | null`
  - `promoteGuard(targetRole: string): AdminGuardError | null` (null tylko dla `customer`)
  - `blockGuard(targetRole: string): AdminGuardError | null` (błąd dla `admin`)
  - `lastAdminGuard(targetRole: string, adminCount: number): AdminGuardError | null` (błąd gdy target=admin i adminCount<=1)

- [ ] **Step 1: Napisz test `__test/guards.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { selfGuard, promoteGuard, blockGuard, lastAdminGuard } from '../guards';

describe('selfGuard', () => {
  it('ten sam id → błąd', () => expect(selfGuard(5, 5)).toBe('api.admin.cannotActOnSelf'));
  it('różne id → null', () => expect(selfGuard(5, 6)).toBeNull());
});

describe('promoteGuard', () => {
  it('customer → null', () => expect(promoteGuard('customer')).toBeNull());
  it('farmer → błąd', () => expect(promoteGuard('farmer')).toBe('api.admin.promoteOnlyCustomer'));
  it('admin → błąd', () => expect(promoteGuard('admin')).toBe('api.admin.promoteOnlyCustomer'));
});

describe('blockGuard', () => {
  it('admin → błąd', () => expect(blockGuard('admin')).toBe('api.admin.cannotBlockAdmin'));
  it('customer → null', () => expect(blockGuard('customer')).toBeNull());
  it('farmer → null', () => expect(blockGuard('farmer')).toBeNull());
});

describe('lastAdminGuard', () => {
  it('admin i 1 admin → błąd', () => expect(lastAdminGuard('admin', 1)).toBe('api.admin.lastAdmin'));
  it('admin i 2 adminów → null', () => expect(lastAdminGuard('admin', 2)).toBeNull());
  it('customer → null niezależnie od liczby', () => expect(lastAdminGuard('customer', 1)).toBeNull());
});
```

- [ ] **Step 2: Uruchom test — czerwony**

Run: `cd backend && npx vitest run src/query/admin/__test/guards.test.ts`
Expected: FAIL — moduł `../guards` nie istnieje.

- [ ] **Step 3: Utwórz `backend/src/query/admin/guards.ts`**

```ts
/** Kody błędów akcji administracyjnych na użytkownikach (klucze i18n po stronie serwera). */
export type AdminGuardError =
  | 'api.admin.cannotActOnSelf'
  | 'api.admin.lastAdmin'
  | 'api.admin.promoteOnlyCustomer'
  | 'api.admin.cannotBlockAdmin'
  | 'api.admin.userNotFound';

/** Wynik funkcji domenowej akcji admina (koperta błędu). */
export type AdminActionResult = { error: AdminGuardError | null };

/** Nie wolno działać na samym sobie (blokada/usunięcie/degradacja). */
export const selfGuard = (actorId: number, targetId: number): AdminGuardError | null =>
  actorId === targetId ? 'api.admin.cannotActOnSelf' : null;

/** Awansować na admina można WYŁĄCZNIE konto klienta. */
export const promoteGuard = (targetRole: string): AdminGuardError | null =>
  targetRole === 'customer' ? null : 'api.admin.promoteOnlyCustomer';

/** Blokować można tylko nie-admina (admina najpierw się degraduje). */
export const blockGuard = (targetRole: string): AdminGuardError | null =>
  targetRole === 'admin' ? 'api.admin.cannotBlockAdmin' : null;

/** Nie wolno zdegradować/usunąć ostatniego admina (zawsze ≥1 admin w systemie). */
export const lastAdminGuard = (targetRole: string, adminCount: number): AdminGuardError | null =>
  targetRole === 'admin' && adminCount <= 1 ? 'api.admin.lastAdmin' : null;
```

- [ ] **Step 4: Uruchom test — zielony**

Run: `cd backend && npx vitest run src/query/admin/__test/guards.test.ts`
Expected: PASS.

- [ ] **Step 5: Checkpoint** — zostaw do review.

---

## Task 6: Lista użytkowników — `list_users` (+ czysty builder filtra, TDD)

**Files:**
- Create: `backend/src/query/admin/list_users.ts`
- Test: `backend/src/query/admin/__test/users_filter.test.ts`

**Interfaces:**
- Produces:
  - `interface AdminUserRow { id; email; role; displayName; farmName; avatarUrl; emailVerifiedAt; blockedAt; createdAt; thumbsUp; thumbsDown }`
  - `type AdminUserRoleFilter = 'all' | 'farmer' | 'customer' | 'admin'`
  - `buildUsersFilter(role: AdminUserRoleFilter, q: string | undefined): { sql: string; params: Record<string, unknown> }` (czysty — testowalny)
  - `list_users(role, q, cursor, limit): Promise<Page<AdminUserRow>>`

- [ ] **Step 1: Napisz test `__test/users_filter.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { buildUsersFilter } from '../list_users';

describe('buildUsersFilter', () => {
  it('all bez szukajki → pusty warunek', () => {
    const f = buildUsersFilter('all', undefined);
    expect(f.sql).toBe('');
    expect(f.params).toEqual({});
  });

  it('filtr roli → warunek na role + param', () => {
    const f = buildUsersFilter('farmer', undefined);
    expect(f.sql).toContain('role = :role');
    expect(f.params.role).toBe('farmer');
  });

  it('szukajka → LIKE po display_name i email z parametrem %q%', () => {
    const f = buildUsersFilter('all', 'ola');
    expect(f.sql).toContain('display_name LIKE :q');
    expect(f.sql).toContain('email LIKE :q');
    expect(f.params.q).toBe('%ola%');
  });

  it('rola + szukajka → oba warunki', () => {
    const f = buildUsersFilter('customer', 'a@b');
    expect(f.sql).toContain('role = :role');
    expect(f.sql).toContain('LIKE :q');
    expect(f.params).toEqual({ role: 'customer', q: '%a@b%' });
  });
});
```

- [ ] **Step 2: Uruchom test — czerwony**

Run: `cd backend && npx vitest run src/query/admin/__test/users_filter.test.ts`
Expected: FAIL — `../list_users` nie istnieje.

- [ ] **Step 3: Utwórz `backend/src/query/admin/list_users.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

export type AdminUserRoleFilter = 'all' | 'farmer' | 'customer' | 'admin';

export interface AdminUserRow {
  id: number;
  email: string;
  role: 'farmer' | 'customer' | 'admin';
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: string | null;
  blockedAt: string | null;
  createdAt: string;
  thumbsUp: number;
  thumbsDown: number;
}

interface DbRow extends RowDataPacket {
  id: number;
  email: string;
  role: AdminUserRow['role'];
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: string | Date | null;
  blockedAt: string | Date | null;
  createdAt: string | Date;
  thumbsUp: number;
  thumbsDown: number;
}

const clampLimit = (limit: number): number => Math.min(Math.max(Math.trunc(limit) || 20, 1), 50);

/** Czysty builder warunku filtra (rola + szukajka). Wartości tylko przez named placeholders. */
export const buildUsersFilter = (
  role: AdminUserRoleFilter,
  q: string | undefined,
): { sql: string; params: Record<string, unknown> } => {
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};
  if (role !== 'all') {
    clauses.push('role = :role');
    params.role = role;
  }
  const term = q?.trim();
  if (term) {
    clauses.push('(display_name LIKE :q OR email LIKE :q)');
    params.q = `%${term}%`;
  }
  return { sql: clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '', params };
};

const iso = (v: string | Date | null): string | null => (v === null ? null : new Date(v).toISOString());

/** Lista użytkowników do panelu admina, najnowsi pierwsi, stronami (kursor: created_at DESC, id DESC). */
export const list_users = async (
  role: AdminUserRoleFilter,
  q: string | undefined,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<AdminUserRow>> => {
  const lim = clampLimit(limit);
  const filter = buildUsersFilter(role, q);
  // Kursor doklejamy jako AND/WHERE zależnie od tego, czy filtr już otworzył WHERE.
  const curSql = cursor
    ? `${filter.sql ? ' AND' : ' WHERE'} (created_at < :cv OR (created_at = :cv AND id < :cid))`
    : '';
  const curParams = cursor ? { cv: new Date(cursor.value), cid: cursor.id } : {};
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT id, email, role,
            display_name AS displayName, farm_name AS farmName, avatar_url AS avatarUrl,
            email_verified_at AS emailVerifiedAt, blocked_at AS blockedAt,
            created_at AS createdAt, thumbs_up AS thumbsUp, thumbs_down AS thumbsDown
       FROM users${filter.sql}${curSql}
      ORDER BY created_at DESC, id DESC
      LIMIT ${lim + 1}`,
    { ...filter.params, ...curParams },
  );
  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1];
  const items: AdminUserRow[] = kept.map((r) => ({
    id: r.id,
    email: r.email,
    role: r.role,
    displayName: r.displayName,
    farmName: r.farmName,
    avatarUrl: r.avatarUrl,
    emailVerifiedAt: iso(r.emailVerifiedAt),
    blockedAt: iso(r.blockedAt),
    createdAt: new Date(r.createdAt).toISOString(),
    thumbsUp: Number(r.thumbsUp),
    thumbsDown: Number(r.thumbsDown),
  }));
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), last.id) : null;
  return { items, nextCursor };
};
```

- [ ] **Step 4: Uruchom test — zielony**

Run: `cd backend && npx vitest run src/query/admin/__test/users_filter.test.ts`
Expected: PASS.

- [ ] **Step 5: Build**

Run: `cd backend && npm run build` → brak błędów.

- [ ] **Step 6: Checkpoint** — zostaw do review.

---

## Task 7: `block_user` / `unblock_user`

**Files:**
- Create: `backend/src/query/admin/block_user.ts`
- Create: `backend/src/query/admin/unblock_user.ts`

**Interfaces:**
- Consumes: `selfGuard`, `blockGuard`, `AdminActionResult` (Task 5); `revoke_all_user_sessions` (`../auth/revoke_all_user_sessions.js`).
- Produces:
  - `block_user(actorId: number, targetId: number): Promise<AdminActionResult>`
  - `unblock_user(actorId: number, targetId: number): Promise<AdminActionResult>`

> Logika bezpieczników pokryta testem w Task 5. Mutacje w transakcji — weryfikacja build.

- [ ] **Step 1: Utwórz `block_user.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { revoke_all_user_sessions } from '../auth/revoke_all_user_sessions.js';
import { selfGuard, blockGuard, type AdminActionResult } from './guards.js';

interface TargetRow extends RowDataPacket { id: number; role: string }

/** Blokuje konto: ustawia blocked_at i unieważnia sesje. Nie wolno: siebie, admina. */
export const block_user = async (actorId: number, targetId: number): Promise<AdminActionResult> => {
  const selfErr = selfGuard(actorId, targetId);
  if (selfErr) return { error: selfErr };
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute<TargetRow[]>(
      `SELECT id, role FROM users WHERE id = :id FOR UPDATE`,
      { id: targetId },
    );
    const target = rows[0];
    if (!target) { await conn.rollback(); return { error: 'api.admin.userNotFound' }; }
    const roleErr = blockGuard(target.role);
    if (roleErr) { await conn.rollback(); return { error: roleErr }; }
    await conn.execute(`UPDATE users SET blocked_at = NOW() WHERE id = :id`, { id: targetId });
    await revoke_all_user_sessions(conn, targetId);
    await conn.commit();
    return { error: null };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
```

- [ ] **Step 2: Utwórz `unblock_user.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { type AdminActionResult } from './guards.js';

interface TargetRow extends RowDataPacket { id: number }

/** Odblokowuje konto: czyści blocked_at. (Sesji nie przywracamy — użytkownik loguje się na nowo.) */
export const unblock_user = async (_actorId: number, targetId: number): Promise<AdminActionResult> => {
  const [rows] = await pool.execute<TargetRow[]>(`SELECT id FROM users WHERE id = :id`, { id: targetId });
  if (!rows[0]) return { error: 'api.admin.userNotFound' };
  await pool.execute(`UPDATE users SET blocked_at = NULL WHERE id = :id`, { id: targetId });
  return { error: null };
};
```

- [ ] **Step 3: Build**

Run: `cd backend && npm run build` → brak błędów.

- [ ] **Step 4: Checkpoint** — zostaw do review.

---

## Task 8: `promote_user` (awans klienta + czyszczenie footprintu)

**Files:**
- Create: `backend/src/query/admin/promote_user.ts`

**Interfaces:**
- Consumes: `selfGuard`, `promoteGuard`, `AdminActionResult` (Task 5); `revoke_all_user_sessions`.
- Produces: `promote_user(actorId: number, targetId: number): Promise<AdminActionResult>`

> Footprint czyszczony reużyciem kroków z `delete_account` (wiadomości/rozmowy/opinie) + jawne kasowanie rezerwacji i uczestnictw (przy awansie konto zostaje, więc brak kaskady FK). Weryfikacja build.

- [ ] **Step 1: Utwórz `promote_user.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { revoke_all_user_sessions } from '../auth/revoke_all_user_sessions.js';
import { selfGuard, promoteGuard, type AdminActionResult } from './guards.js';

interface TargetRow extends RowDataPacket { id: number; role: string }

/**
 * Awansuje konto KLIENTA na admina. W jednej transakcji czyści ślad aktywności klienckiej
 * (rezerwacje, uczestnictwa, wiadomości, opinie — jak przy usuwaniu konta, ale BEZ kasowania
 * konta), zmienia rolę na 'admin' i unieważnia sesje. Nie wolno: siebie, nie-klienta.
 */
export const promote_user = async (actorId: number, targetId: number): Promise<AdminActionResult> => {
  const selfErr = selfGuard(actorId, targetId);
  if (selfErr) return { error: selfErr };
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute<TargetRow[]>(
      `SELECT id, role FROM users WHERE id = :id FOR UPDATE`,
      { id: targetId },
    );
    const target = rows[0];
    if (!target) { await conn.rollback(); return { error: 'api.admin.userNotFound' }; }
    const roleErr = promoteGuard(target.role);
    if (roleErr) { await conn.rollback(); return { error: roleErr }; }

    // Rezerwacje klienta — usuń (admin nie rezerwuje).
    await conn.execute(`DELETE FROM reservations WHERE customer_id = :id`, { id: targetId });
    // Uczestnictwa „Biorę udział" — usuń.
    await conn.execute(`DELETE FROM event_attendees WHERE user_id = :id`, { id: targetId });
    // Wiadomości/rozmowy — jak w delete_account: odepnij i wyczyść (RODO + czyste konto systemowe).
    await conn.execute(
      `DELETE FROM conversations
        WHERE (customer_id = :id AND farmer_id IS NULL)
           OR (farmer_id = :id AND customer_id IS NULL)`,
      { id: targetId },
    );
    await conn.execute(`UPDATE messages SET body = '', sender_id = NULL WHERE sender_id = :id`, { id: targetId });
    await conn.execute(`UPDATE conversations SET customer_id = NULL WHERE customer_id = :id`, { id: targetId });
    await conn.execute(`UPDATE conversations SET farmer_id = NULL WHERE farmer_id = :id`, { id: targetId });
    // Opinie autorstwa klienta — anonimizuj (kciuk zostaje, liczniki rolników bez zmian).
    await conn.execute(`UPDATE reviews SET comment = NULL, author_id = NULL WHERE author_id = :id`, { id: targetId });

    // Zmiana roli + unieważnienie sesji (przeloguje się jako admin).
    await conn.execute(`UPDATE users SET role = 'admin' WHERE id = :id`, { id: targetId });
    await revoke_all_user_sessions(conn, targetId);

    await conn.commit();
    return { error: null };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
```

- [ ] **Step 2: Build**

Run: `cd backend && npm run build` → brak błędów.

- [ ] **Step 3: Checkpoint** — zostaw do review.

---

## Task 9: `demote_user` + `count_admins`

**Files:**
- Create: `backend/src/query/admin/count_admins.ts`
- Create: `backend/src/query/admin/demote_user.ts`

**Interfaces:**
- Consumes: `selfGuard`, `lastAdminGuard`, `AdminActionResult` (Task 5); `revoke_all_user_sessions`.
- Produces:
  - `count_admins(conn: PoolConnection): Promise<number>` — liczba kont admin.
  - `demote_user(actorId: number, targetId: number): Promise<AdminActionResult>`

- [ ] **Step 1: Utwórz `count_admins.ts`**

```ts
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';

interface CountRow extends RowDataPacket { n: number }

/** Liczba kont o roli admin (w ramach przekazanej transakcji — spójny odczyt). */
export const count_admins = async (conn: PoolConnection): Promise<number> => {
  const [rows] = await conn.execute<CountRow[]>(`SELECT COUNT(*) AS n FROM users WHERE role = 'admin'`);
  return Number(rows[0]?.n ?? 0);
};
```

- [ ] **Step 2: Utwórz `demote_user.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { revoke_all_user_sessions } from '../auth/revoke_all_user_sessions.js';
import { selfGuard, lastAdminGuard, type AdminActionResult } from './guards.js';
import { count_admins } from './count_admins.js';

interface TargetRow extends RowDataPacket { id: number; role: string }

/** Degraduje admina do klienta. Nie wolno: siebie, ostatniego admina. */
export const demote_user = async (actorId: number, targetId: number): Promise<AdminActionResult> => {
  const selfErr = selfGuard(actorId, targetId);
  if (selfErr) return { error: selfErr };
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.execute<TargetRow[]>(
      `SELECT id, role FROM users WHERE id = :id FOR UPDATE`,
      { id: targetId },
    );
    const target = rows[0];
    if (!target) { await conn.rollback(); return { error: 'api.admin.userNotFound' }; }
    const lastErr = lastAdminGuard(target.role, await count_admins(conn));
    if (lastErr) { await conn.rollback(); return { error: lastErr }; }
    await conn.execute(`UPDATE users SET role = 'customer' WHERE id = :id`, { id: targetId });
    await revoke_all_user_sessions(conn, targetId);
    await conn.commit();
    return { error: null };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
```

- [ ] **Step 3: Build**

Run: `cd backend && npm run build` → brak błędów.

- [ ] **Step 4: Checkpoint** — zostaw do review.

---

## Task 10: Trasy `admin_api` — users (lista + akcje + usuwanie)

**Files:**
- Modify: `backend/src/routes/admin_api.ts`
- Modify: `frontend/src/core/locale/locale.ts` (komunikaty `api.admin.*`)

**Interfaces:**
- Consumes: `list_users`, `block_user`, `unblock_user`, `promote_user`, `demote_user`, `count_admins`, `selfGuard`, `lastAdminGuard` (Tasks 5–9); `delete_account` (`../query/users/delete_account.js`); `writeAudit` (`../lib/audit.js`); `decodeCursor` (`../lib/cursor.js`); `env`, `fs`, `path`.
- Produces: trasy `GET /api/admin/users`, `POST /api/admin/users/:id/{block,unblock,promote,demote}`, `DELETE /api/admin/users/:id`.

> Brak testów integracyjnych tras — logika pokryta Tasks 5–9. Weryfikacja: build + testy.

- [ ] **Step 1: Importy w `admin_api.ts`**

Dodaj na górze (obok istniejących importów):
```ts
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';
import { decodeCursor } from '../lib/cursor.js';
import { writeAudit } from '../lib/audit.js';
import { delete_account } from '../query/users/delete_account.js';
import { list_users, type AdminUserRoleFilter } from '../query/admin/list_users.js';
import { block_user } from '../query/admin/block_user.js';
import { unblock_user } from '../query/admin/unblock_user.js';
import { promote_user } from '../query/admin/promote_user.js';
import { demote_user } from '../query/admin/demote_user.js';
import { count_admins } from '../query/admin/count_admins.js';
import { selfGuard, lastAdminGuard } from '../query/admin/guards.js';
import { pool } from '../db/pool.js';
```

- [ ] **Step 2: Helpery trasy w `admin_api.ts`**

Pod `const adminOnly = [...]` dodaj:
```ts
const parseId = (raw: string): number | null => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

const ROLE_FILTERS = new Set<AdminUserRoleFilter>(['all', 'farmer', 'customer', 'admin']);
const roleFilterOf = (raw: unknown): AdminUserRoleFilter =>
  typeof raw === 'string' && ROLE_FILTERS.has(raw as AdminUserRoleFilter) ? (raw as AdminUserRoleFilter) : 'all';
```

- [ ] **Step 3: `GET /api/admin/users`**

```ts
/** GET /api/admin/users — lista użytkowników (filtr roli + szukajka), paginacja kursorowa. */
adminApi.get('/users', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const limit = Number(req.query.limit) || 20;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const page = await list_users(roleFilterOf(req.query.role), q, cursor, limit);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/users', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 4: Akcje block/unblock/promote/demote (jeden wzór)**

```ts
/** Wspólny wykonawca akcji zwracającej AdminActionResult + audyt. */
const runUserAction = async (
  res: import('express').Response,
  result: { error: string | null },
  okMessage: string,
) => {
  if (result.error) return res.status(400).json(fail(result.error));
  return res.json(ok(okMessage));
};

adminApi.post('/users/:id/block', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const result = await block_user(req.user!.id, id);
    if (!result.error) {
      await writeAudit({ userId: req.user!.id, userEmail: null, action: 'block_user',
        entityType: 'user', entityId: id, ip: req.ip, userAgent: req.get('user-agent') });
    }
    return runUserAction(res, result, 'api.admin.userBlocked');
  } catch (error) {
    logger.error('Błąd POST /admin/users/:id/block', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.post('/users/:id/unblock', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const result = await unblock_user(req.user!.id, id);
    if (!result.error) {
      await writeAudit({ userId: req.user!.id, userEmail: null, action: 'unblock_user',
        entityType: 'user', entityId: id, ip: req.ip, userAgent: req.get('user-agent') });
    }
    return runUserAction(res, result, 'api.admin.userUnblocked');
  } catch (error) {
    logger.error('Błąd POST /admin/users/:id/unblock', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.post('/users/:id/promote', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const result = await promote_user(req.user!.id, id);
    if (!result.error) {
      await writeAudit({ userId: req.user!.id, userEmail: null, action: 'promote_to_admin',
        entityType: 'user', entityId: id, ip: req.ip, userAgent: req.get('user-agent') });
    }
    return runUserAction(res, result, 'api.admin.userPromoted');
  } catch (error) {
    logger.error('Błąd POST /admin/users/:id/promote', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.post('/users/:id/demote', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const result = await demote_user(req.user!.id, id);
    if (!result.error) {
      await writeAudit({ userId: req.user!.id, userEmail: null, action: 'demote_from_admin',
        entityType: 'user', entityId: id, ip: req.ip, userAgent: req.get('user-agent') });
    }
    return runUserAction(res, result, 'api.admin.userDemoted');
  } catch (error) {
    logger.error('Błąd POST /admin/users/:id/demote', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 5: `DELETE /api/admin/users/:id` (reużycie delete_account + pliki)**

```ts
/** DELETE /api/admin/users/:id — trwałe usunięcie konta (jak samodzielne, ale przez admina). */
adminApi.delete('/users/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const selfErr = selfGuard(req.user!.id, id);
    if (selfErr) return res.status(400).json(fail(selfErr));

    // Dociągnij target (rola + email) i sprawdź „ostatni admin".
    const conn = await pool.getConnection();
    let target: { role: string; email: string } | null = null;
    try {
      await conn.beginTransaction();
      const [rows] = await conn.execute<import('mysql2').RowDataPacket[]>(
        `SELECT role, email FROM users WHERE id = :id FOR UPDATE`,
        { id },
      );
      const r = rows[0] as { role: string; email: string } | undefined;
      if (!r) { await conn.rollback(); return res.status(400).json(fail('api.admin.userNotFound')); }
      const lastErr = lastAdminGuard(r.role, await count_admins(conn));
      if (lastErr) { await conn.rollback(); return res.status(400).json(fail(lastErr)); }
      target = r;
      await conn.commit();
    } finally {
      conn.release();
    }

    // Audyt PRZED usunięciem (z prawdziwym e-mailem targetu — delete_account go zanonimizuje).
    try {
      await writeAudit({ userId: req.user!.id, userEmail: null, action: 'account_delete',
        entityType: 'user', entityId: id, dataBefore: { email: target!.email },
        ip: req.ip, userAgent: req.get('user-agent') });
    } catch (auditErr) {
      logger.error('Nie udało się zapisać audytu usunięcia (admin)', { err: auditErr, id });
    }

    await delete_account(id);
    const dir = path.join(env.uploadDir, String(id));
    fs.rm(dir, { recursive: true, force: true }).catch((err) =>
      logger.error('Nie udało się usunąć katalogu uploadu usera (admin)', { err, id, dir }));

    return res.json(ok('api.admin.userDeleted'));
  } catch (error) {
    logger.error('Błąd DELETE /admin/users/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```
> Sprawdź w pliku, czy `env` ma pole `uploadDir` pod tą nazwą (jak w `account_api.ts`: `env.uploadDir`). Jeśli ścieżka importu `env` różni się od `'../config/env.js'`, dopasuj do tego, co importuje `account_api.ts`.

- [ ] **Step 6: `locale.ts` — komunikaty `api.admin.*`**

W bloku `api` → `admin` (gdzie jest już `notFound`) dodaj:
```ts
    cannotActOnSelf: 'Nie możesz wykonać tej akcji na własnym koncie.',
    lastAdmin: 'To ostatni administrator — nie można go zdegradować ani usunąć.',
    promoteOnlyCustomer: 'Adminem można uczynić tylko konto klienta.',
    cannotBlockAdmin: 'Nie można zablokować administratora. Najpierw odbierz rolę admina.',
    userNotFound: 'Nie znaleziono użytkownika.',
    userBlocked: 'Konto zostało zablokowane.',
    userUnblocked: 'Konto zostało odblokowane.',
    userPromoted: 'Użytkownik został administratorem.',
    userDemoted: 'Odebrano rolę administratora.',
    userDeleted: 'Konto zostało usunięte.',
```

- [ ] **Step 7: Weryfikacja**

Run: `cd backend && npm run build` → brak błędów.
Run: `cd backend && npm test` → PASS.
Run: `cd frontend && npx tsc -b` → brak błędów (locale to TS).

- [ ] **Step 8: Checkpoint** — zostaw do review.

---

## Task 11: Frontend — typy `AdminUser`, flagi rezerwacji, klient API

**Files:**
- Modify: `frontend/src/types/models.ts`
- Create: `frontend/src/api/admin.ts`

**Interfaces:**
- Produces:
  - `AdminUser` (front) + `AdminUserRoleFilter`,
  - pola `farmerBlocked`/`customerBlocked` w `Reservation`,
  - klient API: `listUsers`, `blockUser`, `unblockUser`, `promoteUser`, `demoteUser`, `deleteUser`.

- [ ] **Step 1: `models.ts` — flagi w `Reservation`**

W interfejsie `Reservation` (po `directions: string | null;`) dodaj:
```ts
  farmerBlocked: boolean;   // rolnik zablokowany — ostrzeżenie w panelu klienta
  customerBlocked: boolean; // klient zablokowany — ostrzeżenie w panelu rolnika
```

- [ ] **Step 2: `models.ts` — typ `AdminUser`**

Dodaj na końcu pliku:
```ts
/** Użytkownik w panelu administratora (lista + akcje). */
export interface AdminUser {
  id: number;
  email: string;
  role: UserRole;
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: string | null;
  blockedAt: string | null;
  createdAt: string;
  thumbsUp: number;
  thumbsDown: number;
}

/** Filtr roli na liście użytkowników panelu admina. */
export type AdminUserRoleFilter = 'all' | 'farmer' | 'customer' | 'admin';
```

- [ ] **Step 3: Utwórz `frontend/src/api/admin.ts`**

```ts
import { apiGet, apiPost, apiSend } from './client';
import type { AdminUser, AdminUserRoleFilter, Page } from '../types/models';

/** Buduje query-string `?cursor=&limit=&role=&q=` (pomija puste i role='all'). */
const listQuery = (cursor: string | undefined, role: AdminUserRoleFilter, q: string): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (role !== 'all') p.set('role', role);
  if (q.trim()) p.set('q', q.trim());
  const qs = p.toString();
  return qs ? `?${qs}` : '';
};

/** Lista użytkowników (panel admina), strona po stronie. */
export const listUsers = (cursor: string | undefined, role: AdminUserRoleFilter, q: string) =>
  apiGet<Page<AdminUser>>(`/api/admin/users${listQuery(cursor, role, q)}`);

export const blockUser = (id: number) => apiPost<null>(`/api/admin/users/${id}/block`, {});
export const unblockUser = (id: number) => apiPost<null>(`/api/admin/users/${id}/unblock`, {});
export const promoteUser = (id: number) => apiPost<null>(`/api/admin/users/${id}/promote`, {});
export const demoteUser = (id: number) => apiPost<null>(`/api/admin/users/${id}/demote`, {});
export const deleteUser = (id: number) => apiSend<null>('DELETE', `/api/admin/users/${id}`);
```

- [ ] **Step 4: Typecheck**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów. (Uwaga: dodanie pól do `Reservation` może wymusić uzupełnienie w testach/fixture'ach rezerwacji — jeśli `tsc -b` wskaże takie miejsce, dopełnij `farmerBlocked: false, customerBlocked: false`.)

- [ ] **Step 5: Checkpoint** — zostaw do review.

---

## Task 12: Frontend — nakładka „zablokowany" na karcie rezerwacji

**Files:**
- Create: `frontend/src/pages/Account/reservations/counterpartyBlocked.ts`
- Test: `frontend/src/pages/Account/reservations/__test/counterpartyBlocked.test.ts`
- Modify: `frontend/src/pages/Account/reservations/ReservationCard.tsx`
- Modify: `frontend/src/core/locale/locale.ts`

**Interfaces:**
- Consumes: `Reservation` (Task 11), perspektywa `'farmer' | 'customer'`.
- Produces: `isCounterpartyBlocked(perspective, reservation): boolean` + render ostrzeżenia w `ReservationCard`.

- [ ] **Step 1: Napisz test `__test/counterpartyBlocked.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { isCounterpartyBlocked } from '../counterpartyBlocked';

const base = { farmerBlocked: false, customerBlocked: false } as const;

describe('isCounterpartyBlocked', () => {
  it('klient widzi zablokowanego rolnika', () => {
    expect(isCounterpartyBlocked('customer', { ...base, farmerBlocked: true })).toBe(true);
  });
  it('klient: rolnik aktywny → false', () => {
    expect(isCounterpartyBlocked('customer', { ...base, customerBlocked: true })).toBe(false);
  });
  it('rolnik widzi zablokowanego klienta', () => {
    expect(isCounterpartyBlocked('farmer', { ...base, customerBlocked: true })).toBe(true);
  });
  it('rolnik: klient aktywny → false', () => {
    expect(isCounterpartyBlocked('farmer', { ...base, farmerBlocked: true })).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom test — czerwony**

Run: `cd frontend && npx vitest run src/pages/Account/reservations/__test/counterpartyBlocked.test.ts`
Expected: FAIL — moduł nie istnieje.

- [ ] **Step 3: Utwórz `counterpartyBlocked.ts`**

```ts
/** Czy druga strona rezerwacji jest zablokowana (z perspektywy oglądającego). */
export const isCounterpartyBlocked = (
  perspective: 'farmer' | 'customer',
  r: { farmerBlocked: boolean; customerBlocked: boolean },
): boolean => (perspective === 'customer' ? r.farmerBlocked : r.customerBlocked);
```

- [ ] **Step 4: Uruchom test — zielony**

Run: `cd frontend && npx vitest run src/pages/Account/reservations/__test/counterpartyBlocked.test.ts`
Expected: PASS.

- [ ] **Step 5: `ReservationCard.tsx` — render ostrzeżenia**

Dodaj import:
```ts
import { Alert } from '@mantine/core';
import { isCounterpartyBlocked } from './counterpartyBlocked';
```
W ciele komponentu (po wyliczeniu `const isFarmer = ...`) policz:
```ts
  const blockedWarning = isCounterpartyBlocked(perspective, r);
```
W JSX, na górze treści karty (przed/nad sekcją z ofertą i drugą stroną — wybierz miejsce dobrze widoczne, spójne ze strukturą karty), wstaw:
```tsx
      {blockedWarning && (
        <Alert color="tomato" variant="light" title={t('reservations.blocked.title')}>
          {t('reservations.blocked.body')}
        </Alert>
      )}
```
> Przeczytaj strukturę `ReservationCard` i umieść `Alert` tak, by był widoczny w obrębie treści karty (np. tuż pod nagłówkiem statusu). Zachowaj istniejący układ.

- [ ] **Step 6: `locale.ts` — teksty ostrzeżenia**

W bloku głównym odpowiadającym rezerwacjom w panelu (klucz `reservations` lub analogiczny — sprawdź, gdzie są teksty kart rezerwacji; jeśli teksty rezerwacji siedzą pod `account.reservations`, użyj tego kontekstu i odpowiednio kluczy `account.reservations.blocked.*`) dodaj:
```ts
      blocked: {
        title: 'Użytkownik zablokowany',
        body: 'Ten użytkownik został zablokowany. Odradzamy odbiór zarezerwowanego produktu.',
      },
```
> Dopasuj ścieżkę klucza i wywołania `t(...)` w `ReservationCard` do faktycznego miejsca tekstów rezerwacji w `locale.ts` (np. `account.reservations.blocked.title`).

- [ ] **Step 7: Weryfikacja**

Run: `cd frontend && npx vitest run src/pages/Account/reservations/__test/counterpartyBlocked.test.ts` → PASS.
Run: `cd frontend && npx tsc -b` → brak błędów.

- [ ] **Step 8: Checkpoint** — zostaw do review.

---

## Task 13: Frontend — hook `useAdminUsers`

**Files:**
- Create: `frontend/src/pages/Admin/users/useAdminUsers.ts`
- Test: `frontend/src/pages/Admin/users/__test/useAdminUsers.test.ts`

**Interfaces:**
- Consumes: `usePaginatedList` (`../../../hooks/usePaginatedList`); klient `../../../api/admin`.
- Produces: `useAdminUsers()` zwracające `{ users, loading, hasMore, loadMore, role, setRole, query, setQuery, busyId, block, unblock, promote, demote, remove }`.

- [ ] **Step 1: Napisz test `__test/useAdminUsers.test.ts`**

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { listUsers, blockUser } = vi.hoisted(() => ({
  listUsers: vi.fn(),
  blockUser: vi.fn(),
}));
vi.mock('../../../../api/admin', () => ({
  listUsers,
  blockUser,
  unblockUser: vi.fn(),
  promoteUser: vi.fn(),
  demoteUser: vi.fn(),
  deleteUser: vi.fn(),
}));

import { useAdminUsers } from '../useAdminUsers';

describe('useAdminUsers', () => {
  beforeEach(() => {
    listUsers.mockReset();
    blockUser.mockReset();
    listUsers.mockResolvedValue({ items: [{ id: 1, role: 'customer', displayName: 'A', email: 'a@b', blockedAt: null }], nextCursor: null });
    blockUser.mockResolvedValue({ error: null });
  });

  it('ładuje listę na starcie', async () => {
    const { result } = renderHook(() => useAdminUsers());
    await waitFor(() => expect(result.current.users.length).toBe(1));
    expect(listUsers).toHaveBeenCalled();
  });

  it('block woła API i odświeża listę', async () => {
    const { result } = renderHook(() => useAdminUsers());
    await waitFor(() => expect(result.current.users.length).toBe(1));
    await act(async () => { await result.current.block(1); });
    expect(blockUser).toHaveBeenCalledWith(1);
    expect(listUsers.mock.calls.length).toBeGreaterThanOrEqual(2); // ponowne pobranie po akcji
  });
});
```

- [ ] **Step 2: Uruchom test — czerwony**

Run: `cd frontend && npx vitest run src/pages/Admin/users/__test/useAdminUsers.test.ts`
Expected: FAIL — `../useAdminUsers` nie istnieje.

- [ ] **Step 3: Utwórz `useAdminUsers.ts`**

```ts
import { useCallback, useState } from 'react';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import type { AdminUser, AdminUserRoleFilter } from '../../../types/models';
import { listUsers, blockUser, unblockUser, promoteUser, demoteUser, deleteUser } from '../../../api/admin';

/**
 * Logika listy użytkowników panelu admina: paginowana lista + filtr roli + szukajka,
 * akcje (block/unblock/promote/demote/remove) z ponownym pobraniem listy po akcji.
 */
export const useAdminUsers = () => {
  const [role, setRole] = useState<AdminUserRoleFilter>('all');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const fetchPage = useCallback(
    (cursor?: string) => listUsers(cursor, role, query),
    [role, query],
  );
  const list = usePaginatedList<AdminUser>(fetchPage, { showLoaderOnReload: true });

  const act = useCallback(
    async (id: number, fn: (id: number) => Promise<unknown>) => {
      setBusyId(id);
      try {
        await fn(id);
        await list.reload();
      } finally {
        setBusyId(null);
      }
    },
    [list],
  );

  return {
    users: list.items,
    loading: list.loading,
    loadingMore: list.loadingMore,
    hasMore: list.hasMore,
    loadMore: list.loadMore,
    role, setRole,
    query, setQuery,
    busyId,
    block: (id: number) => act(id, blockUser),
    unblock: (id: number) => act(id, unblockUser),
    promote: (id: number) => act(id, promoteUser),
    demote: (id: number) => act(id, demoteUser),
    remove: (id: number) => act(id, deleteUser),
  };
};
```
> Sprawdź w `frontend/src/hooks/usePaginatedList.ts`, czy zwraca metodę odświeżenia (`reload`). Jeśli nazywa się inaczej (np. `refresh`), użyj tej nazwy. Jeśli hook nie udostępnia odświeżenia, zmiana `role`/`query` i tak przeładuje listę przez `fetchPage` (zależność) — wtedy `act` po prostu pomija ręczny `reload`, a po akcji wymuś przeładowanie zmianą klucza (np. lokalny licznik `reloadKey` w deps `fetchPage`). Wybierz wariant zgodny z realnym API hooka i opisz w raporcie.

- [ ] **Step 4: Uruchom test — zielony**

Run: `cd frontend && npx vitest run src/pages/Admin/users/__test/useAdminUsers.test.ts`
Expected: PASS.

- [ ] **Step 5: Typecheck**

Run: `cd frontend && npx tsc -b` → brak błędów.

- [ ] **Step 6: Checkpoint** — zostaw do review.

---

## Task 14: Frontend — strona `AdminUsersPage`, akcje, modale, nawigacja

**Files:**
- Create: `frontend/src/pages/Admin/users/AdminUsersPage.tsx`
- Create: `frontend/src/pages/Admin/users/AdminUserRow.tsx`
- Modify: `frontend/src/pages/Admin/nav.ts`
- Modify: `frontend/src/core/router.tsx`
- Modify: `frontend/src/core/locale/locale.ts`

**Interfaces:**
- Consumes: `useAdminUsers` (Task 13); `forestModalHeaderStyles`; Mantine; `AdminUser`.
- Produces: widok `/admin/uzytkownicy` z listą, filtrem, szukajką, akcjami i modalami potwierdzeń; aktywacja zakładki.

> Warstwa widoku — weryfikacja: typecheck + ręczny ogląd (autor). i18n pod `admin.users.*`.

- [ ] **Step 1: `nav.ts` — odblokuj zakładkę „Użytkownicy"**

W `ADMIN_NAV_ITEMS` zmień pozycję users — usuń `soon: true`:
```ts
  { to: '/admin/uzytkownicy', labelKey: 'admin.nav.users', icon: Users },
```

- [ ] **Step 2: `router.tsx` — trasa dziecka `/admin`**

Dodaj import:
```ts
import { AdminUsersPage } from '../pages/Admin/users/AdminUsersPage';
```
W gałęzi `/admin` w `children` (po `{ index: true, ... }`):
```tsx
      { path: 'uzytkownicy', element: <AdminUsersPage /> },
```

- [ ] **Step 3: `locale.ts` — teksty `admin.users.*`**

W bloku głównym `admin` (obok `nav`, `overview`…) dodaj:
```ts
    users: {
      title: 'Użytkownicy',
      lead: 'Zarządzaj kontami: blokuj, usuwaj i nadawaj uprawnienia administratora.',
      search: 'Szukaj po nicku lub e-mailu',
      filter: { all: 'Wszyscy', farmer: 'Rolnicy', customer: 'Klienci', admin: 'Administratorzy' },
      role: { farmer: 'Rolnik', customer: 'Klient', admin: 'Administrator' },
      status: { active: 'Aktywne', blocked: 'Zablokowane' },
      empty: 'Brak użytkowników dla wybranych kryteriów.',
      loadMore: 'Pokaż więcej',
      actions: { block: 'Zablokuj', unblock: 'Odblokuj', promote: 'Nadaj admina', demote: 'Odbierz admina', remove: 'Usuń konto' },
      confirm: {
        block: { title: 'Zablokować konto?', body: 'Użytkownik nie zaloguje się, a jego oferty i wydarzenia znikną z katalogu. Akcja jest odwracalna.', confirm: 'Zablokuj' },
        unblock: { title: 'Odblokować konto?', body: 'Użytkownik odzyska dostęp, a jego treści wrócą do katalogu.', confirm: 'Odblokuj' },
        promote: { title: 'Nadać rolę administratora?', body: 'Konto stanie się systemowe: jego rezerwacje, opinie i wiadomości zostaną usunięte/zanonimizowane. Tej operacji nie da się cofnąć automatycznie.', confirm: 'Nadaj admina' },
        demote: { title: 'Odebrać rolę administratora?', body: 'Konto wróci do roli klienta.', confirm: 'Odbierz admina' },
        remove: { title: 'Usunąć konto na stałe?', body: 'Konto i jego dane zostaną trwale usunięte (zgodnie z RODO). Tej operacji nie można cofnąć.', confirm: 'Usuń konto' },
      },
    },
```

- [ ] **Step 4: Utwórz `AdminUserRow.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Badge, Button, Group, Stack, Text } from '@mantine/core';
import type { AdminUser } from '../../../types/models';

export interface AdminUserRowProps {
  user: AdminUser;
  busy: boolean;
  onBlock: () => void;
  onUnblock: () => void;
  onPromote: () => void;
  onDemote: () => void;
  onRemove: () => void;
}

/** Wiersz listy użytkowników: dane + akcje zależne od roli/statusu. */
export const AdminUserRow = ({ user, busy, onBlock, onUnblock, onPromote, onDemote, onRemove }: AdminUserRowProps) => {
  const { t } = useTranslation();
  const blocked = user.blockedAt !== null;
  const isAdmin = user.role === 'admin';
  return (
    <Group justify="space-between" wrap="nowrap" p="sm" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
      <Stack gap={2} style={{ minWidth: 0 }}>
        <Group gap="xs">
          <Text fw={600} truncate>{user.displayName}</Text>
          <Badge variant="light" color={isAdmin ? 'forest' : user.role === 'farmer' ? 'honey' : 'gray'}>
            {t(`admin.users.role.${user.role}` as never)}
          </Badge>
          {blocked && <Badge variant="light" color="tomato">{t('admin.users.status.blocked')}</Badge>}
        </Group>
        <Text size="sm" c="dimmed" truncate>{user.email}</Text>
        <Text size="xs" c="dimmed">👍 {user.thumbsUp} · 👎 {user.thumbsDown}</Text>
      </Stack>
      <Group gap="xs" wrap="nowrap">
        {!isAdmin && !blocked && <Button size="xs" variant="light" color="tomato" disabled={busy} onClick={onBlock}>{t('admin.users.actions.block')}</Button>}
        {!isAdmin && blocked && <Button size="xs" variant="light" color="forest" disabled={busy} onClick={onUnblock}>{t('admin.users.actions.unblock')}</Button>}
        {user.role === 'customer' && <Button size="xs" variant="subtle" disabled={busy} onClick={onPromote}>{t('admin.users.actions.promote')}</Button>}
        {isAdmin && <Button size="xs" variant="subtle" disabled={busy} onClick={onDemote}>{t('admin.users.actions.demote')}</Button>}
        <Button size="xs" variant="subtle" color="tomato" disabled={busy} onClick={onRemove}>{t('admin.users.actions.remove')}</Button>
      </Group>
    </Group>
  );
};
```

- [ ] **Step 5: Utwórz `AdminUsersPage.tsx`**

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Center, Loader, Modal, SegmentedControl, Stack, Text, TextInput, Title } from '@mantine/core';
import { forestModalHeaderStyles } from '../../../components/forestModalStyles';
import type { AdminUser, AdminUserRoleFilter } from '../../../types/models';
import { useAdminUsers } from './useAdminUsers';
import { AdminUserRow } from './AdminUserRow';

type ActionKind = 'block' | 'unblock' | 'promote' | 'demote' | 'remove';

/** Widok listy użytkowników panelu admina (logika w useAdminUsers). */
export const AdminUsersPage = () => {
  const { t } = useTranslation();
  const u = useAdminUsers();
  const [pending, setPending] = useState<{ kind: ActionKind; user: AdminUser } | null>(null);

  const run = async () => {
    if (!pending) return;
    const { kind, user } = pending;
    setPending(null);
    if (kind === 'block') await u.block(user.id);
    else if (kind === 'unblock') await u.unblock(user.id);
    else if (kind === 'promote') await u.promote(user.id);
    else if (kind === 'demote') await u.demote(user.id);
    else await u.remove(user.id);
  };

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('admin.users.title')}</Title>
        <Text c="dimmed">{t('admin.users.lead')}</Text>
      </div>

      <SegmentedControl
        value={u.role}
        onChange={(v) => u.setRole(v as AdminUserRoleFilter)}
        data={[
          { value: 'all', label: t('admin.users.filter.all') },
          { value: 'farmer', label: t('admin.users.filter.farmer') },
          { value: 'customer', label: t('admin.users.filter.customer') },
          { value: 'admin', label: t('admin.users.filter.admin') },
        ]}
      />
      <TextInput
        placeholder={t('admin.users.search')}
        value={u.query}
        onChange={(e) => u.setQuery(e.currentTarget.value)}
      />

      {u.loading ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : u.users.length === 0 ? (
        <Text c="dimmed" ta="center" p="xl">{t('admin.users.empty')}</Text>
      ) : (
        <Stack gap={0}>
          {u.users.map((user) => (
            <AdminUserRow
              key={user.id}
              user={user}
              busy={u.busyId === user.id}
              onBlock={() => setPending({ kind: 'block', user })}
              onUnblock={() => setPending({ kind: 'unblock', user })}
              onPromote={() => setPending({ kind: 'promote', user })}
              onDemote={() => setPending({ kind: 'demote', user })}
              onRemove={() => setPending({ kind: 'remove', user })}
            />
          ))}
        </Stack>
      )}

      {u.hasMore && (
        <Center>
          <Button variant="default" loading={u.loadingMore} onClick={u.loadMore}>
            {t('admin.users.loadMore')}
          </Button>
        </Center>
      )}

      <Modal
        opened={pending !== null}
        onClose={() => setPending(null)}
        title={pending ? t(`admin.users.confirm.${pending.kind}.title` as never) : ''}
        centered
        styles={forestModalHeaderStyles}
      >
        {pending && (
          <Stack>
            <Text>{t(`admin.users.confirm.${pending.kind}.body` as never)}</Text>
            <Text fw={600}>{pending.user.displayName} · {pending.user.email}</Text>
            <Button
              color={pending.kind === 'remove' || pending.kind === 'block' ? 'tomato' : 'forest'}
              onClick={run}
            >
              {t(`admin.users.confirm.${pending.kind}.confirm` as never)}
            </Button>
          </Stack>
        )}
      </Modal>
    </Stack>
  );
};
```
> Sprawdź eksport `forestModalHeaderStyles` w `frontend/src/components/forestModalStyles.ts` i dopasuj import. Zachowaj `styles={forestModalHeaderStyles}` zgodnie z CLAUDE.md.

- [ ] **Step 6: Weryfikacja**

Run: `cd frontend && npx tsc -b` → brak błędów.
Run: `cd frontend && npm test` → PASS (cały zestaw).

- [ ] **Step 7: Checkpoint** — zostaw do review.

---

## Po wdrożeniu (ręczna weryfikacja autora)
1. **Migracje dev** (sekcja Pre-flight) — uruchom oba `ALTER` na bazie `prosto_z_pola_dev`.
2. Zaloguj się jako admin → `/admin/uzytkownicy`: lista, filtr roli, szukajka, „Pokaż więcej".
3. **Blokada:** zablokuj testowego rolnika → jego oferty/wydarzenia znikają z katalogu publicznego; rolnik nie zaloguje się (`accountBlocked`); na rezerwacji z nim klient widzi ostrzeżenie. Odblokuj → wszystko wraca.
4. **Awans:** klient z rezerwacjami/opiniami → „Nadaj admina": po awansie loguje się i ląduje w `/admin`; jego rezerwacje zniknęły, opinie zanonimizowane (kciuk u rolnika został).
5. **Degradacja/usuwanie:** spróbuj zdegradować/usunąć samego siebie → odmowa; spróbuj zdegradować/usunąć ostatniego admina → odmowa.
6. **Audyt:** w `audit_log` pojawiają się wpisy `block_user`/`unblock_user`/`promote_to_admin`/`demote_from_admin`/`account_delete` ze sprawcą = admin.

---

## Self-review (wykonane przy pisaniu planu)
- **Pokrycie speca:** blokada (T1–T3 schema/login/katalog), ostrzeżenie rezerwacji (T4 backend + T12 front), guardy (T5), lista (T6), block/unblock (T7), promote z footprintem (T8), demote + ostatni admin (T9), trasy + delete (T10), typy/API (T11), hook (T13), widok + modale + nawigacja (T14). ✅
- **Placeholdery:** brak — każdy krok ma realny kod/komendę. Miejsca „sprawdź faktyczny alias/nazwę" dotyczą wiernego dopasowania do istniejącego kodu (alias SQL, nazwa metody hooka, ścieżka klucza i18n) i są jawnie oznaczone.
- **Spójność typów:** `AdminActionResult`/`AdminGuardError` spójne T5↔T7/8/9/10; `AdminUser`/`AdminUserRoleFilter` spójne T6(back)↔T11(front)↔T13/14; `farmerBlocked`/`customerBlocked` spójne T4(back)↔T11/12(front); klucze `api.admin.*` z guardów (T5) mają komunikaty w locale (T10).
