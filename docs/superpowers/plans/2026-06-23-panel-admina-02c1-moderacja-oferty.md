# Moduł 2C-1: Moderacja ofert — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Panel admina moderuje OFERTY: przeglądarka wszystkich ofert, pełna edycja, ukrycie moderacyjne z półlockiem (rolnik poprawia, nie przywraca), twarde usunięcie — każda akcja powiadamia właściciela przez kanał rozmów z administracją (moduł A). Buduje też wspólną infrastrukturę (kolumna `moderated_by`, treści powiadomień, zakładka `/admin/moderacja`) dla późniejszego planu C2 (wydarzenia).

**Architecture:** Backend — nowe zapytania `admin_moderation/*` (bez guardu właściciela) + lock w zapytaniach rolnika; trasy w `admin_api` pod `...adminOnly`; powiadomienia przez istniejące `send_admin_message`. Frontend — zakładka `/admin/moderacja` (lista ofert + akcje + edycja przez wspólny `OfferForm`), baner stanu w panelu rolnika. Reużycie istniejącego ukrycia (`archived_at`/`archived_reason`) + znacznik `moderated_by` = lock.

**Tech Stack:** Express + mysql2 (raw SQL) + TypeScript; React + Vite + Mantine + TypeScript; Vitest. Spec: `docs/superpowers/specs/2026-06-23-panel-admina-02c-moderacja-tresci-design.md`.

## Global Constraints

- **Commity robi AUTOR ręcznie po review (CLAUDE.md).** „Punkt kontrolny" kończący zadanie to moment na przegląd — wykonawca (też subagent) **NIE uruchamia `git commit`/`git push`**. Praca na `main` bez commitów.
- Arrow functions wszędzie. Query-per-file w `backend/src/query/admin_moderation/`. Testy w `__test/`.
- Backend testy query = **integracyjne na bazie dev** (`prosto_z_pola_dev`, konta `tester@prostozpola.local` [rolnik], `klient@prostozpola.local`) — wzór `backend/src/query/messages/__test/send_message.test.ts`. `vitest.config.ts` ma już `fileParallelism: false`. Czyste funkcje (buildery/walidacja) testujemy jednostkowo.
- Frontend testy hooków: `renderHook` + `vi.mock` warstwy `api` — wzór `frontend/src/pages/Admin/users/__test/useAdminUsers.test.ts`.
- Trasy admina: `...adminOnly` (`[requireAuth, requireAdmin]`, prefiks `/api/admin`). Koperta `ApiEnvelope<T> = { message; error; data }`, budowana `ok(msg, data?)`/`fail(msg, data?)` z `backend/src/lib/response.ts`.
- Paginacja kursorowa: `encodeCursor`/`decodeCursor`/`Cursor`/`Page` z `backend/src/lib/cursor.js`; `Page<T> = { items: T[]; nextCursor: string | null }`; `Cursor = { value: string; id: number }`.
- Powiadomienie: `send_admin_message(ownerId, body, ctx)` z `backend/src/query/admin_messages/send_admin_message.js`, `ctx: { adminId, userEmail: null, ip?, userAgent? }`.
- Modale (Mantine) w `forestModalHeaderStyles`; i18n pod `admin.moderation.*` (panel admina) + istniejące klucze ofert (panel rolnika). Logika w hookach, widok w komponentach.
- **Półlock**: rolnik MOŻE edytować zamoderowaną ofertę (`update_offer` bez zmian), ale NIE przywróci (`restore_offer` + `AND moderated_by IS NULL`). Tylko admin czyści `moderated_by`.

---

## Struktura plików

**Backend (nowe):**
- `backend/src/query/admin_moderation/moderation_notice.ts` — czysta funkcja treści powiadomień.
- `backend/src/query/admin_moderation/list_all_offers.ts` — przeglądarka ofert (bez guardu).
- `backend/src/query/admin_moderation/admin_update_offer.ts` — edycja adminowa (bez guardu).
- `backend/src/query/admin_moderation/moderate_offer.ts` — `moderate_hide_offer` + `moderate_restore_offer`.
- `backend/src/query/admin_moderation/admin_delete_offer.ts` — twarde usunięcie (bez guardu).
- `backend/src/query/admin_moderation/__test/*.test.ts` — testy.

**Backend (modyfikacje):**
- `backend/db/schema.sql` — `moderated_by` w `offers` i `events` (oba teraz) + ENUM `audit_log.action` (+ akcje moderacji).
- `backend/src/lib/audit.ts` — nowe wartości `AuditAction`.
- `backend/src/query/offers/restore_offer.ts` — lock `AND moderated_by IS NULL`.
- `backend/src/query/offers/get_my_offer.ts` — zwraca `isModerated`.
- `backend/src/routes/admin_api.ts` — trasy moderacji ofert.

**Frontend (nowe):**
- `frontend/src/api/moderation.ts` — klient API moderacji.
- `frontend/src/pages/Admin/moderation/useModerationOffers.ts` — hook listy ofert.
- `frontend/src/pages/Admin/moderation/useModerationActions.ts` — hook akcji (ukryj/przywróć/usuń).
- `frontend/src/pages/Admin/moderation/AdminModerationPage.tsx` — widok zakładki.
- `frontend/src/pages/Admin/moderation/ModerationOfferRow.tsx` — wiersz oferty + akcje.
- `frontend/src/pages/Admin/moderation/ModerationActionModal.tsx` — modal akcji z powodem.
- `frontend/src/pages/Admin/moderation/AdminOfferEditPage.tsx` — edycja oferty przez admina (reużycie `OfferForm`).

**Frontend (modyfikacje):**
- `frontend/src/pages/Account/offer/useOfferForm.ts` — parametryzacja (override zapisu + nawigacji).
- `frontend/src/pages/Account/offer/OfferForm.tsx` — przyjmuje opcje i przekazuje do hooka.
- `frontend/src/api/offers.ts` — `getMyOffer` zwraca `isModerated` (typ), ewentualnie helper.
- `frontend/src/types/models.ts` — typy `ModerationOffer`, rozszerzenie `OfferDetail` o `isModerated`.
- `frontend/src/core/router.tsx` — trasy `/admin/moderacja` i `/admin/moderacja/oferty/:id/edycja`.
- `frontend/src/pages/Admin/nav.ts` — zdjąć `soon` z „moderacja".
- `frontend/src/pages/Account/offer/OffersList.tsx` (+ `useMyOffers`) — baner „zablokowane przez administrację" + wyłączone przywracanie.
- `frontend/src/core/locale/locale.ts` — `admin.moderation.*` + klucze stanu moderacji w ofertach rolnika.

---

## FAZA 1 — Backend: model, lock, powiadomienia, oferty

### Task 1: Migracja — `moderated_by` + akcje audytu

**Files:**
- Modify: `backend/db/schema.sql` (kolumna `moderated_by` w `offers` i `events`; ENUM `audit_log.action`)
- Modify: `backend/src/lib/audit.ts` (`AuditAction`)

**Interfaces:**
- Produces: kolumny `offers.moderated_by` / `events.moderated_by` (BIGINT UNSIGNED NULL, FK→users ON DELETE SET NULL); wartości ENUM `moderate_hide`, `moderate_restore`, `admin_edit`; `AuditAction` rozszerzony o te trzy.

- [ ] **Step 1: Dodać kolumny w `schema.sql`** — w definicji `CREATE TABLE offers` po `archived_reason` oraz w `CREATE TABLE events` po `hidden_at`:

```sql
-- offers:
  moderated_by          BIGINT UNSIGNED NULL,                    -- admin, który zablokował (NULL = niezamoderowane)
-- … w sekcji CONSTRAINT:
  CONSTRAINT fk_offers_moderated_by FOREIGN KEY (moderated_by)
      REFERENCES users (id) ON DELETE SET NULL,

-- events:
  moderated_by  BIGINT UNSIGNED NULL,                            -- admin, który zablokował (NULL = niezamoderowane)
-- … w sekcji CONSTRAINT:
  CONSTRAINT fk_events_moderated_by FOREIGN KEY (moderated_by)
      REFERENCES users (id) ON DELETE SET NULL,
```

- [ ] **Step 2: Rozszerzyć ENUM `audit_log.action`** — dopisać `,'moderate_hide','moderate_restore','admin_edit'` na końcu listy wartości (zachować istniejące, w tym `admin_message`).

- [ ] **Step 3: Rozszerzyć `AuditAction`** w `backend/src/lib/audit.ts` — dodać `| 'moderate_hide' | 'moderate_restore' | 'admin_edit'`.

- [ ] **Step 4: Zastosować na dev** (DDL, bez TDD):

```bash
PW=$(grep -E "MYSQL_PASSWORD" backend/.env | cut -d= -f2-)
mysql -h localhost -P 3306 -u root -p"$PW" prosto_z_pola_dev <<'SQL'
ALTER TABLE offers ADD COLUMN moderated_by BIGINT UNSIGNED NULL AFTER archived_reason,
  ADD CONSTRAINT fk_offers_moderated_by FOREIGN KEY (moderated_by) REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE events ADD COLUMN moderated_by BIGINT UNSIGNED NULL AFTER hidden_at,
  ADD CONSTRAINT fk_events_moderated_by FOREIGN KEY (moderated_by) REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE audit_log MODIFY COLUMN action ENUM(
  'create','update','archive','restore','publish','hard_delete','login','logout','register',
  'email_verify_sent','email_verified','email_verify_resent',
  'password_reset_requested','password_reset','password_change','account_delete',
  'block_user','unblock_user','promote_to_admin','demote_from_admin','admin_message',
  'moderate_hide','moderate_restore','admin_edit'
) NOT NULL;
SQL
```

- [ ] **Step 5: Weryfikacja**:
Run:
```bash
PW=$(grep -E "MYSQL_PASSWORD" backend/.env | cut -d= -f2-)
mysql -h localhost -P 3306 -u root -p"$PW" prosto_z_pola_dev -N -e \
 "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='prosto_z_pola_dev' AND COLUMN_NAME='moderated_by';"
```
Expected: dwa wiersze `moderated_by`. Oraz `cd backend && npx tsc --noEmit` przechodzi.

- [ ] **Step 6: Punkt kontrolny** (review autora — bez commita).

---

### Task 2: Treść powiadomień moderacyjnych (czysta funkcja)

**Files:**
- Create: `backend/src/query/admin_moderation/moderation_notice.ts`
- Test: `backend/src/query/admin_moderation/__test/moderation_notice.test.ts`

**Interfaces:**
- Produces:
  ```typescript
  type ModerationAction = 'edit' | 'hide' | 'restore' | 'delete';
  const buildModerationNotice = (action: ModerationAction, kind: 'offer' | 'event', title: string, reason?: string | null) => string
  ```
  Zwraca treść wiadomości do właściciela (PL), z powodem w nowej linii, gdy podany.

- [ ] **Step 1: Failing test** `__test/moderation_notice.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { buildModerationNotice } from '../moderation_notice';

describe('buildModerationNotice', () => {
  it('ukrycie oferty bez powodu', () => {
    expect(buildModerationNotice('hide', 'offer', 'Jabłka')).toBe(
      'Twoja oferta „Jabłka" została ukryta przez administrację. Popraw treść — o przywróceniu decyduje administracja.',
    );
  });
  it('edycja z powodem dokleja linię', () => {
    expect(buildModerationNotice('edit', 'offer', 'Miód', 'literówka w cenie')).toBe(
      'Twoja oferta „Miód" została zmodyfikowana przez administrację.\nPowód: literówka w cenie',
    );
  });
  it('przywrócenie oferty', () => {
    expect(buildModerationNotice('restore', 'offer', 'Ziemniaki')).toBe(
      'Twoja oferta „Ziemniaki" została przywrócona przez administrację.',
    );
  });
  it('usunięcie oferty', () => {
    expect(buildModerationNotice('delete', 'offer', 'Gruszki')).toBe(
      'Twoja oferta „Gruszki" została usunięta przez administrację.',
    );
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd backend && npx vitest run src/query/admin_moderation/__test/moderation_notice.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja** `moderation_notice.ts`:

```typescript
export type ModerationAction = 'edit' | 'hide' | 'restore' | 'delete';

const LEAD = { offer: 'Twoja oferta', event: 'Twoje wydarzenie' } as const;
const VERB: Record<ModerationAction, string> = {
  edit: 'została zmodyfikowana przez administrację.',
  hide: 'została ukryta przez administrację. Popraw treść — o przywróceniu decyduje administracja.',
  restore: 'została przywrócona przez administrację.',
  delete: 'została usunięta przez administrację.',
};

/** Treść powiadomienia do właściciela po akcji moderacyjnej. `reason` (opcjonalny) w nowej linii. */
export const buildModerationNotice = (
  action: ModerationAction,
  kind: 'offer' | 'event',
  title: string,
  reason?: string | null,
): string => {
  const base = `${LEAD[kind]} „${title}" ${VERB[action]}`;
  return reason && reason.trim() ? `${base}\nPowód: ${reason.trim()}` : base;
};
```

- [ ] **Step 4: Uruchomić — PASS**:
Run: `cd backend && npx vitest run src/query/admin_moderation/__test/moderation_notice.test.ts`
Expected: PASS (4 testy).

- [ ] **Step 5: Punkt kontrolny.**

---

### Task 3: Lock w `restore_offer` + `isModerated` w `get_my_offer`

**Files:**
- Modify: `backend/src/query/offers/restore_offer.ts` (warunek `AND moderated_by IS NULL`)
- Modify: `backend/src/query/offers/get_my_offer.ts` (zwraca `isModerated`)
- Test: `backend/src/query/offers/__test/restore_offer_lock.test.ts`

**Interfaces:**
- Consumes: `restore_offer(offerId, ctx)`, `get_my_offer(offerId, ctx/sellerId)` (istniejące).
- Produces: `restore_offer` odmawia (`affectedRows=0` → fail) gdy `moderated_by` ustawione; `get_my_offer` zwraca pole `isModerated: boolean`.

- [ ] **Step 1: Failing test** `__test/restore_offer_lock.test.ts`:

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { restore_offer } from '../restore_offer';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[offer]] = (await pool.query(`SELECT id FROM offers WHERE seller_id=? LIMIT 1`, [farmer.id])) as [{ id: number }[], unknown];
  return { farmerId: farmer.id, offerId: offer.id };
};

describe('restore_offer — lock moderacyjny', () => {
  let saved: { status: string; archived_at: string | null; archived_reason: string | null; moderated_by: number | null };
  let offerId = 0; let farmerId = 0;
  beforeEach(async () => {
    const r = await ids(); offerId = r.offerId; farmerId = r.farmerId;
    const [[row]] = (await pool.query(`SELECT status, archived_at, archived_reason, moderated_by FROM offers WHERE id=?`, [offerId])) as [typeof saved[], unknown];
    saved = row;
    // ustaw stan: zarchiwizowana + zamoderowana
    await pool.execute(`UPDATE offers SET status='archived', archived_at=NOW(), archived_reason='manual', moderated_by=? WHERE id=?`, [farmerId, offerId]);
  });
  afterEach(async () => {
    await pool.execute(`UPDATE offers SET status=?, archived_at=?, archived_reason=?, moderated_by=? WHERE id=?`,
      [saved.status, saved.archived_at, saved.archived_reason, saved.moderated_by, offerId]);
  });

  it('rolnik NIE przywróci zamoderowanej oferty', async () => {
    const env = await restore_offer(offerId, { sellerId: farmerId, userEmail: null });
    expect(env.error).toBe(true);
  });
  it('po wyczyszczeniu moderated_by rolnik przywraca', async () => {
    await pool.execute(`UPDATE offers SET moderated_by=NULL WHERE id=?`, [offerId]);
    const env = await restore_offer(offerId, { sellerId: farmerId, userEmail: null });
    expect(env.error).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL** (restore obecnie ignoruje moderated_by → przywraca → pierwszy test FAIL):
Run: `cd backend && npx vitest run src/query/offers/__test/restore_offer_lock.test.ts`
Expected: FAIL — pierwszy test oczekuje `error=true`, dostaje `false`.

- [ ] **Step 3: Dodać lock** w `restore_offer.ts` — w klauzuli WHERE dopisać `AND moderated_by IS NULL`:

```sql
WHERE id = :offerId AND seller_id = :sellerId AND status = 'archived' AND moderated_by IS NULL
```

- [ ] **Step 4: `get_my_offer` zwraca `isModerated`** — dodać do SELECT `moderated_by` i do mapowania `isModerated: row.moderated_by !== null`. (Zachowaj resztę zwracanego kształtu; dopisz pole.)

- [ ] **Step 5: Uruchomić — PASS**:
Run: `cd backend && npx vitest run src/query/offers/`
Expected: PASS (nowy test + istniejące testy ofert zielone).

- [ ] **Step 6: Punkt kontrolny.**

---

### Task 4: `list_all_offers` — przeglądarka ofert

**Files:**
- Create: `backend/src/query/admin_moderation/list_all_offers.ts`
- Test: `backend/src/query/admin_moderation/__test/list_all_offers.test.ts`

**Interfaces:**
- Consumes: `encodeCursor`/`Cursor`/`Page` z `lib/cursor`, `clampLimit` z `query/reservations/reservation_select`.
- Produces:
  ```typescript
  type OfferStatusFilter = 'all' | 'draft' | 'scheduled' | 'active' | 'archived' | 'finished';
  interface ModerationOfferRow {
    id: number; title: string; status: string;
    sellerId: number; sellerName: string | null;
    isModerated: boolean; archivedReason: string | null; createdAt: string;
  }
  const list_all_offers = (status: OfferStatusFilter, q: string | undefined, cursor: Cursor | null, limit?: number) => Promise<Page<ModerationOfferRow>>
  ```
  Bez guardu właściciela. Sort: `created_at DESC, id DESC`. Filtr statusu (pomija przy `all`), szukajka po `title` (LIKE z escapowaniem jak `buildUsersFilter`).

- [ ] **Step 1: Failing test** `__test/list_all_offers.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { list_all_offers } from '../list_all_offers';

describe('list_all_offers', () => {
  it('zwraca stronę ofert (bez guardu właściciela) z polami moderacji', async () => {
    const page = await list_all_offers('all', undefined, null, 5);
    expect(Array.isArray(page.items)).toBe(true);
    if (page.items.length > 0) {
      const o = page.items[0];
      expect(typeof o.id).toBe('number');
      expect(typeof o.title).toBe('string');
      expect(typeof o.isModerated).toBe('boolean');
      expect('sellerName' in o).toBe(true);
    }
  });
  it('filtr statusu archived zwraca tylko archived', async () => {
    const page = await list_all_offers('archived', undefined, null, 50);
    expect(page.items.every((o) => o.status === 'archived')).toBe(true);
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd backend && npx vitest run src/query/admin_moderation/__test/list_all_offers.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja** `list_all_offers.ts` (wzór `list_users.ts`):

```typescript
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export type OfferStatusFilter = 'all' | 'draft' | 'scheduled' | 'active' | 'archived' | 'finished';

export interface ModerationOfferRow {
  id: number;
  title: string;
  status: string;
  sellerId: number;
  sellerName: string | null;
  isModerated: boolean;
  archivedReason: string | null;
  createdAt: string;
}

interface Row extends RowDataPacket {
  id: number; title: string; status: string;
  sellerId: number; sellerName: string | null;
  moderatedBy: number | null; archivedReason: string | null;
  createdAt: string | Date;
}

const STATUSES = new Set(['draft', 'scheduled', 'active', 'archived', 'finished']);

export const list_all_offers = async (
  status: OfferStatusFilter,
  q: string | undefined,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<ModerationOfferRow>> => {
  const lim = clampLimit(limit);
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};
  if (status !== 'all' && STATUSES.has(status)) { clauses.push('o.status = :status'); params.status = status; }
  const term = q?.trim();
  if (term) {
    clauses.push("o.title LIKE :q ESCAPE '\\\\'");
    params.q = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  }
  if (cursor) {
    clauses.push('(o.created_at < :cv OR (o.created_at = :cv AND o.id < :cid))');
    params.cv = new Date(cursor.value); params.cid = cursor.id;
  }
  const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';

  const [rows] = await pool.execute<Row[]>(
    `SELECT o.id AS id, o.title AS title, o.status AS status,
            o.seller_id AS sellerId, u.display_name AS sellerName,
            o.moderated_by AS moderatedBy, o.archived_reason AS archivedReason, o.created_at AS createdAt
       FROM offers o JOIN users u ON u.id = o.seller_id${where}
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT ${lim + 1}`,
    params as Record<string, string | number | boolean | Date | null>,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1];
  const items: ModerationOfferRow[] = kept.map((r) => ({
    id: r.id, title: r.title, status: r.status,
    sellerId: r.sellerId, sellerName: r.sellerName,
    isModerated: r.moderatedBy !== null, archivedReason: r.archivedReason,
    createdAt: new Date(r.createdAt).toISOString(),
  }));
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), last.id) : null;
  return { items, nextCursor };
};
```

- [ ] **Step 4: Uruchomić — PASS**:
Run: `cd backend && npx vitest run src/query/admin_moderation/__test/list_all_offers.test.ts`
Expected: PASS (2 testy).

- [ ] **Step 5: Punkt kontrolny.**

---

### Task 5: `admin_update_offer` — edycja adminowa (bez guardu)

**Files:**
- Create: `backend/src/query/admin_moderation/admin_update_offer.ts`
- Test: `backend/src/query/admin_moderation/__test/admin_update_offer.test.ts`

**Interfaces:**
- Consumes: `UpdateOfferInput` z `config/schemas`, `ApiEnvelope`/`ok`/`fail`, `pool`.
- Produces:
  ```typescript
  interface AdminEditCtx { adminId: number; userEmail: string | null; ip?: string | null; userAgent?: string | null }
  const admin_update_offer = (offerId: number, input: UpdateOfferInput, ctx: AdminEditCtx) => Promise<ApiEnvelope<{ id: number } | null>>
  ```
  Identyczny UPDATE jak `update_offer`, ale `WHERE id = :offerId` (BEZ `seller_id`). Audyt `admin_edit`. (Powiadomienie właściciela robi TRASA — patrz Task 8 — bo wymaga pobrania ownerId i tytułu; tutaj tylko zapis.)

- [ ] **Step 1: Failing test** `__test/admin_update_offer.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { admin_update_offer } from '../admin_update_offer';
import { pool } from '../../../db/pool';

const offerOf = async () => {
  const [[o]] = (await pool.query(`SELECT id, title, category_id, unit_id FROM offers LIMIT 1`)) as [{ id: number; title: string; category_id: number; unit_id: number }[], unknown];
  return o;
};

describe('admin_update_offer', () => {
  it('edytuje CUDZĄ ofertę (bez guardu właściciela)', async () => {
    const o = await offerOf();
    const newTitle = `Mod ${o.id}`;
    const env = await admin_update_offer(o.id, {
      title: newTitle, categoryId: o.category_id, unitId: o.unit_id, description: null,
      packageUnit: null, packageAmount: null, pickupCrate: true, priceCrate: 5,
      pickupSelfHarvest: false, priceSelfHarvest: null, quantityAvailable: null,
      minPurchase: null, pesticideFree: false, durationDays: null, photos: [],
    } as never, { adminId: 1, userEmail: null });
    expect(env.error).toBe(false);
    const [[row]] = (await pool.query(`SELECT title FROM offers WHERE id=?`, [o.id])) as [{ title: string }[], unknown];
    expect(row.title).toBe(newTitle);
    // przywróć
    await pool.execute(`UPDATE offers SET title=? WHERE id=?`, [o.title, o.id]);
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd backend && npx vitest run src/query/admin_moderation/__test/admin_update_offer.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja** `admin_update_offer.ts` — skopiuj logikę z `backend/src/query/offers/update_offer.ts` (SET wszystkich pól, `resolvePackage`, `sanitizeOrNull`), ale: WHERE bez `seller_id`, audyt `admin_edit`, BEZ zdjęć/`photosFailed` jeśli komplikuje (edycja moderacyjna pól tekstowych/liczbowych wystarcza — zdjęcia zostają). Minimalny szkielet:

```typescript
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { UpdateOfferInput } from '../../config/schemas.js';
import { resolvePackage } from '../offers/create_offer.js'; // jeśli eksportowane; inaczej powielić logikę
import { sanitizeOrNull } from '../offers/create_offer.js';   // j.w. — sprawdzić eksporty w update_offer

export interface AdminEditCtx {
  adminId: number; userEmail: string | null; ip?: string | null; userAgent?: string | null;
}

/** Edycja oferty przez administrację (BEZ guardu seller_id). Audyt admin_edit. */
export const admin_update_offer = async (
  offerId: number,
  input: UpdateOfferInput,
  ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  const pkg = resolvePackage(input);
  const [res] = await pool.execute<ResultSetHeader>(
    `UPDATE offers SET
        category_id = :categoryId, title = :title, description = :description,
        unit_id = :unitId, package_unit = :packageUnit, package_amount = :packageAmount,
        pickup_crate = :pickupCrate, price_crate = :priceCrate,
        pickup_self_harvest = :pickupSelfHarvest, price_self_harvest = :priceSelfHarvest,
        quantity_available = :quantityAvailable, min_purchase = :minPurchase,
        pesticide_free = :pesticideFree, duration_days = :durationDays
      WHERE id = :offerId`,
    {
      offerId,
      categoryId: input.categoryId, title: input.title, description: sanitizeOrNull(input.description),
      unitId: input.unitId, packageUnit: pkg.packageUnit, packageAmount: pkg.packageAmount,
      pickupCrate: input.pickupCrate ? 1 : 0, priceCrate: input.priceCrate,
      pickupSelfHarvest: input.pickupSelfHarvest ? 1 : 0, priceSelfHarvest: input.priceSelfHarvest,
      quantityAvailable: input.quantityAvailable, minPurchase: input.minPurchase,
      pesticideFree: input.pesticideFree ? 1 : 0, durationDays: input.durationDays,
    },
  );
  if (res.affectedRows === 0) return fail('api.offers.notFound');
  await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'admin_edit',
    entityType: 'offer', entityId: offerId, ip: ctx.ip, userAgent: ctx.userAgent });
  return ok('api.offers.saved', { id: offerId });
};
```

**Uwaga implementacyjna:** sprawdź faktyczne eksporty `resolvePackage`/`sanitizeOrNull` w `update_offer.ts` (mogą być lokalne — wtedy wyeksportuj je z miejsca, gdzie są zdefiniowane, albo powiel minimalnie). NIE zmieniaj zachowania `update_offer`.

- [ ] **Step 4: Uruchomić — PASS** + cały suite:
Run: `cd backend && npx vitest run src/query/admin_moderation/__test/admin_update_offer.test.ts && npx tsc --noEmit`
Expected: PASS; tsc czysty.

- [ ] **Step 5: Punkt kontrolny.**

---

### Task 6: `moderate_hide_offer` + `moderate_restore_offer`

**Files:**
- Create: `backend/src/query/admin_moderation/moderate_offer.ts`
- Test: `backend/src/query/admin_moderation/__test/moderate_offer.test.ts`

**Interfaces:**
- Produces:
  ```typescript
  const moderate_hide_offer = (offerId: number, ctx: AdminEditCtx) => Promise<ApiEnvelope<{ id: number; sellerId: number; title: string } | null>>
  const moderate_restore_offer = (offerId: number, ctx: AdminEditCtx) => Promise<ApiEnvelope<{ id: number; sellerId: number; title: string } | null>>
  ```
  Zwracają `sellerId` i `title` (do powiadomienia na trasie). `hide`: `status='archived', archived_at=NOW(), archived_reason='manual', moderated_by=adminId`. `restore`: `status='active', archived_at=NULL, archived_reason=NULL, moderated_by=NULL` (+ przeliczenie expires_at jak w `restore_offer`). Audyt `moderate_hide`/`moderate_restore`.

- [ ] **Step 1: Failing test** `__test/moderate_offer.test.ts`:

```typescript
import { describe, it, expect, afterEach } from 'vitest';
import { moderate_hide_offer, moderate_restore_offer } from '../moderate_offer';
import { pool } from '../../../db/pool';

const ctx = (adminId: number) => ({ adminId, userEmail: null });
const firstOffer = async () => {
  const [[o]] = (await pool.query(`SELECT id, status, archived_at, archived_reason, moderated_by FROM offers LIMIT 1`)) as [{ id: number; status: string; archived_at: string | null; archived_reason: string | null; moderated_by: number | null }[], unknown];
  const [[admin]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { o, adminId: admin.id };
};

describe('moderate_offer', () => {
  let restore: { id: number; status: string; archived_at: string | null; archived_reason: string | null; moderated_by: number | null } | null = null;
  afterEach(async () => {
    if (restore) {
      await pool.execute(`UPDATE offers SET status=?, archived_at=?, archived_reason=?, moderated_by=? WHERE id=?`,
        [restore.status, restore.archived_at, restore.archived_reason, restore.moderated_by, restore.id]);
      restore = null;
    }
  });

  it('hide ustawia archived + moderated_by i zwraca sellerId+title', async () => {
    const { o, adminId } = await firstOffer(); restore = o;
    const env = await moderate_hide_offer(o.id, ctx(adminId));
    expect(env.error).toBe(false);
    expect(env.data?.sellerId).toBeGreaterThan(0);
    expect(typeof env.data?.title).toBe('string');
    const [[row]] = (await pool.query(`SELECT moderated_by, status FROM offers WHERE id=?`, [o.id])) as [{ moderated_by: number | null; status: string }[], unknown];
    expect(row.moderated_by).toBe(adminId);
    expect(row.status).toBe('archived');
  });

  it('restore czyści moderated_by', async () => {
    const { o, adminId } = await firstOffer(); restore = o;
    await moderate_hide_offer(o.id, ctx(adminId));
    const env = await moderate_restore_offer(o.id, ctx(adminId));
    expect(env.error).toBe(false);
    const [[row]] = (await pool.query(`SELECT moderated_by FROM offers WHERE id=?`, [o.id])) as [{ moderated_by: number | null }[], unknown];
    expect(row.moderated_by).toBe(null);
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd backend && npx vitest run src/query/admin_moderation/__test/moderate_offer.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja** `moderate_offer.ts`:

```typescript
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { AdminEditCtx } from './admin_update_offer.js';

interface OfferMeta extends RowDataPacket { seller_id: number; title: string }

const offerMeta = async (offerId: number): Promise<{ sellerId: number; title: string } | null> => {
  const [rows] = await pool.execute<OfferMeta[]>(
    `SELECT seller_id, title FROM offers WHERE id = :offerId LIMIT 1`, { offerId });
  const r = rows[0];
  return r ? { sellerId: r.seller_id, title: r.title } : null;
};

/** Ukrywa ofertę moderacyjnie: archived + moderated_by = admin. Zwraca sellerId+title do powiadomienia. */
export const moderate_hide_offer = async (
  offerId: number, ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number; sellerId: number; title: string } | null>> => {
  const meta = await offerMeta(offerId);
  if (!meta) return fail('api.offers.notFound');
  await pool.execute<ResultSetHeader>(
    `UPDATE offers SET status='archived', archived_at=NOW(), archived_reason='manual', moderated_by=:adminId
      WHERE id=:offerId`, { offerId, adminId: ctx.adminId });
  await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_hide',
    entityType: 'offer', entityId: offerId, ip: ctx.ip, userAgent: ctx.userAgent });
  return ok('api.moderation.hidden', { id: offerId, ...meta });
};

/** Przywraca ofertę: czyści moderated_by, odarchiwizowuje (jak restore_offer). */
export const moderate_restore_offer = async (
  offerId: number, ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number; sellerId: number; title: string } | null>> => {
  const meta = await offerMeta(offerId);
  if (!meta) return fail('api.offers.notFound');
  await pool.execute<ResultSetHeader>(
    `UPDATE offers SET status='active', archived_at=NULL, archived_reason=NULL, moderated_by=NULL,
        published_at=COALESCE(published_at, NOW()),
        expires_at = CASE WHEN duration_days IS NOT NULL THEN DATE_ADD(NOW(), INTERVAL duration_days DAY) ELSE expires_at END
      WHERE id=:offerId`, { offerId });
  await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_restore',
    entityType: 'offer', entityId: offerId, ip: ctx.ip, userAgent: ctx.userAgent });
  return ok('api.moderation.restored', { id: offerId, ...meta });
};
```

- [ ] **Step 4: Uruchomić — PASS**:
Run: `cd backend && npx vitest run src/query/admin_moderation/__test/moderate_offer.test.ts`
Expected: PASS (2 testy).

- [ ] **Step 5: Punkt kontrolny.**

---

### Task 7: `admin_delete_offer` — twarde usunięcie (bez guardu)

**Files:**
- Create: `backend/src/query/admin_moderation/admin_delete_offer.ts`
- Test: `backend/src/query/admin_moderation/__test/admin_delete_offer.test.ts`

**Interfaces:**
- Produces: `admin_delete_offer(offerId, ctx: AdminEditCtx) => Promise<ApiEnvelope<{ sellerId: number; title: string } | null>>` — zwraca sellerId+title (do powiadomienia PRZED usunięciem), kasuje wiersz (`DELETE FROM offers WHERE id=:offerId`, bez seller_id) + pliki zdjęć (jak `delete_offer`). Audyt `hard_delete`.

- [ ] **Step 1: Failing test** `__test/admin_delete_offer.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { admin_delete_offer } from '../admin_delete_offer';
import { pool } from '../../../db/pool';

describe('admin_delete_offer', () => {
  it('usuwa CUDZĄ ofertę (bez guardu) i zwraca sellerId+title', async () => {
    // utwórz tymczasową ofertę testową
    const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    const [[cat]] = (await pool.query(`SELECT id FROM categories LIMIT 1`)) as [{ id: number }[], unknown];
    const [[unit]] = (await pool.query(`SELECT id FROM units LIMIT 1`)) as [{ id: number }[], unknown];
    const [ins] = (await pool.execute(
      `INSERT INTO offers (seller_id, category_id, title, unit_id, status) VALUES (?,?,?,?,'draft')`,
      [farmer.id, cat.id, 'TmpDel', unit.id])) as [{ insertId: number }, unknown];
    const id = ins.insertId;

    const env = await admin_delete_offer(id, { adminId: farmer.id, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.title).toBe('TmpDel');
    const [rows] = (await pool.query(`SELECT id FROM offers WHERE id=?`, [id])) as [unknown[], unknown];
    expect(rows.length).toBe(0);
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd backend && npx vitest run src/query/admin_moderation/__test/admin_delete_offer.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja** `admin_delete_offer.ts` (wzór `delete_offer.ts`, bez `seller_id`):

```typescript
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { AdminEditCtx } from './admin_update_offer.js';
// jeśli delete_offer kasuje pliki przez helper — zaimportuj go tu (sprawdź delete_offer.ts)

interface Meta extends RowDataPacket { seller_id: number; title: string }

export const admin_delete_offer = async (
  offerId: number, ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ sellerId: number; title: string } | null>> => {
  const [metaRows] = await pool.execute<Meta[]>(
    `SELECT seller_id, title FROM offers WHERE id = :offerId LIMIT 1`, { offerId });
  const meta = metaRows[0];
  if (!meta) return fail('api.offers.notFound');
  // (opcjonalnie) pobierz URL-e zdjęć przed DELETE i skasuj pliki — analogicznie do delete_offer.ts
  const [res] = await pool.execute<ResultSetHeader>(`DELETE FROM offers WHERE id = :offerId`, { offerId });
  if (res.affectedRows === 0) return fail('api.offers.notFound');
  await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'hard_delete',
    entityType: 'offer', entityId: offerId, ip: ctx.ip, userAgent: ctx.userAgent });
  return ok('api.moderation.deleted', { sellerId: meta.seller_id, title: meta.title });
};
```

**Uwaga:** jeśli `delete_offer.ts` kasuje pliki zdjęć z dysku, powiel ten krok tutaj (pobranie URL-i przed DELETE + `fs.rm`), żeby nie zostawić osieroconych plików.

- [ ] **Step 4: Uruchomić — PASS**:
Run: `cd backend && npx vitest run src/query/admin_moderation/__test/admin_delete_offer.test.ts`
Expected: PASS.

- [ ] **Step 5: Punkt kontrolny.**

---

### Task 8: Trasy moderacji ofert + powiadomienia

**Files:**
- Modify: `backend/src/routes/admin_api.ts` (5 tras + powiadomienia)

**Interfaces:**
- Consumes: `list_all_offers`, `admin_update_offer`, `moderate_hide_offer`, `moderate_restore_offer`, `admin_delete_offer`, `buildModerationNotice`, `send_admin_message`, `updateOfferSchema`.
- Produces trasy:
  - `GET /api/admin/offers` — lista (filtr `status`, `q`, kursor).
  - `PATCH /api/admin/offers/:id` — edycja (body wg `updateOfferSchema`) + powiadomienie `edit`.
  - `POST /api/admin/offers/:id/hide` — ukrycie (body `{ reason?: string }`) + powiadomienie `hide`.
  - `POST /api/admin/offers/:id/restore` — przywrócenie (body `{ reason?: string }`) + powiadomienie `restore`.
  - `DELETE /api/admin/offers/:id` — usunięcie (body `{ reason?: string }`) + powiadomienie `delete`.

- [ ] **Step 1: Importy** w `admin_api.ts`:

```typescript
import { updateOfferSchema } from '../config/schemas.js';
import { list_all_offers, type OfferStatusFilter } from '../query/admin_moderation/list_all_offers.js';
import { admin_update_offer } from '../query/admin_moderation/admin_update_offer.js';
import { moderate_hide_offer, moderate_restore_offer } from '../query/admin_moderation/moderate_offer.js';
import { admin_delete_offer } from '../query/admin_moderation/admin_delete_offer.js';
import { buildModerationNotice } from '../query/admin_moderation/moderation_notice.js';
import { send_admin_message } from '../query/admin_messages/send_admin_message.js';
```

- [ ] **Step 2: Helper filtra statusu + trasy** (dodać do `admin_api.ts`):

```typescript
const OFFER_STATUSES = new Set<OfferStatusFilter>(['all', 'draft', 'scheduled', 'active', 'archived', 'finished']);
const offerStatusOf = (raw: unknown): OfferStatusFilter =>
  typeof raw === 'string' && OFFER_STATUSES.has(raw as OfferStatusFilter) ? (raw as OfferStatusFilter) : 'all';

adminApi.get('/offers', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const page = await list_all_offers(offerStatusOf(req.query.status), q, cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/offers', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

// powiadomienie właściciela — wspólny helper trasy
const notifyOwner = async (req: import('express').Request, ownerId: number, body: string) => {
  await send_admin_message(ownerId, body, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
};

adminApi.patch('/offers/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const parsed = updateOfferSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await admin_update_offer(id, parsed.data, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error) return res.status(400).json(env);
    // ownerId+title: dociągamy z bazy (admin_update_offer zwraca tylko id) — proste zapytanie
    const [[meta]] = (await import('../db/pool.js')).pool.execute
      ? await (await import('../db/pool.js')).pool.execute(`SELECT seller_id AS sellerId, title FROM offers WHERE id=:id`, { id }) as [{ sellerId: number; title: string }[], unknown]
      : [[], undefined];
    if (meta?.[0]) await notifyOwner(req, meta[0].sellerId, buildModerationNotice('edit', 'offer', meta[0].title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd PATCH /admin/offers/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.post('/offers/:id/hide', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await moderate_hide_offer(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.sellerId, buildModerationNotice('hide', 'offer', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/offers/:id/hide', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.post('/offers/:id/restore', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await moderate_restore_offer(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.sellerId, buildModerationNotice('restore', 'offer', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/offers/:id/restore', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.delete('/offers/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await admin_delete_offer(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.sellerId, buildModerationNotice('delete', 'offer', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd DELETE /admin/offers/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

**Uwaga:** w trasie PATCH zamiast karkołomnego `await import('../db/pool.js')` użyj zwykłego importu `pool` na górze pliku i prostego `SELECT seller_id AS sellerId, title FROM offers WHERE id = :id`. (Powyższy zapis to skrót — zaimplementuj czytelnie z importem `pool`.)

- [ ] **Step 2a: Uprościć pobranie meta w PATCH** — zaimportować `import { pool } from '../db/pool.js'` (jeśli nie ma) i:

```typescript
const [metaRows] = await pool.execute<import('mysql2').RowDataPacket[]>(
  `SELECT seller_id AS sellerId, title FROM offers WHERE id = :id`, { id });
const meta = metaRows[0] as { sellerId: number; title: string } | undefined;
if (meta) await notifyOwner(req, meta.sellerId, buildModerationNotice('edit', 'offer', meta.title, reason));
```

- [ ] **Step 3: Weryfikacja**:
Run: `cd backend && npx tsc --noEmit && npx vitest run`
Expected: tsc czysty; cały suite zielony.

- [ ] **Step 4: Punkt kontrolny.** Faza 1 (backend ofert) gotowa.

---

## FAZA 2 — Frontend: wspólny formularz + panel admina (oferty)

### Task 9: Parametryzacja `useOfferForm` (override zapisu + nawigacji)

**Files:**
- Modify: `frontend/src/pages/Account/offer/useOfferForm.ts`
- Modify: `frontend/src/pages/Account/offer/OfferForm.tsx`
- Test: `frontend/src/pages/Account/offer/__test/useOfferForm.admin.test.ts` (jeśli istnieją testy hooka — dodać przypadek; inaczej nowy)

**Interfaces:**
- Produces: `useOfferForm(offerId?, options?: { onSubmitOverride?: (id: number, input: OfferInput) => Promise<{ id: number }>, redirectTo?: string })`. Gdy `onSubmitOverride` podane — używane zamiast `updateOffer`; po sukcesie nawiguje do `redirectTo` (domyślnie `/konto/oferty`). Domyślne (rolnik) zachowanie BEZ ZMIAN.

- [ ] **Step 1: Failing test** — sprawdza, że override jest wołany zamiast `updateOffer` (mock):

```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { getMyOffer, updateOffer } = vi.hoisted(() => ({ getMyOffer: vi.fn(), updateOffer: vi.fn() }));
vi.mock('../../../../api/offers', () => ({ getMyOffer, updateOffer, createOffer: vi.fn(), archiveOffer: vi.fn(), restoreOffer: vi.fn(), deleteOffer: vi.fn() }));
vi.mock('../../../../api/catalog', () => ({ listCategories: vi.fn().mockResolvedValue([]), listUnits: vi.fn().mockResolvedValue([]) }), { virtual: true });

import { useOfferForm } from '../useOfferForm';

describe('useOfferForm — tryb admin (override)', () => {
  beforeEach(() => {
    getMyOffer.mockResolvedValue({ id: 5, title: 'X', categoryId: 1, unitId: 1, isModerated: false, photos: [], pickupCrate: true, priceCrate: 1, pickupSelfHarvest: false, priceSelfHarvest: null, packageUnit: null, packageAmount: null, quantityAvailable: null, minPurchase: null, pesticideFree: false, description: null, durationDays: null });
  });
  it('submit woła onSubmitOverride zamiast updateOffer', async () => {
    const override = vi.fn().mockResolvedValue({ id: 5 });
    const { result } = renderHook(() => useOfferForm(5, { onSubmitOverride: override, redirectTo: '/admin/moderacja' }));
    await waitFor(() => expect(getMyOffer).toHaveBeenCalled());
    await act(async () => { await result.current.submit(false); });
    expect(override).toHaveBeenCalled();
    expect(updateOffer).not.toHaveBeenCalled();
  });
});
```

(Dostosuj mock importów do faktycznych ścieżek API kategorii/jednostek używanych w `useOfferForm` — sprawdź importy w pliku.)

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd frontend && npx vitest run src/pages/Account/offer/__test/useOfferForm.admin.test.ts`
Expected: FAIL — opcje nieobsługiwane / override niewołany.

- [ ] **Step 3: Implementacja** — dodać drugi parametr `options` do `useOfferForm`; w `submit`:

```typescript
export const useOfferForm = (
  offerId?: number,
  options?: { onSubmitOverride?: (id: number, input: OfferInput) => Promise<{ id: number }>; redirectTo?: string },
) => {
  // … bez zmian w stanie/walidacji …
  const submit = async (publish: boolean) => {
    // … walidacja jak dotąd …
    try {
      if (offerId) {
        if (options?.onSubmitOverride) await options.onSubmitOverride(offerId, input);
        else await updateOffer(offerId, input);
      } else {
        await createOffer(input, publish);
      }
      navigate(options?.redirectTo ?? '/konto/oferty');
    } catch (e) { /* mapowanie błędów jak dotąd */ }
  };
  // …
};
```

- [ ] **Step 4: `OfferForm.tsx`** — przyjmuje opcjonalne propsy i przekazuje do hooka:

```tsx
export const OfferForm = ({ options }: { options?: { onSubmitOverride?: (id: number, input: OfferInput) => Promise<{ id: number }>; redirectTo?: string } } = {}) => {
  const { id } = useParams();
  const u = useOfferForm(id ? Number(id) : undefined, options);
  // … reszta bez zmian …
};
```

(Sprawdź, jak `OfferForm` dziś czyta `offerId` — z `useParams` czy prop; zachowaj istniejące zachowanie dla rolnika, dołóż tylko `options`.)

- [ ] **Step 5: Uruchomić — PASS + brak regresji**:
Run: `cd frontend && npx vitest run src/pages/Account/offer && npx tsc -b`
Expected: PASS; tsc czysty; istniejące testy formularza zielone.

- [ ] **Step 6: Punkt kontrolny.**

---

### Task 10: Klient API moderacji + typy

**Files:**
- Create: `frontend/src/api/moderation.ts`
- Modify: `frontend/src/types/models.ts` (typ `ModerationOffer`; `OfferDetail.isModerated?`)

**Interfaces:**
- Produces (typy):
  ```typescript
  export interface ModerationOffer { id: number; title: string; status: OfferStatus; sellerId: number; sellerName: string | null; isModerated: boolean; archivedReason: 'manual'|'expired'|'sold_out'|null; createdAt: string; }
  ```
  (funkcje): `listModerationOffers(status, q, cursor?)`, `adminUpdateOffer(id, input)`, `hideOffer(id, reason?)`, `restoreOffer(id, reason?)`, `adminDeleteOffer(id, reason?)`.

- [ ] **Step 1: Typy** w `models.ts` — dodać `ModerationOffer` (jw.) i do `OfferDetail` pole `isModerated: boolean` (backend `get_my_offer` je zwraca po Task 3).

- [ ] **Step 2: Implementacja** `frontend/src/api/moderation.ts`:

```typescript
import { apiGet, apiPost, apiSend, pageQuery } from './client';
import type { ModerationOffer, OfferInput, Page } from '../types/models';

const offersQuery = (status: string, q: string, cursor?: string) => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (status !== 'all') p.set('status', status);
  if (q.trim()) p.set('q', q.trim());
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const listModerationOffers = (status: string, q: string, cursor?: string) =>
  apiGet<Page<ModerationOffer>>(`/api/admin/offers${offersQuery(status, q, cursor)}`);

export const adminUpdateOffer = (id: number, input: OfferInput) =>
  apiSend<{ id: number }>('PATCH', `/api/admin/offers/${id}`, input);

export const hideOffer = (id: number, reason?: string) =>
  apiPost<{ id: number }>(`/api/admin/offers/${id}/hide`, { reason });

export const restoreOffer = (id: number, reason?: string) =>
  apiPost<{ id: number }>(`/api/admin/offers/${id}/restore`, { reason });

export const adminDeleteOffer = (id: number, reason?: string) =>
  apiSend<null>('DELETE', `/api/admin/offers/${id}`, { reason });
```

(Sprawdź sygnaturę `apiSend` — czy przyjmuje body dla DELETE; jeśli nie, dostosuj.)

- [ ] **Step 3: Weryfikacja**:
Run: `cd frontend && npx tsc -b`
Expected: czysty.

- [ ] **Step 4: Punkt kontrolny.**

---

### Task 11: Hooki listy i akcji moderacji ofert

**Files:**
- Create: `frontend/src/pages/Admin/moderation/useModerationOffers.ts`
- Create: `frontend/src/pages/Admin/moderation/useModerationActions.ts`
- Test: `frontend/src/pages/Admin/moderation/__test/useModerationOffers.test.ts`

**Interfaces:**
- Produces:
  - `useModerationOffers()` → `{ items, loading, loadingMore, hasMore, loadMore, status, setStatus, query, setQuery, reload }` (wzór `useAdminUsers`: `usePaginatedList` + debounce szukajki + `reloadKey`).
  - `useModerationActions(reload)` → `{ hide(id, reason?), restore(id, reason?), remove(id, reason?), busyId }` (notyfikacje + reload po sukcesie, wzór `useAdminUsers.runAction`).

- [ ] **Step 1: Failing test** `__test/useModerationOffers.test.ts` (wzór `useAdminUsers.test.ts`; mock `../../../../api/moderation`):

```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { listModerationOffers } = vi.hoisted(() => ({ listModerationOffers: vi.fn() }));
vi.mock('../../../../api/moderation', () => ({ listModerationOffers }));

import { useModerationOffers } from '../useModerationOffers';

describe('useModerationOffers', () => {
  beforeEach(() => {
    listModerationOffers.mockReset();
    listModerationOffers.mockResolvedValue({ items: [{ id: 1, title: 'Jabłka', status: 'active', sellerId: 2, sellerName: 'Jan', isModerated: false, archivedReason: null, createdAt: '2026-06-23T10:00:00Z' }], nextCursor: null });
  });
  it('ładuje oferty na starcie', async () => {
    const { result } = renderHook(() => useModerationOffers());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    expect(listModerationOffers).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd frontend && npx vitest run src/pages/Admin/moderation/__test/useModerationOffers.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja `useModerationOffers.ts`** (wzór `useAdminUsers.ts`):

```typescript
import { useCallback, useState } from 'react';
import { useDebouncedValue } from '@mantine/hooks';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import type { ModerationOffer } from '../../../types/models';
import { listModerationOffers } from '../../../api/moderation';

export const useModerationOffers = () => {
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const [debouncedQuery] = useDebouncedValue(query, 300);
  const [reloadKey, setReloadKey] = useState(0);
  const fetchPage = useCallback(
    (cursor?: string) => listModerationOffers(status, debouncedQuery, cursor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [status, debouncedQuery, reloadKey],
  );
  const list = usePaginatedList<ModerationOffer>(fetchPage, { showLoaderOnReload: true });
  return {
    items: list.items, loading: list.loading, loadingMore: list.loadingMore,
    hasMore: list.hasMore, loadMore: list.loadMore,
    status, setStatus, query, setQuery,
    reload: () => setReloadKey((k) => k + 1),
  };
};
```

- [ ] **Step 4: Implementacja `useModerationActions.ts`** (wzór `useAdminUsers.runAction`):

```typescript
import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import { hideOffer, restoreOffer, adminDeleteOffer } from '../../../api/moderation';

export const useModerationActions = (reload: () => void) => {
  const { tk } = useTk();
  const [busyId, setBusyId] = useState<number | null>(null);

  const run = useCallback(async (id: number, fn: () => Promise<{ message?: string } | null>) => {
    setBusyId(id);
    try {
      const r = await fn();
      notifications.show({ color: 'green', message: tk((r as { message?: string })?.message ?? 'api.server.error') });
      reload();
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setBusyId(null);
    }
  }, [reload, tk]);

  return {
    busyId,
    hide: (id: number, reason?: string) => run(id, () => hideOffer(id, reason)),
    restore: (id: number, reason?: string) => run(id, () => restoreOffer(id, reason)),
    remove: (id: number, reason?: string) => run(id, () => adminDeleteOffer(id, reason)),
  };
};
```

- [ ] **Step 5: Uruchomić — PASS**:
Run: `cd frontend && npx vitest run src/pages/Admin/moderation`
Expected: PASS.

- [ ] **Step 6: Punkt kontrolny.**

---

### Task 12: Zakładka `/admin/moderacja` (lista ofert) + nav + routing + i18n

**Files:**
- Create: `frontend/src/pages/Admin/moderation/AdminModerationPage.tsx`
- Create: `frontend/src/pages/Admin/moderation/ModerationOfferRow.tsx`
- Modify: `frontend/src/pages/Admin/nav.ts` (zdjąć `soon`)
- Modify: `frontend/src/core/router.tsx` (trasa `moderacja`)
- Modify: `frontend/src/core/locale/locale.ts` (`admin.moderation.*`)

**Interfaces:**
- Consumes: `useModerationOffers`, `useModerationActions`, `ModerationActionModal` (Task 14 — na razie akcje mogą wołać hooki bez modala, modal dołączymy w T14).
- Produces: trasa `/admin/moderacja` renderująca `AdminModerationPage`.

- [ ] **Step 1: Zdjąć `soon`** w `nav.ts` z pozycji `{ to: '/admin/moderacja', … soon: true }` (usuń `soon: true`).

- [ ] **Step 2: Trasa** w `router.tsx` — w `children` `/admin` dodać `{ path: 'moderacja', element: <AdminModerationPage /> }` + import.

- [ ] **Step 3: i18n** — w `locale.ts` pod `admin` dodać:

```typescript
    moderation: {
      title: 'Moderacja treści',
      lead: 'Przeglądaj, edytuj i moderuj oferty oraz wydarzenia.',
      tabs: { offers: 'Oferty', events: 'Wydarzenia' },
      search: 'Szukaj po tytule',
      status: { all: 'Wszystkie', draft: 'Szkice', scheduled: 'Zaplanowane', active: 'Aktywne', archived: 'Zarchiwizowane', finished: 'Zakończone' },
      empty: 'Brak treści dla wybranych kryteriów.',
      loadMore: 'Pokaż więcej',
      moderated: 'Zamoderowane',
      actions: { edit: 'Edytuj', hide: 'Ukryj', restore: 'Przywróć', remove: 'Usuń' },
      reason: { label: 'Powód (opcjonalny)', placeholder: 'np. nieodpowiednie zdjęcie' },
      confirm: {
        hide: { title: 'Ukryć i zablokować?', body: 'Treść zniknie z katalogu. Właściciel będzie mógł ją poprawić, ale nie przywróci — o przywróceniu decydujesz Ty.', confirm: 'Ukryj' },
        restore: { title: 'Przywrócić treść?', body: 'Treść wróci do katalogu i pod kontrolę właściciela.', confirm: 'Przywróć' },
        remove: { title: 'Usunąć trwale?', body: 'Treść zostanie usunięta nieodwracalnie.', confirm: 'Usuń' },
      },
    },
```

- [ ] **Step 4: `ModerationOfferRow.tsx`** — wiersz (wzór `AdminUserRow`): tytuł, `sellerName`, badge statusu, badge „Zamoderowane" (gdy `isModerated`), menu akcji (Edytuj→nawigacja, Ukryj/Przywróć zależnie od `isModerated`, Usuń):

```tsx
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ActionIcon, Badge, Group, Menu, Stack, Text } from '@mantine/core';
import { Eye, EyeOff, MoreVertical, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import type { ModerationOffer } from '../../../types/models';

export const ModerationOfferRow = ({ offer, busy, onHide, onRestore, onRemove }: {
  offer: ModerationOffer; busy: boolean;
  onHide: () => void; onRestore: () => void; onRemove: () => void;
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Group justify="space-between" wrap="nowrap" p="sm" style={{ borderBottom: '1px solid var(--mantine-color-gray-3)' }}>
      <Stack gap={2} style={{ minWidth: 0 }}>
        <Group gap="xs" wrap="nowrap">
          <Text fw={600} truncate>{offer.title}</Text>
          <Badge variant="light">{t(`admin.moderation.status.${offer.status}` as never)}</Badge>
          {offer.isModerated && <Badge variant="light" color="tomato">{t('admin.moderation.moderated')}</Badge>}
        </Group>
        <Text size="sm" c="dimmed" truncate>{offer.sellerName ?? '—'}</Text>
      </Stack>
      <Menu position="bottom-end" shadow="md" radius="md" withinPortal>
        <Menu.Target>
          <ActionIcon variant="subtle" color="gray" disabled={busy} aria-label={t('admin.moderation.actions.edit')}>
            <MoreVertical size={18} />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<Pencil size={16} />} onClick={() => navigate(`/admin/moderacja/oferty/${offer.id}/edycja`)}>{t('admin.moderation.actions.edit')}</Menu.Item>
          {offer.isModerated
            ? <Menu.Item leftSection={<Eye size={16} />} onClick={onRestore}>{t('admin.moderation.actions.restore')}</Menu.Item>
            : <Menu.Item leftSection={<EyeOff size={16} />} onClick={onHide}>{t('admin.moderation.actions.hide')}</Menu.Item>}
          <Menu.Item color="tomato" leftSection={<Trash2 size={16} />} onClick={onRemove}>{t('admin.moderation.actions.remove')}</Menu.Item>
        </Menu.Dropdown>
      </Menu>
    </Group>
  );
};
```

- [ ] **Step 5: `AdminModerationPage.tsx`** — segment Oferty/Wydarzenia (na razie tylko Oferty aktywne; Wydarzenia placeholder „wkrótce" do planu C2), filtr statusu (`Select`), szukajka (`TextInput`), lista `ModerationOfferRow` + „Pokaż więcej" + `ModerationActionModal` (T14). Logika z `useModerationOffers`/`useModerationActions`. Wzór układu: `AdminUsersPage`. (Pełny kod akcji+modala domknie Task 14; w tym tasku akcje mogą wołać `actions.hide(id)` bez powodu — modal dodajemy w T14.)

- [ ] **Step 6: Weryfikacja**:
Run: `cd frontend && npx tsc -b && npx eslint src/pages/Admin/moderation && npx vitest run src/pages/Admin/moderation`
Expected: czysty; testy zielone.

- [ ] **Step 7: Punkt kontrolny** (autor sprawdza zakładkę w przeglądarce).

---

### Task 13: Edycja oferty przez admina (reużycie `OfferForm`)

**Files:**
- Create: `frontend/src/pages/Admin/moderation/AdminOfferEditPage.tsx`
- Modify: `frontend/src/core/router.tsx` (trasa `moderacja/oferty/:id/edycja`)

**Interfaces:**
- Consumes: `OfferForm` (z opcjami z Task 9), `adminUpdateOffer` z `api/moderation`.
- Produces: trasa `/admin/moderacja/oferty/:id/edycja` renderująca `OfferForm` w trybie admin (zapis przez `adminUpdateOffer`, powrót do `/admin/moderacja`).

- [ ] **Step 1: `AdminOfferEditPage.tsx`**:

```tsx
import { OfferForm } from '../../Account/offer/OfferForm';
import { adminUpdateOffer } from '../../../api/moderation';

/** Edycja oferty przez administrację — ten sam formularz co rolnik, inny zapis + powrót. */
export const AdminOfferEditPage = () => (
  <OfferForm
    options={{
      onSubmitOverride: (id, input) => adminUpdateOffer(id, input),
      redirectTo: '/admin/moderacja',
    }}
  />
);
```

- [ ] **Step 2: Trasa** w `router.tsx` — w `children` `/admin` dodać `{ path: 'moderacja/oferty/:id/edycja', element: <AdminOfferEditPage /> }` + import. (Formularz czyta `:id` przez `useParams`, jak u rolnika.)

- [ ] **Step 3: Weryfikacja**:
Run: `cd frontend && npx tsc -b && npx eslint src/pages/Admin/moderation`
Expected: czysty.

- [ ] **Step 4: Punkt kontrolny** (autor: edycja w przeglądarce zapisuje przez endpoint admina, wraca do listy, właściciel dostaje powiadomienie).

---

### Task 14: Modal akcji moderacyjnych (z powodem)

**Files:**
- Create: `frontend/src/pages/Admin/moderation/ModerationActionModal.tsx`
- Modify: `frontend/src/pages/Admin/moderation/AdminModerationPage.tsx` (podpięcie modala)

**Interfaces:**
- Produces: `ModerationActionModal` — modal w `forestModalHeaderStyles` z polem opcjonalnego powodu, przyciskiem z `loading`, otwarty do odpowiedzi (wzór modala z `AdminUsersPage`). Props: `{ action: 'hide'|'restore'|'remove'|null, offer: ModerationOffer|null, submitting: boolean, onConfirm: (reason: string) => void, onClose: () => void }`.

- [ ] **Step 1: Implementacja `ModerationActionModal.tsx`**:

```tsx
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal, Stack, Text, Textarea } from '@mantine/core';
import { forestModalHeaderStyles } from '../../../components/forestModalStyles';
import type { ModerationOffer } from '../../../types/models';

type Action = 'hide' | 'restore' | 'remove';

export const ModerationActionModal = ({ action, offer, submitting, onConfirm, onClose }: {
  action: Action | null; offer: ModerationOffer | null; submitting: boolean;
  onConfirm: (reason: string) => void; onClose: () => void;
}) => {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  useEffect(() => { if (action) setReason(''); }, [action, offer?.id]);

  return (
    <Modal opened={action !== null} onClose={() => { if (!submitting) onClose(); }}
      title={action ? t(`admin.moderation.confirm.${action}.title` as never) : ''}
      centered closeOnClickOutside={!submitting} closeOnEscape={!submitting} withCloseButton={!submitting}
      styles={forestModalHeaderStyles}>
      {action && offer && (
        <Stack>
          <Text>{t(`admin.moderation.confirm.${action}.body` as never)}</Text>
          <Text fw={600}>{offer.title} · {offer.sellerName ?? '—'}</Text>
          <Textarea label={t('admin.moderation.reason.label')} placeholder={t('admin.moderation.reason.placeholder')}
            autosize minRows={2} maxRows={4} value={reason} onChange={(e) => setReason(e.currentTarget.value)} />
          <Button color={action === 'remove' || action === 'hide' ? 'tomato' : 'forest'} loading={submitting}
            onClick={() => onConfirm(reason)}>
            {t(`admin.moderation.confirm.${action}.confirm` as never)}
          </Button>
        </Stack>
      )}
    </Modal>
  );
};
```

- [ ] **Step 2: Podpiąć w `AdminModerationPage.tsx`** — stan `pending: { action, offer } | null`; wiersz wywołuje `setPending`; modal `onConfirm={(reason) => { actions[action](offer.id, reason); }}`; `submitting = pending && actions.busyId === pending.offer.id`; po sukcesie modal zamyka się (gdy `busyId` wróci do null). (Wzór: `AdminUsersPage` modal/`run`.)

- [ ] **Step 3: Weryfikacja**:
Run: `cd frontend && npx tsc -b && npx eslint src/pages/Admin/moderation && npx vitest run src/pages/Admin/moderation`
Expected: czysty; testy zielone.

- [ ] **Step 4: Punkt kontrolny** (autor: ukryj/przywróć/usuń z powodem działa, powiadomienie dociera).

---

## FAZA 3 — Panel rolnika: stan „do poprawy"

### Task 15: Baner moderacji + blokada przywrócenia (panel rolnika)

**Files:**
- Modify: `frontend/src/pages/Account/offer/OffersList.tsx` (+ `useMyOffers.ts` jeśli trzeba przekazać `isModerated`)
- Modify: `frontend/src/core/locale/locale.ts` (klucze stanu moderacji w ofertach rolnika)
- Test: (jeśli `useMyOffers`/lista ma testy — dodać; inaczej weryfikacja tsc/eslint + autor w przeglądarce)

**Interfaces:**
- Consumes: pole `isModerated` na ofercie rolnika (backend `list_my_offers`/`get_my_offer` musi je zwracać — sprawdź `list_my_offers`; jeśli nie zwraca, dodać `moderated_by`→`isModerated` w SELECT, analogicznie do Task 3 dla `get_my_offer`).
- Produces: oferta z `isModerated` pokazuje baner + przycisk „Przywróć/Odblokuj" wyłączony.

- [ ] **Step 1: Backend — `list_my_offers` zwraca `isModerated`** — jeśli lista ofert rolnika nie ma pola, dodać `moderated_by` do SELECT i `isModerated: row.moderated_by !== null` do mapowania. (Plik: `backend/src/query/offers/list_my_offers.ts`.) Test: dopisać asercję pola w istniejącym teście listy lub nowy.

- [ ] **Step 2: i18n** — w `locale.ts` (klucz ofert rolnika, np. `account.offers` lub `offers`) dodać:

```typescript
moderatedBanner: 'Zablokowane przez administrację — popraw treść; o przywróceniu decyduje administracja.',
```

- [ ] **Step 3: `OffersList.tsx`** — dla oferty z `isModerated`: pokazać baner (np. `Alert` Mantine, kolor `tomato`) z tekstem `moderatedBanner`, a przycisk przywrócenia/odkrycia (`restoreOffer`) **wyłączyć** (`disabled`); edycja pozostaje dostępna. (Sprawdź, jak `OffersList` renderuje akcje oferty; dołóż warunek `isModerated`.)

- [ ] **Step 4: Weryfikacja**:
Run: `cd frontend && npx tsc -b && npx eslint src/pages/Account/offer && cd ../backend && npx vitest run src/query/offers`
Expected: czysty; testy ofert zielone.

- [ ] **Step 5: Punkt kontrolny** (autor: zablokowana oferta pokazuje baner, „Przywróć" nieaktywne, edycja działa).

---

## Kolejność i zależności

```
Faza 1 (backend):  T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8
Faza 2 (front admin): T9 → T10 → T11 → T12 → T13 → T14   (po T8)
Faza 3 (front rolnik): T15   (po T3; niezależne od Fazy 2)
```

Po całości: `cd backend && npx tsc --noEmit && npx vitest run`; `cd frontend && npx tsc -b && npx eslint src && npx vitest run`. Weryfikacja w przeglądarce — autor.

## Po C1: plan C2 (wydarzenia)
Analogiczny moduł dla wydarzeń na gotowej infrastrukturze (kolumna `moderated_by` już dodana, `buildModerationNotice` obsługuje `kind:'event'`, zakładka `/admin/moderacja` ma segment „Wydarzenia"). Osobny plan: `list_all_events`, `admin_update_event`, `moderate_hide_event`/`moderate_restore_event` (`hidden_at`+`moderated_by`), `admin_delete_event`, lock w `set_event_hidden(false)`, wspólny `EventForm`, baner w panelu rolnika wydarzeń.

## Otwarte (świadomie poza tym planem)
- Powiadamianie admina, że rolnik poprawił zablokowaną treść (admin sprawdza listę „zamoderowane").
- Edycja zdjęć przez admina (Task 5 pomija synchronizację zdjęć — edycja pól tekstowych/liczbowych; zdjęcia zostają).
