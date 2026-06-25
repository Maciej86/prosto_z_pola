# Moduł 2B1 — Moderacja opinii — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dać adminowi moderację opinii (kciuk + komentarz) — ukrywanie odwracalne z półlockiem i automatycznym powiadomieniem autora, oraz twarde usuwanie (pojedyncze i masowe) spamu po cichu — przez nową zakładkę „Opinie" w `/admin/moderacja`.

**Architecture:** Kalka modułu C (oferty/wydarzenia) zastosowana do `reviews`. Jedna nowa kolumna `reviews.moderated_by` (NULL = widoczna, NOT NULL = ukryta przez admina). Liczniki reputacji `users.thumbs_up/down` liczą wyłącznie widoczne opinie. Backend: nowe query w `src/query/admin_moderation/` + trasy `/api/admin/reviews/*` (`...adminOnly`); powiadomienia przez istniejący kanał A (`send_admin_message` / `notifyOwner`). Front: nowa zakładka + hooki na wzór `useModerationOffers`/`useModerationActions`, reużycie generycznego `ModerationActionModal`, baner „do poprawy" w `ReviewCard` autora.

**Tech Stack:** Express + mysql2 (surowy SQL) + TypeScript; React + Vite + Mantine + TypeScript; i18next; Vitest.

## Wzorzec testów backendu (OBOWIĄZUJE we wszystkich testach query)

Testy backendu to testy integracyjne na bazie dev (`prosto_z_pola_dev`), `fileParallelism: false`. Konwencje z repo (`moderate_offer.test.ts`, `send_admin_message.test.ts`):
- Używają bezpośrednio `pool` (`pool.query` / `pool.execute`), BEZ supertest/`app` (testów tras się NIE pisze — w repo ich nie ma; logikę testujemy na poziomie query).
- Koperta `ApiEnvelope` ma `error: boolean` → sukces `expect(env.error).toBe(false)`, błąd `expect(env.error).toBe(true)`.
- Administratora-aktora bierzemy z seedu: `tester@prostozpola.local` (istniejący user — bezpieczny jako `moderated_by` / `adminId`, przeżywa sprzątanie).
- Dane testowe tworzymy jako **tymczasowych userów** i opinie wstawiane wprost (pomijamy bramkę kwalifikacji z `upsert_review` — testujemy moderację/liczniki, nie kwalifikację). Sprzątamy w `afterEach` — usunięcie temp userów kasuje ich opinie przez `ON DELETE CASCADE` (farmer) i zeruje ich liczniki wraz z wierszem.

Wspólny prolog do każdego pliku testowego query w tym module (wklej na górze, dopasuj importy):

```ts
import { pool } from '../../../db/pool';

let seq = 0;
/** Tworzy tymczasowego usera (czyszczonego w afterEach przez email LIKE '%@b1.local'). */
const tmpUser = async (role: 'farmer' | 'customer'): Promise<number> => {
  seq += 1;
  const tag = `b1_${role}_${seq}_${Date.now()}`;
  const [r] = await pool.execute(
    `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, farm_name, email_verified_at)
     VALUES (?, 'x', ?, ?, ?, ?, NOW())`,
    [`${tag}@b1.local`, role, tag, tag, role === 'farmer' ? `Gospodarstwo ${tag}` : null],
  );
  return (r as { insertId: number }).insertId;
};
/** Wstawia opinię wprost (z pominięciem bramki kwalifikacji upsert_review). */
const mkReview = async (farmerId: number, authorId: number, rating: 'up' | 'down', comment: string | null): Promise<number> => {
  const [r] = await pool.execute(
    `INSERT INTO reviews (farmer_id, author_id, rating, comment) VALUES (?, ?, ?, ?)`,
    [farmerId, authorId, rating, comment],
  );
  return (r as { insertId: number }).insertId;
};
const seedAdminId = async (): Promise<number> => {
  const [[u]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  return u.id;
};
const cleanup = async () => { await pool.execute(`DELETE FROM users WHERE email LIKE '%@b1.local'`); };
```

---

## Global Constraints

- Arrow functions wszędzie (`const fn = () => {}`), backend i frontend.
- Testy w katalogach `__test/` współlokowanych obok kodu, pliki `*.test.ts`.
- i18n: żadnych stringów w JSX; klucz główny `admin.*` (panel admina) i `account.*` (panel konta); teksty pod `admin.moderation.reviews.*` oraz `account.reviews.*`.
- Modale: wspólny `forestModalHeaderStyles` (`frontend/src/components/forestModalStyles.ts`).
- Logika w hookach, widok w komponentach.
- Surowy SQL przez pulę mysql2 (`pool` / connection), BEZ ORM. Zapytania nazwane (`:param`).
- Każda akcja admina → `audit_log` przez `writeAudit`; błąd audytu logujemy (`logger.error`), ale NIE wywracamy mutacji (wzór z C: `try/catch` wokół `writeAudit`).
- Wszystkie trasy admina przez `...adminOnly` (`[requireAuth, requireAdmin]`).
- Reużycie istniejących wartości ENUM `audit_log.action`: `moderate_hide`, `moderate_restore`, `hard_delete` z `entity_type = 'review'` — **bez migracji `audit_log`**.
- Reguła liczników: `thumbs_up/down` liczą tylko `moderated_by IS NULL`.
- Commity: autor robi je ręcznie. Kroki „Commit" w planie to instrukcja dla wykonawcy-agenta; przy pracy z autorem człowiekiem commit zostawiamy autorowi (komenda podana informacyjnie).

**Spec:** `docs/superpowers/specs/2026-06-25-panel-admina-02b1-moderacja-opinii-design.md`

---

### Task 1: Migracja `reviews.moderated_by` + reguła liczników (helper + `upsert_review`)

**Files:**
- Modify: `backend/db/schema.sql` (tabela `reviews`, ~271–290)
- Create: `backend/src/query/reviews/recompute_reputation.ts`
- Modify: `backend/src/query/reviews/upsert_review.ts:67-74` (recompute liczników)
- Test: `backend/src/query/reviews/__test/upsert_review.moderated.test.ts`

**Interfaces:**
- Produces: `recomputeReputation(conn: PoolConnection, farmerId: number): Promise<void>` — przelicza `users.thumbs_up/down` z opinii o rolniku, licząc tylko `moderated_by IS NULL`. Wołane wewnątrz transakcji (po `SELECT … FOR UPDATE` na wierszu rolnika).
- Produces: kolumna `reviews.moderated_by BIGINT UNSIGNED NULL` (NULL = widoczna, NOT NULL = ukryta przez admina).

- [ ] **Step 1: Dodaj kolumnę do `schema.sql`**

W `backend/db/schema.sql`, w definicji tabeli `reviews`, po kolumnie `comment` dodaj kolumnę i FK (przy pozostałych CONSTRAINT):

```sql
  comment       VARCHAR(500)    NULL,
  moderated_by  BIGINT UNSIGNED NULL,                            -- NOT NULL = opinia ukryta przez admina (półlock)
```

oraz przy definicjach kluczy obcych (obok `fk_reviews_author`):

```sql
  -- moderated_by SET NULL: usunięcie konta admina nie odsłania ani nie kasuje opinii (lock zostaje, atrybucja znika).
  CONSTRAINT fk_reviews_moderated_by FOREIGN KEY (moderated_by)
      REFERENCES users (id) ON DELETE SET NULL,
```

- [ ] **Step 2: Zastosuj migrację na bazie dev (tests biją w `prosto_z_pola_dev`)**

Run:
```bash
PW=$(grep MYSQL_PASSWORD backend/.env | cut -d= -f2-)
mysql -uroot -p"$PW" prosto_z_pola_dev -e "ALTER TABLE reviews ADD COLUMN moderated_by BIGINT UNSIGNED NULL AFTER comment, ADD CONSTRAINT fk_reviews_moderated_by FOREIGN KEY (moderated_by) REFERENCES users (id) ON DELETE SET NULL;"
```
Expected: brak błędu (kolumna i FK dodane). Weryfikacja: `SHOW COLUMNS FROM reviews LIKE 'moderated_by';` zwraca 1 wiersz.

- [ ] **Step 3: Napisz failujący test reguły liczników**

Testujemy bezpośrednio helper `recomputeReputation` (czysta reguła „licz tylko widoczne") — bez bramki kwalifikacji `upsert_review`. `backend/src/query/reviews/__test/recompute_reputation.test.ts` (na górze wklej wspólny prolog z sekcji „Wzorzec testów backendu"):

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { recomputeReputation } from '../recompute_reputation';
// + wspólny prolog (pool, tmpUser, mkReview, seedAdminId, cleanup)

describe('recomputeReputation — liczy tylko widoczne opinie', () => {
  afterEach(cleanup);

  it('thumbs_up pomija opinie z moderated_by', async () => {
    const farmer = await tmpUser('farmer');
    const a1 = await tmpUser('customer');
    const a2 = await tmpUser('customer');
    const admin = await seedAdminId();

    const hidden = await mkReview(farmer, a1, 'up', 'b1:spam');
    await mkReview(farmer, a2, 'up', 'b1:ok');
    await pool.execute(`UPDATE reviews SET moderated_by = ? WHERE id = ?`, [admin, hidden]);

    const conn = await pool.getConnection();
    try { await conn.beginTransaction(); await recomputeReputation(conn, farmer); await conn.commit(); }
    finally { conn.release(); }

    const [[u]] = (await pool.query(`SELECT thumbs_up FROM users WHERE id = ?`, [farmer])) as [{ thumbs_up: number }[], unknown];
    expect(u.thumbs_up).toBe(1); // tylko widoczna a2
  });
});
```

- [ ] **Step 4: Uruchom test — ma FAILOWAĆ**

Run: `cd backend && npx vitest run src/query/reviews/__test/recompute_reputation.test.ts`
Expected: FAIL — moduł `recompute_reputation` nie istnieje (a docelowo `thumbs_up` ma być 1).

- [ ] **Step 5: Utwórz helper `recompute_reputation.ts`**

`backend/src/query/reviews/recompute_reputation.ts`:

```ts
import type { PoolConnection } from 'mysql2/promise';

/**
 * Przelicza zdenormalizowane liczniki reputacji rolnika (`users.thumbs_up/down`)
 * z opinii o nim, licząc TYLKO widoczne (moderated_by IS NULL). Wołać wewnątrz
 * transakcji, po `SELECT … FOR UPDATE` na wierszu rolnika (serializacja zmian liczników).
 */
export const recomputeReputation = async (conn: PoolConnection, farmerId: number): Promise<void> => {
  await conn.execute(
    `UPDATE users SET
       thumbs_up   = (SELECT COUNT(*) FROM reviews WHERE farmer_id = :farmerId AND rating = 'up'   AND moderated_by IS NULL),
       thumbs_down = (SELECT COUNT(*) FROM reviews WHERE farmer_id = :farmerId AND rating = 'down' AND moderated_by IS NULL)
     WHERE id = :farmerId`,
    { farmerId },
  );
};
```

- [ ] **Step 6: Podłącz helper w `upsert_review`**

W `backend/src/query/reviews/upsert_review.ts` zastąp inline-owy recompute (`UPDATE users SET thumbs_up = (SELECT COUNT(*) …) …`) wywołaniem helpera. Dodaj import:

```ts
import { recomputeReputation } from './recompute_reputation.js';
```

a blok recompute (po `INSERT … ON DUPLICATE KEY UPDATE`) zamień na:

```ts
      // Przeliczamy denormalizowane liczniki reputacji rolnika — tylko z widocznych opinii.
      await recomputeReputation(conn, input.farmerId);
```

- [ ] **Step 7: Uruchom test — ma PRZEJŚĆ**

Run: `cd backend && npx vitest run src/query/reviews/__test/recompute_reputation.test.ts`
Expected: PASS (`thumbs_up` = 1).

- [ ] **Step 8: Pełny build + testy backendu**

Run: `cd backend && npx tsc --noEmit -p . && npx vitest run`
Expected: tsc czysty; wszystkie testy PASS (w tym istniejące `upsert_review`).

- [ ] **Step 9: Commit**

```bash
git add backend/db/schema.sql backend/src/query/reviews/recompute_reputation.ts backend/src/query/reviews/upsert_review.ts backend/src/query/reviews/__test/recompute_reputation.test.ts
git commit -m "feat(admin-mod): reviews.moderated_by + liczniki reputacji liczą tylko widoczne opinie"
```

---

### Task 2: Publiczna lista opinii wyklucza ukryte (`list_reviews_about`)

**Files:**
- Modify: `backend/src/query/reviews/list_reviews_about.ts:27-31`
- Test: `backend/src/query/reviews/__test/list_reviews_about.moderated.test.ts`

**Interfaces:**
- Consumes: nic nowego (modyfikacja istniejącego query).
- Produces: `list_reviews_about` nie zwraca opinii z `moderated_by IS NOT NULL`.

> **Pokrycie pochodne (bez dodatkowej pracy):** `list_reviews_for_offer` (opinie na stronie oferty) reużywa `list_reviews_about`, więc dziedziczy filtr. Publiczny profil rolnika (`get_public_farmer`) i przegląd (`get_farmer_overview`) czytają zdenormalizowane `users.thumbs_up/down`, które po Task 1 wykluczają ukryte. Nie trzeba ich modyfikować.

- [ ] **Step 1: Napisz failujący test**

`backend/src/query/reviews/__test/list_reviews_about.moderated.test.ts` (na górze wklej wspólny prolog):

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { list_reviews_about } from '../list_reviews_about';
// + wspólny prolog (pool, tmpUser, mkReview, seedAdminId, cleanup)

describe('list_reviews_about — ukryte opinie nie wychodzą publicznie', () => {
  afterEach(cleanup);

  it('pomija opinię z moderated_by', async () => {
    const farmer = await tmpUser('farmer');
    const author = await tmpUser('customer');
    const admin = await seedAdminId();
    const id = await mkReview(farmer, author, 'up', 'b1:obraźliwe');
    await pool.execute(`UPDATE reviews SET moderated_by = ? WHERE id = ?`, [admin, id]);

    // Sygnatura: list_reviews_about(farmerId, cursor=null, limit=15, filter='all')
    const page = await list_reviews_about(farmer);
    expect(page.items).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Uruchom test — FAIL**

Run: `cd backend && npx vitest run src/query/reviews/__test/list_reviews_about.moderated.test.ts`
Expected: FAIL — zwraca 1 opinię.

- [ ] **Step 3: Dodaj warunek `moderated_by IS NULL`**

W `backend/src/query/reviews/list_reviews_about.ts` w klauzuli WHERE (linia z `WHERE rv.farmer_id = :farmerId${filterWhere(filter)}${cur.sql}`) dodaj `AND rv.moderated_by IS NULL`:

```ts
      WHERE rv.farmer_id = :farmerId AND rv.moderated_by IS NULL${filterWhere(filter)}${cur.sql}
```

- [ ] **Step 4: Uruchom test — PASS**

Run: `cd backend && npx vitest run src/query/reviews/__test/list_reviews_about.moderated.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/reviews/list_reviews_about.ts backend/src/query/reviews/__test/list_reviews_about.moderated.test.ts
git commit -m "feat(admin-mod): ukryte opinie nie pojawiają się na publicznym profilu rolnika"
```

---

### Task 3: `isModerated` w kształcie opinii (`review_select`)

**Files:**
- Modify: `backend/src/query/reviews/review_select.ts` (REVIEW_SELECT, ReviewRow, ReviewDbRow, mapReviewRow)
- Test: `backend/src/query/reviews/__test/list_reviews_by.moderated.test.ts`

**Interfaces:**
- Produces: `ReviewRow.isModerated: boolean` — `true` gdy `reviews.moderated_by IS NOT NULL`. Pole obecne we wszystkich listach używających `REVIEW_SELECT` (`list_reviews_by`, `list_reviews_about`, `list_all_reviews`).

- [ ] **Step 1: Napisz failujący test**

`backend/src/query/reviews/__test/list_reviews_by.moderated.test.ts` (na górze wklej wspólny prolog):

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { list_reviews_by } from '../list_reviews_by';
// + wspólny prolog (pool, tmpUser, mkReview, seedAdminId, cleanup)

describe('list_reviews_by — flaga isModerated dla autora', () => {
  afterEach(cleanup);

  it('zwraca isModerated=true dla ukrytej opinii autora', async () => {
    const farmer = await tmpUser('farmer');
    const author = await tmpUser('customer');
    const admin = await seedAdminId();
    const id = await mkReview(farmer, author, 'down', 'b1:do poprawy');
    await pool.execute(`UPDATE reviews SET moderated_by = ? WHERE id = ?`, [admin, id]);

    const page = await list_reviews_by(author, null); // (authorId, cursor=null, limit=15)
    expect(page.items[0].isModerated).toBe(true);
  });
});
```

- [ ] **Step 2: Uruchom test — FAIL**

Run: `cd backend && npx vitest run src/query/reviews/__test/list_reviews_by.moderated.test.ts`
Expected: FAIL — `isModerated` undefined / property nie istnieje (tsc lub runtime).

- [ ] **Step 3: Dodaj `moderated_by` do SELECT i mapowania**

W `backend/src/query/reviews/review_select.ts`:

W `interface ReviewRow` dodaj pole:
```ts
  isModerated: boolean; // true = opinia ukryta przez admina (moderated_by IS NOT NULL)
```

W `REVIEW_SELECT` dodaj kolumnę (po `a.display_name AS authorName`):
```ts
         rv.author_id AS authorId, a.display_name AS authorName,
         rv.moderated_by AS moderatedBy,
```

W `interface ReviewDbRow` dodaj:
```ts
  moderatedBy: number | null;
```

W `mapReviewRow` dodaj do zwracanego obiektu:
```ts
  isModerated: r.moderatedBy !== null,
```

- [ ] **Step 4: Uruchom test — PASS**

Run: `cd backend && npx vitest run src/query/reviews/__test/list_reviews_by.moderated.test.ts`
Expected: PASS.

- [ ] **Step 5: Pełny build + testy backendu**

Run: `cd backend && npx tsc --noEmit -p . && npx vitest run`
Expected: tsc czysty (nowe pole nie psuje istniejących wywołań); testy PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/src/query/reviews/review_select.ts backend/src/query/reviews/__test/list_reviews_by.moderated.test.ts
git commit -m "feat(admin-mod): ReviewRow.isModerated (moderated_by) w REVIEW_SELECT"
```

---

### Task 4: `list_all_reviews` — admin lista (filtr widoczności + szukajka + kursor)

**Files:**
- Create: `backend/src/query/admin_moderation/list_all_reviews.ts`
- Test: `backend/src/query/admin_moderation/__test/list_all_reviews.test.ts`

**Interfaces:**
- Consumes: `REVIEW_SELECT`, `reviewCursorWhere`, `buildReviewPage`, `ReviewDbRow`, `ReviewRow` z `reviews/review_select.js`; `clampLimit` z `reservations/reservation_select.js`; `Cursor`, `Page` z `lib/cursor.js`.
- Produces: `type ReviewVisibilityFilter = 'all' | 'visible' | 'hidden'`; `list_all_reviews(visibility: ReviewVisibilityFilter, q: string | undefined, cursor: Cursor | null, limit?: number): Promise<Page<ReviewRow>>`.

- [ ] **Step 1: Napisz failujący test**

`backend/src/query/admin_moderation/__test/list_all_reviews.test.ts` (na górze wklej wspólny prolog; ścieżki importów to `../../../db/pool` i `../../../../...`? — prolog importuje `pool` z `../../../db/pool`, co dla `admin_moderation/__test/` jest poprawne):

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { list_all_reviews } from '../list_all_reviews';
// + wspólny prolog (pool, tmpUser, mkReview, seedAdminId, cleanup)

describe('list_all_reviews', () => {
  afterEach(cleanup);

  it('filtr widoczności i szukajka po treści komentarza', async () => {
    const farmer = await tmpUser('farmer');
    const a1 = await tmpUser('customer');
    const a2 = await tmpUser('customer');
    const admin = await seedAdminId();
    await mkReview(farmer, a1, 'up', 'XYZZYwidoczna');
    const hiddenId = await mkReview(farmer, a2, 'down', 'XYZZYukryta');
    await pool.execute(`UPDATE reviews SET moderated_by = ? WHERE id = ?`, [admin, hiddenId]);

    const all = await list_all_reviews('all', 'XYZZY', null);
    expect(all.items.length).toBe(2);

    const hidden = await list_all_reviews('hidden', 'XYZZY', null);
    expect(hidden.items.length).toBe(1);
    expect(hidden.items.every((r) => r.isModerated)).toBe(true);

    const visible = await list_all_reviews('visible', 'XYZZY', null);
    expect(visible.items.length).toBe(1);
    expect(visible.items.every((r) => !r.isModerated)).toBe(true);
  });
});
```

- [ ] **Step 2: Uruchom test — FAIL**

Run: `cd backend && npx vitest run src/query/admin_moderation/__test/list_all_reviews.test.ts`
Expected: FAIL — moduł nie istnieje.

- [ ] **Step 3: Utwórz `list_all_reviews.ts`**

```ts
import { pool } from '../../db/pool.js';
import {
  REVIEW_SELECT,
  reviewCursorWhere,
  buildReviewPage,
  type ReviewDbRow,
  type ReviewRow,
} from '../reviews/review_select.js';
import { clampLimit } from '../reservations/reservation_select.js';
import type { Cursor, Page } from '../../lib/cursor.js';

export type ReviewVisibilityFilter = 'all' | 'visible' | 'hidden';

/**
 * Lista wszystkich opinii dla panelu admina (moderacja). Filtr widoczności
 * (all/visible/hidden) + szukajka po nazwie autora, nazwie rolnika lub treści
 * komentarza. Paginacja kursorowa (sort: updated_at DESC, id DESC) jak w pozostałych listach opinii.
 */
export const list_all_reviews = async (
  visibility: ReviewVisibilityFilter,
  q: string | undefined,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<ReviewRow>> => {
  const lim = clampLimit(limit);
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};

  if (visibility === 'visible') clauses.push('rv.moderated_by IS NULL');
  else if (visibility === 'hidden') clauses.push('rv.moderated_by IS NOT NULL');

  const term = q?.trim();
  if (term) {
    // Escapujemy wildcardy LIKE (`%`, `_`, `\`) jak w list_users/list_all_offers.
    params.q = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    clauses.push(
      "(a.display_name LIKE :q ESCAPE '\\\\' " +
        "OR COALESCE(NULLIF(f.farm_name, ''), f.display_name) LIKE :q ESCAPE '\\\\' " +
        "OR rv.comment LIKE :q ESCAPE '\\\\')",
    );
  }

  const whereBase = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
  const cur = reviewCursorWhere(cursor);
  // reviewCursorWhere zwraca fragment zaczynający się od ' AND …' — przy braku WHERE zamieniamy pierwsze AND na WHERE.
  const curSql = whereBase ? cur.sql : cur.sql.replace(/^ AND/, ' WHERE');

  const [rows] = await pool.execute<ReviewDbRow[]>(
    `${REVIEW_SELECT}${whereBase}${curSql}
      ORDER BY rv.updated_at DESC, rv.id DESC
      LIMIT ${lim + 1}`,
    { ...params, ...cur.params } as Record<string, string | number | boolean | Date | null>,
  );

  return buildReviewPage(rows, lim);
};
```

- [ ] **Step 4: Uruchom test — PASS**

Run: `cd backend && npx vitest run src/query/admin_moderation/__test/list_all_reviews.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/admin_moderation/list_all_reviews.ts backend/src/query/admin_moderation/__test/list_all_reviews.test.ts
git commit -m "feat(admin-mod): list_all_reviews (filtr widoczności + szukajka + kursor)"
```

---

### Task 5: `moderate_review` — ukryj / przywróć

**Files:**
- Create: `backend/src/query/admin_moderation/moderate_review.ts`
- Test: `backend/src/query/admin_moderation/__test/moderate_review.test.ts`

**Interfaces:**
- Consumes: `AdminEditCtx` z `admin_moderation/admin_update_offer.js` (`{ adminId, userEmail, ip?, userAgent? }`); `recomputeReputation` z `reviews/recompute_reputation.js`; `writeAudit`; `ok`/`fail`/`ApiEnvelope`.
- Produces:
  - `moderate_hide_review(reviewId, ctx): Promise<ApiEnvelope<{ id: number; authorId: number | null; farmName: string } | null>>` — ustawia `moderated_by = adminId`, recompute, audit `moderate_hide`/`review`. Zwraca `authorId` (do powiadomienia) i `farmName` (nazwa rolnika do treści).
  - `moderate_restore_review(reviewId, ctx): Promise<ApiEnvelope<{ id: number } | null>>` — czyści `moderated_by`, recompute, audit `moderate_restore`/`review`.

- [ ] **Step 1: Napisz failujący test**

`backend/src/query/admin_moderation/__test/moderate_review.test.ts` (na górze wklej wspólny prolog):

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { moderate_hide_review, moderate_restore_review } from '../moderate_review';
// + wspólny prolog (pool, tmpUser, mkReview, seedAdminId, cleanup)

describe('moderate_review', () => {
  afterEach(cleanup);

  it('hide ustawia moderated_by, zeruje licznik i zwraca authorId+farmName; restore przywraca', async () => {
    const farmer = await tmpUser('farmer');
    const author = await tmpUser('customer');
    const admin = await seedAdminId();
    const id = await mkReview(farmer, author, 'up', 'b1:x');
    // licznik startowy: opinia widoczna → 1 (recompute przy hide/restore)

    const hide = await moderate_hide_review(id, { adminId: admin, userEmail: null });
    expect(hide.error).toBe(false);
    expect(hide.data?.authorId).toBe(author);
    expect(typeof hide.data?.farmName).toBe('string');
    const [[h]] = (await pool.query(`SELECT moderated_by FROM reviews WHERE id=?`, [id])) as [{ moderated_by: number | null }[], unknown];
    expect(h.moderated_by).toBe(admin);
    const [[u1]] = (await pool.query(`SELECT thumbs_up FROM users WHERE id=?`, [farmer])) as [{ thumbs_up: number }[], unknown];
    expect(u1.thumbs_up).toBe(0); // ukryta nie liczy się

    const restore = await moderate_restore_review(id, { adminId: admin, userEmail: null });
    expect(restore.error).toBe(false);
    const [[r]] = (await pool.query(`SELECT moderated_by FROM reviews WHERE id=?`, [id])) as [{ moderated_by: number | null }[], unknown];
    expect(r.moderated_by).toBeNull();
    const [[u2]] = (await pool.query(`SELECT thumbs_up FROM users WHERE id=?`, [farmer])) as [{ thumbs_up: number }[], unknown];
    expect(u2.thumbs_up).toBe(1); // przywrócona znów liczy się
  });
});
```

- [ ] **Step 2: Uruchom test — FAIL**

Run: `cd backend && npx vitest run src/query/admin_moderation/__test/moderate_review.test.ts`
Expected: FAIL — moduł nie istnieje.

- [ ] **Step 3: Utwórz `moderate_review.ts`**

```ts
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { recomputeReputation } from '../reviews/recompute_reputation.js';
import type { AdminEditCtx } from './admin_update_offer.js';

interface ReviewMeta extends RowDataPacket {
  farmer_id: number;
  author_id: number | null;
  farmName: string;
}

const reviewMeta = async (reviewId: number): Promise<{ farmerId: number; authorId: number | null; farmName: string } | null> => {
  const [rows] = await pool.execute<ReviewMeta[]>(
    `SELECT rv.farmer_id, rv.author_id,
            COALESCE(NULLIF(f.farm_name, ''), f.display_name) AS farmName
       FROM reviews rv JOIN users f ON f.id = rv.farmer_id
      WHERE rv.id = :reviewId LIMIT 1`,
    { reviewId },
  );
  const r = rows[0];
  return r ? { farmerId: r.farmer_id, authorId: r.author_id, farmName: r.farmName } : null;
};

/** Ukrywa opinię moderacyjnie: moderated_by = admin, recompute liczników (wyklucza ukryte). Zwraca authorId+farmName do powiadomienia. */
export const moderate_hide_review = async (
  reviewId: number, ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number; authorId: number | null; farmName: string } | null>> => {
  const meta = await reviewMeta(reviewId);
  if (!meta) return fail('api.reviews.notFound');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(`SELECT id FROM users WHERE id = :f FOR UPDATE`, { f: meta.farmerId });
    await conn.execute<ResultSetHeader>(
      `UPDATE reviews SET moderated_by = :adminId WHERE id = :reviewId`,
      { adminId: ctx.adminId, reviewId },
    );
    await recomputeReputation(conn, meta.farmerId);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }

  try {
    await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_hide',
      entityType: 'review', entityId: reviewId, ip: ctx.ip, userAgent: ctx.userAgent });
  } catch (e) {
    logger.error('Audyt moderate_hide_review nieudany', { err: e, reviewId });
  }
  return ok('api.moderation.hidden', { id: reviewId, authorId: meta.authorId, farmName: meta.farmName });
};

/** Przywraca opinię: czyści moderated_by, recompute liczników. */
export const moderate_restore_review = async (
  reviewId: number, ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  const meta = await reviewMeta(reviewId);
  if (!meta) return fail('api.reviews.notFound');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(`SELECT id FROM users WHERE id = :f FOR UPDATE`, { f: meta.farmerId });
    await conn.execute<ResultSetHeader>(
      `UPDATE reviews SET moderated_by = NULL WHERE id = :reviewId`,
      { reviewId },
    );
    await recomputeReputation(conn, meta.farmerId);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }

  try {
    await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_restore',
      entityType: 'review', entityId: reviewId, ip: ctx.ip, userAgent: ctx.userAgent });
  } catch (e) {
    logger.error('Audyt moderate_restore_review nieudany', { err: e, reviewId });
  }
  return ok('api.moderation.restored', { id: reviewId });
};
```

> **Klucze komunikatów (backend zwraca KLUCZ, front tłumaczy):** `api.moderation.hidden` / `api.moderation.restored` / `api.moderation.deleted` to te same klucze, których używa C. **UWAGA:** w `frontend/src/core/locale/locale.ts` NIE MA jeszcze bloku `api.moderation` (latentny błąd C — toasty pokazują surowy klucz, bo i18next zwraca klucz przy braku tłumaczenia). Tłumaczenia tych kluczy oraz `api.reviews.notFound` dodajemy w Task 12, Step 1 (naprawia to przy okazji C). Tu po prostu zwracaj te klucze.

- [ ] **Step 4: Uruchom test — PASS**

Run: `cd backend && npx vitest run src/query/admin_moderation/__test/moderate_review.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/admin_moderation/moderate_review.ts backend/src/query/admin_moderation/__test/moderate_review.test.ts
git commit -m "feat(admin-mod): moderate_hide_review / moderate_restore_review (półlock + recompute)"
```

---

### Task 6: `admin_delete_reviews` — twarde usunięcie (pojedyncze + masowe)

**Files:**
- Create: `backend/src/query/admin_moderation/admin_delete_reviews.ts`
- Test: `backend/src/query/admin_moderation/__test/admin_delete_reviews.test.ts`

**Interfaces:**
- Consumes: `AdminEditCtx`; `recomputeReputation`; `writeAudit`; `ok`/`fail`/`ApiEnvelope`.
- Produces: `admin_delete_reviews(ids: number[], ctx: AdminEditCtx): Promise<ApiEnvelope<{ deleted: number } | null>>` — usuwa opinie o podanych id, recompute liczników dla KAŻDEGO dotkniętego rolnika, audit `hard_delete`/`review` per opinię. Brak powiadomień (cicho).

- [ ] **Step 1: Napisz failujący test**

`backend/src/query/admin_moderation/__test/admin_delete_reviews.test.ts` (na górze wklej wspólny prolog):

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { admin_delete_reviews } from '../admin_delete_reviews';
// + wspólny prolog (pool, tmpUser, mkReview, seedAdminId, cleanup)

describe('admin_delete_reviews', () => {
  afterEach(cleanup);

  it('usuwa masowo opinie u dwóch rolników i przelicza ich liczniki', async () => {
    const f1 = await tmpUser('farmer');
    const f2 = await tmpUser('farmer');
    const a1 = await tmpUser('customer');
    const a2 = await tmpUser('customer');
    const admin = await seedAdminId();
    const id1 = await mkReview(f1, a1, 'up', 'b1:s1');
    const id2 = await mkReview(f2, a2, 'up', 'b1:s2');
    // ustawiamy liczniki na 1, by sprawdzić, że recompute po usunięciu zeruje
    await pool.execute(`UPDATE users SET thumbs_up = 1 WHERE id IN (?, ?)`, [f1, f2]);

    const env = await admin_delete_reviews([id1, id2], { adminId: admin, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.deleted).toBe(2);

    const [rows] = (await pool.query(`SELECT id FROM reviews WHERE id IN (?, ?)`, [id1, id2])) as [unknown[], unknown];
    expect(rows.length).toBe(0);
    const [u] = (await pool.query(`SELECT thumbs_up FROM users WHERE id IN (?, ?)`, [f1, f2])) as [{ thumbs_up: number }[], unknown];
    expect((u as { thumbs_up: number }[]).every((x) => x.thumbs_up === 0)).toBe(true);
  });

  it('pusta lista id zwraca błąd walidacji', async () => {
    const env = await admin_delete_reviews([], { adminId: 1, userEmail: null });
    expect(env.error).toBe(true);
  });
});
```

- [ ] **Step 2: Uruchom test — FAIL**

Run: `cd backend && npx vitest run src/query/admin_moderation/__test/admin_delete_reviews.test.ts`
Expected: FAIL — moduł nie istnieje.

- [ ] **Step 3: Utwórz `admin_delete_reviews.ts`**

```ts
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { recomputeReputation } from '../reviews/recompute_reputation.js';
import type { AdminEditCtx } from './admin_update_offer.js';

/**
 * Twarde usunięcie opinii (pojedyncze lub masowe). Usuwa wiersze o podanych id,
 * przelicza liczniki reputacji dla KAŻDEGO dotkniętego rolnika i pisze audyt
 * `hard_delete`/`review` per usuniętą opinię. Cicho — bez powiadomień (czyszczenie spamu).
 */
export const admin_delete_reviews = async (
  ids: number[], ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ deleted: number } | null>> => {
  if (ids.length === 0) return fail('api.validation.failed');

  const placeholders = ids.map((_, i) => `:id${i}`).join(', ');
  const idParams = Object.fromEntries(ids.map((id, i) => [`id${i}`, id]));

  const conn = await pool.getConnection();
  let deleted = 0;
  try {
    await conn.beginTransaction();
    // Dotknięci rolnicy (do recompute po usunięciu).
    const [fr] = await conn.execute<RowDataPacket[]>(
      `SELECT DISTINCT farmer_id FROM reviews WHERE id IN (${placeholders})`, idParams,
    );
    const farmerIds = (fr as { farmer_id: number }[]).map((r) => r.farmer_id);

    // Blokujemy wiersze rolników (serializacja liczników), posortowane dla determinizmu.
    for (const f of [...farmerIds].sort((a, b) => a - b)) {
      await conn.execute(`SELECT id FROM users WHERE id = :f FOR UPDATE`, { f });
    }

    const [res] = await conn.execute<ResultSetHeader>(
      `DELETE FROM reviews WHERE id IN (${placeholders})`, idParams,
    );
    deleted = res.affectedRows;

    for (const f of farmerIds) await recomputeReputation(conn, f);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }

  for (const id of ids) {
    try {
      await writeAudit({ userId: ctx.adminId, userEmail: ctx.userEmail, action: 'hard_delete',
        entityType: 'review', entityId: id, ip: ctx.ip, userAgent: ctx.userAgent });
    } catch (e) {
      logger.error('Audyt hard_delete review nieudany', { err: e, id });
    }
  }
  return ok('api.moderation.deleted', { deleted });
};
```

> Klucz `api.moderation.deleted` — użyj istniejącego z C jeśli jest; w przeciwnym razie dodaj obok pozostałych `api.moderation.*`.

- [ ] **Step 4: Uruchom test — PASS**

Run: `cd backend && npx vitest run src/query/admin_moderation/__test/admin_delete_reviews.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/admin_moderation/admin_delete_reviews.ts backend/src/query/admin_moderation/__test/admin_delete_reviews.test.ts
git commit -m "feat(admin-mod): admin_delete_reviews (twarde usunięcie pojedyncze + masowe, recompute per rolnik)"
```

---

### Task 7: Treść powiadomienia o ukryciu opinii (`buildReviewHideNotice`)

**Files:**
- Modify: `backend/src/query/admin_moderation/moderation_notice.ts`
- Test: `backend/src/query/admin_moderation/__test/moderation_notice.review.test.ts`

**Interfaces:**
- Produces: `buildReviewHideNotice(farmName: string, reason?: string | null): string` — treść powiadomienia do autora ukrytej opinii, zawiera nazwę rolnika i (opcjonalnie) powód w nowej linii.

- [ ] **Step 1: Napisz failujący test**

`backend/src/query/admin_moderation/__test/moderation_notice.review.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { buildReviewHideNotice } from '../moderation_notice.js';

describe('buildReviewHideNotice', () => {
  it('zawiera nazwę rolnika', () => {
    const msg = buildReviewHideNotice('Gospodarstwo Zielona Dolina');
    expect(msg).toContain('Gospodarstwo Zielona Dolina');
    expect(msg).toContain('administracja');
  });
  it('dokleja powód w nowej linii', () => {
    const msg = buildReviewHideNotice('Gospodarstwo X', 'wulgaryzmy');
    expect(msg).toContain('\nPowód: wulgaryzmy');
  });
  it('pomija powód gdy pusty', () => {
    expect(buildReviewHideNotice('Gospodarstwo X', '   ')).not.toContain('Powód:');
  });
});
```

- [ ] **Step 2: Uruchom test — FAIL**

Run: `cd backend && npx vitest run src/query/admin_moderation/__test/moderation_notice.review.test.ts`
Expected: FAIL — `buildReviewHideNotice` nie istnieje.

- [ ] **Step 3: Dodaj builder w `moderation_notice.ts`**

Na końcu `backend/src/query/admin_moderation/moderation_notice.ts` dodaj:

```ts
/** Treść powiadomienia do autora ukrytej opinii. Zawiera nazwę rolnika, którego opinia dotyczy. */
export const buildReviewHideNotice = (farmName: string, reason?: string | null): string => {
  const base =
    `Twoja opinia o gospodarstwie „${farmName}" została ukryta przez administrację. ` +
    `Popraw treść — o przywróceniu decyduje administracja.`;
  return reason && reason.trim() ? `${base}\nPowód: ${reason.trim()}` : base;
};
```

- [ ] **Step 4: Uruchom test — PASS**

Run: `cd backend && npx vitest run src/query/admin_moderation/__test/moderation_notice.review.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/admin_moderation/moderation_notice.ts backend/src/query/admin_moderation/__test/moderation_notice.review.test.ts
git commit -m "feat(admin-mod): buildReviewHideNotice (powiadomienie autora z nazwą rolnika)"
```

---

### Task 8: Trasy `/api/admin/reviews/*`

**Files:**
- Modify: `backend/src/routes/admin_api.ts` (importy + 4 trasy)
- Modify: `backend/src/config/schemas.ts` (schema body usuwania)
- Test: `backend/src/config/__test/delete-reviews-schema.test.ts`

> **Brak testów tras:** repo nie ma supertest/testów `app` — trasy moderacji w C też są bez testów. Logika jest pokryta na poziomie query (Tasks 4–6) + testem schematu walidacji tutaj; poprawność powiązania (guard 403, powiadomienie autora przy hide) weryfikujemy `tsc`/buildem oraz ręcznie w przeglądarce (sekcja „Weryfikacja końcowa").

**Interfaces:**
- Consumes: `list_all_reviews`, `ReviewVisibilityFilter`; `moderate_hide_review`, `moderate_restore_review`; `admin_delete_reviews`; `buildReviewHideNotice`; istniejące `notifyOwner`, `parseId`, `decodeCursor`, `adminOnly`, `validationFields`, `fail`.
- Produces: trasy:
  - `GET /api/admin/reviews?visibility=&q=&cursor=&limit=` → `Page<ReviewRow>`
  - `POST /api/admin/reviews/:id/hide` (body `{ reason?: string }`) → envelope + powiadomienie autora (gdy `authorId` niepuste)
  - `POST /api/admin/reviews/:id/restore` → envelope (bez powiadomienia)
  - `POST /api/admin/reviews/delete` (body `{ ids: number[] }`) → envelope `{ deleted }` (bez powiadomienia)

- [ ] **Step 1: Napisz failujący test schematu walidacji**

`backend/src/config/__test/delete-reviews-schema.test.ts` (wzór: pozostałe testy w `src/config/__test/`):

```ts
import { describe, it, expect } from 'vitest';
import { deleteReviewsSchema } from '../schemas';

describe('deleteReviewsSchema', () => {
  it('akceptuje listę dodatnich id', () => {
    expect(deleteReviewsSchema.safeParse({ ids: [1, 2, 3] }).success).toBe(true);
  });
  it('odrzuca pustą listę', () => {
    expect(deleteReviewsSchema.safeParse({ ids: [] }).success).toBe(false);
  });
  it('odrzuca id niedodatnie / nie-liczbowe', () => {
    expect(deleteReviewsSchema.safeParse({ ids: [0] }).success).toBe(false);
    expect(deleteReviewsSchema.safeParse({ ids: ['a'] }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom test — FAIL**

Run: `cd backend && npx vitest run src/config/__test/delete-reviews-schema.test.ts`
Expected: FAIL — `deleteReviewsSchema` nie istnieje (błąd importu).

- [ ] **Step 3: Dodaj schema walidacji `ids` i uruchom test — PASS**

W `backend/src/config/schemas.ts` dodaj (obok innych schematów, użyj tego samego `z`):

```ts
export const deleteReviewsSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(100),
});
```

Run: `cd backend && npx vitest run src/config/__test/delete-reviews-schema.test.ts`
Expected: PASS.

- [ ] **Step 4: Dodaj importy w `admin_api.ts`**

Po istniejących importach `admin_moderation/*`:

```ts
import { list_all_reviews, type ReviewVisibilityFilter } from '../query/admin_moderation/list_all_reviews.js';
import { moderate_hide_review, moderate_restore_review } from '../query/admin_moderation/moderate_review.js';
import { admin_delete_reviews } from '../query/admin_moderation/admin_delete_reviews.js';
import { buildReviewHideNotice } from '../query/admin_moderation/moderation_notice.js';
import { deleteReviewsSchema } from '../config/schemas.js';
```

(Jeśli `buildModerationNotice` jest już importowany z `moderation_notice.js`, dołącz `buildReviewHideNotice` do tego samego importu zamiast nowej linii.)

- [ ] **Step 5: Dodaj trasy w `admin_api.ts`**

Po sekcji moderacji wydarzeń (po trasie `DELETE /events/:id`) dodaj:

```ts
// ---------------------------------------------------------------------------
// Moderacja opinii
// ---------------------------------------------------------------------------

const REVIEW_VISIBILITY = new Set<ReviewVisibilityFilter>(['all', 'visible', 'hidden']);

/** GET /api/admin/reviews — lista opinii do moderacji (filtr widoczności + szukajka + kursor). */
adminApi.get('/reviews', ...adminOnly, async (req, res) => {
  try {
    const vRaw = typeof req.query.visibility === 'string' ? req.query.visibility : 'all';
    const visibility = (REVIEW_VISIBILITY.has(vRaw as ReviewVisibilityFilter) ? vRaw : 'all') as ReviewVisibilityFilter;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await list_all_reviews(visibility, q, cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page)); // pusty klucz message — jak GET /offers, /events
  } catch (error) {
    logger.error('Błąd GET /admin/reviews', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/reviews/:id/hide — ukrycie opinii + powiadomienie autora (jeśli istnieje). */
adminApi.post('/reviews/:id/hide', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await moderate_hide_review(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    if (env.data.authorId !== null) {
      await notifyOwner(req, env.data.authorId, buildReviewHideNotice(env.data.farmName, reason));
    }
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/reviews/:id/hide', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/reviews/:id/restore — przywrócenie opinii (bez powiadomienia). */
adminApi.post('/reviews/:id/restore', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const env = await moderate_restore_review(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/reviews/:id/restore', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/reviews/delete — twarde usunięcie opinii (pojedyncze/masowe, bez powiadomienia). */
adminApi.post('/reviews/delete', ...adminOnly, async (req, res) => {
  try {
    const parsed = deleteReviewsSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const env = await admin_delete_reviews(parsed.data.ids, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error) return res.status(400).json(env);
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/reviews/delete', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

> **Uwaga na kolejność tras:** `/reviews/delete` musi być zarejestrowana tak, by nie kolidowała z `/reviews/:id/...`. Ścieżki różnią się segmentem (`delete` vs `:id/hide`), więc Express je rozróżni; kolejność powyżej jest bezpieczna.

- [ ] **Step 6: Pełny build + testy backendu**

Run: `cd backend && npx tsc --noEmit -p . && npx vitest run`
Expected: tsc czysty (trasy poprawnie powiązane z query/typami); wszystkie testy PASS (w tym `delete-reviews-schema` i testy query z Tasks 4–6).

- [ ] **Step 7: Commit**

```bash
git add backend/src/routes/admin_api.ts backend/src/config/schemas.ts backend/src/config/__test/delete-reviews-schema.test.ts
git commit -m "feat(admin-mod): trasy /api/admin/reviews (lista, hide, restore, delete masowe)"
```

---

### Task 9: Frontend — typy + `api/moderation.ts` (opinie)

**Files:**
- Modify: `frontend/src/types/models.ts` (interface `Review` + nowy `ModerationReview`)
- Modify: `frontend/src/api/moderation.ts` (4 funkcje opinii)

**Interfaces:**
- Produces: `Review.isModerated: boolean`; `interface ModerationReview { id; verdict: 'up'|'down'; comment: string|null; farmerId: number; farmName: string|null; authorId: number|null; authorName: string|null; isModerated: boolean; createdAt: string }`.
- Produces: `listModerationReviews(visibility, q, cursor?)`, `hideReview(id, reason?)`, `restoreReview(id)`, `adminDeleteReviews(ids: number[])`.

- [ ] **Step 1: Dodaj `isModerated` do `Review` i typ `ModerationReview`**

W `frontend/src/types/models.ts`, w `interface Review` dodaj po `createdAt`:

```ts
  isModerated: boolean; // true = opinia ukryta przez admina (moderated_by IS NOT NULL)
```

Oraz nowy interfejs (obok `ModerationOffer`/`ModerationEvent`):

```ts
/** Opinia w widoku moderacji panelu admina. */
export interface ModerationReview {
  id: number;
  verdict: ReviewVerdict;
  comment: string | null;
  farmerId: number;
  farmName: string | null;
  authorId: number | null;
  authorName: string | null;
  isModerated: boolean;
  createdAt: string;
}
```

(`ReviewVerdict` jest już zdefiniowany — użyj go; jeśli nazwa inna, dopasuj.)

- [ ] **Step 2: Dodaj funkcje API**

W `frontend/src/api/moderation.ts` **dołącz `ModerationReview` do istniejącego importu** z `../types/models` (nie dodawaj drugiej linii importu — eslint `no-duplicate-imports`):

```ts
// było: import type { ModerationEvent, ModerationOffer, OfferDetail, OfferInput, Page } from '../types/models';
import type { ModerationEvent, ModerationOffer, ModerationReview, OfferDetail, OfferInput, Page } from '../types/models';
```

Następnie dodaj funkcje:

```ts
/** Buduje query-string `?visibility=&q=&cursor=` dla opinii (pomija puste i visibility='all'). */
const reviewsQuery = (visibility: string, q: string, cursor?: string): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (visibility !== 'all') p.set('visibility', visibility);
  if (q.trim()) p.set('q', q.trim());
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Lista opinii do moderacji (panel admina), stronicowana kursorowo. */
export const listModerationReviews = (visibility: string, q: string, cursor?: string) =>
  apiGet<Page<ModerationReview>>(`/api/admin/reviews${reviewsQuery(visibility, q, cursor)}`);

/** Ukrycie opinii przez admina (POST /api/admin/reviews/:id/hide). */
export const hideReview = (id: number, reason?: string) =>
  apiPost<{ id: number }>(`/api/admin/reviews/${id}/hide`, { reason });

/** Przywrócenie ukrytej opinii (POST /api/admin/reviews/:id/restore). */
export const restoreReview = (id: number) =>
  apiPost<{ id: number }>(`/api/admin/reviews/${id}/restore`, {});

/** Twarde usunięcie opinii — pojedyncze lub masowe (POST /api/admin/reviews/delete). */
export const adminDeleteReviews = (ids: number[]) =>
  apiPost<{ deleted: number }>(`/api/admin/reviews/delete`, { ids });
```

- [ ] **Step 3: Weryfikacja typów frontu**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów typów.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/types/models.ts frontend/src/api/moderation.ts
git commit -m "feat(admin-mod): typy ModerationReview + Review.isModerated + api opinii"
```

---

### Task 10: Frontend — `useModerationReviews` (lista + filtr + szukajka + zaznaczanie masowe)

**Files:**
- Create: `frontend/src/pages/Admin/moderation/useModerationReviews.ts`
- Test: `frontend/src/pages/Admin/moderation/__test/useModerationReviews.test.ts`

**Interfaces:**
- Consumes: `listModerationReviews`; `usePaginatedList`; `useDebouncedValue`; `ModerationReview`.
- Produces: hook zwracający `{ items, loading, loadingMore, hasMore, loadMore, visibility, setVisibility, query, setQuery, reload, selected: Set<number>, toggle(id), selectAllOnPage(), clearSelection() }`.

- [ ] **Step 1: Napisz failujący test logiki zaznaczania**

`frontend/src/pages/Admin/moderation/__test/useModerationReviews.test.ts`:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useModerationReviews } from '../useModerationReviews';

vi.mock('../../../../api/moderation', () => ({
  listModerationReviews: vi.fn().mockResolvedValue({ items: [{ id: 1 }, { id: 2 }, { id: 3 }], nextCursor: null }),
}));

describe('useModerationReviews — zaznaczanie', () => {
  it('toggle dodaje i usuwa, clearSelection czyści', async () => {
    const { result } = renderHook(() => useModerationReviews());
    act(() => result.current.toggle(1));
    expect(result.current.selected.has(1)).toBe(true);
    act(() => result.current.toggle(1));
    expect(result.current.selected.has(1)).toBe(false);
    act(() => { result.current.toggle(1); result.current.toggle(2); });
    act(() => result.current.clearSelection());
    expect(result.current.selected.size).toBe(0);
  });
});
```

> Dopasuj ścieżkę mocka i ewentualny `matchMedia` stub do tego, co robią istniejące testy frontu (`frontend` ma setup z `matchMedia`). Podejrzyj istniejący test hooka moderacji, jeśli jest.

- [ ] **Step 2: Uruchom test — FAIL**

Run: `cd frontend && npx vitest run src/pages/Admin/moderation/__test/useModerationReviews.test.ts`
Expected: FAIL — hook nie istnieje.

- [ ] **Step 3: Utwórz `useModerationReviews.ts`**

```ts
import { useCallback, useState } from 'react';
import { useDebouncedValue } from '@mantine/hooks';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import type { ModerationReview } from '../../../types/models';
import { listModerationReviews } from '../../../api/moderation';

/**
 * Logika listy opinii moderacji: paginacja + filtr widoczności + szukajka (debounce 300ms)
 * + zaznaczanie masowe (Set id). Odświeżanie po akcji przez `reloadKey` w deps `fetchPage`.
 */
export const useModerationReviews = () => {
  const [visibility, setVisibility] = useState('all');
  const [query, setQuery] = useState('');
  const [debouncedQuery] = useDebouncedValue(query, 300);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const fetchPage = useCallback(
    (cursor?: string) => listModerationReviews(visibility, debouncedQuery, cursor),
    // reloadKey celowo w deps — nowa referencja wyzwala przeładowanie pierwszej strony
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibility, debouncedQuery, reloadKey],
  );

  const list = usePaginatedList<ModerationReview>(fetchPage, { showLoaderOnReload: true });

  const toggle = useCallback((id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const selectAllOnPage = useCallback(() => {
    setSelected(new Set(list.items.map((r) => r.id)));
  }, [list.items]);

  const clearSelection = useCallback(() => setSelected(new Set()), []);

  return {
    items: list.items,
    loading: list.loading,
    loadingMore: list.loadingMore,
    hasMore: list.hasMore,
    loadMore: list.loadMore,
    visibility,
    setVisibility,
    query,
    setQuery,
    reload: () => { setReloadKey((k) => k + 1); setSelected(new Set()); },
    selected,
    toggle,
    selectAllOnPage,
    clearSelection,
  };
};
```

- [ ] **Step 4: Uruchom test — PASS**

Run: `cd frontend && npx vitest run src/pages/Admin/moderation/__test/useModerationReviews.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/Admin/moderation/useModerationReviews.ts frontend/src/pages/Admin/moderation/__test/useModerationReviews.test.ts
git commit -m "feat(admin-mod): useModerationReviews (lista + filtr + szukajka + zaznaczanie masowe)"
```

---

### Task 11: Frontend — `useModerationReviewActions` (hide / restore / usuń pojedynczo i masowo)

**Files:**
- Create: `frontend/src/pages/Admin/moderation/useModerationReviewActions.ts`

**Interfaces:**
- Consumes: `hideReview`, `restoreReview`, `adminDeleteReviews`; `notifications`; `useTk`; `ApiError`.
- Produces: hook `useModerationReviewActions(reload, clearSelection)` zwracający `{ busyId, busyBulk, hide(id, reason?), restore(id), remove(id), removeMany(ids) }`.

- [ ] **Step 1: Utwórz hook (wzór `useModerationActions`)**

```ts
import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import { hideReview, restoreReview, adminDeleteReviews } from '../../../api/moderation';

/**
 * Akcje moderacji opinii: hide/restore/usuń (pojedynczo) + usuń masowo. Notyfikacje +
 * przeładowanie listy po sukcesie. Wzór identyczny z useModerationActions (koperta ApiEnvelope).
 */
export const useModerationReviewActions = (reload: () => void, clearSelection: () => void) => {
  const { tk } = useTk();
  const [busyId, setBusyId] = useState<number | null>(null);
  const [busyBulk, setBusyBulk] = useState(false);

  const run = useCallback(
    async (fn: () => Promise<unknown>, onDone: () => void) => {
      try {
        const result = await fn();
        const msg = (result as { message?: string } | null)?.message;
        notifications.show({ color: 'green', message: tk(msg ?? 'api.server.error') });
        reload();
      } catch (e) {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      } finally {
        onDone();
      }
    },
    [reload, tk],
  );

  const single = useCallback(
    (id: number, fn: () => Promise<unknown>) => {
      setBusyId(id);
      return run(fn, () => setBusyId(null));
    },
    [run],
  );

  return {
    busyId,
    busyBulk,
    hide: (id: number, reason?: string) => single(id, () => hideReview(id, reason)),
    restore: (id: number) => single(id, () => restoreReview(id)),
    remove: (id: number) => single(id, () => adminDeleteReviews([id])),
    removeMany: (ids: number[]) => {
      setBusyBulk(true);
      return run(() => adminDeleteReviews(ids), () => { setBusyBulk(false); clearSelection(); });
    },
  };
};
```

- [ ] **Step 2: Weryfikacja typów**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/pages/Admin/moderation/useModerationReviewActions.ts
git commit -m "feat(admin-mod): useModerationReviewActions (hide/restore/usuń + usuń masowo)"
```

---

### Task 12: Frontend — `ModerationReviewRow` + zakładka „Opinie" + masowe usuwanie + i18n

**Files:**
- Create: `frontend/src/pages/Admin/moderation/ModerationReviewRow.tsx`
- Modify: `frontend/src/pages/Admin/moderation/AdminModerationPage.tsx` (nowa zakładka)
- Modify: `frontend/src/core/locale/locale.ts` (klucze `admin.moderation.reviews.*`)
- Test: `frontend/src/pages/Admin/moderation/__test/ModerationReviewRow.test.tsx`

**Interfaces:**
- Consumes: `ModerationReview`; `ModerationActionModal` + `ModerationItem`.
- Produces: `ModerationReviewRow` z checkboxem zaznaczenia, werdyktem, komentarzem, autorem, rolnikiem, datą, stanem i akcjami `onHide`/`onRestore`/`onRemove`; `checked`, `onToggle`.

- [ ] **Step 1: Dodaj klucze i18n**

W `frontend/src/core/locale/locale.ts`, w obiekcie pod `admin.moderation`, dodaj sekcję `reviews` i zakładkę. Klucze (wartości po polsku):

```ts
        tabs: { offers: 'Oferty', events: 'Wydarzenia', reviews: 'Opinie' },
        reviews: {
          visibility: { all: 'Wszystkie', visible: 'Widoczne', hidden: 'Ukryte' },
          search: 'Szukaj: autor, rolnik lub treść',
          empty: 'Brak opinii.',
          state: { visible: 'Widoczna', hidden: 'Ukryta' },
          noComment: '— brak komentarza —',
          actions: { hide: 'Ukryj', restore: 'Przywróć', remove: 'Usuń' },
          selectAll: 'Zaznacz wszystkie na stronie',
          bulkDelete: 'Usuń zaznaczone ({{count}})',
          bulkConfirm: {
            title: 'Usunąć zaznaczone opinie?',
            body: 'Usuniesz {{count}} opinii(e) na stałe (kciuk + komentarz). Tej operacji nie można cofnąć.',
            confirm: 'Usuń zaznaczone',
          },
        },
```

> Zmodyfikuj istniejący klucz `tabs` (dodaj `reviews`) — nie duplikuj go. Sprawdź dokładną ścieżkę zagnieżdżenia w pliku.

Dodatkowo, w bloku **`api`** (zaczyna się ok. linii 849), dodaj **brakujący** pod-blok `moderation` (klucze zwracane przez backend C i B1 — dziś nieprzetłumaczone) oraz `notFound` do istniejącego `api.reviews`:

```ts
    // w obiekcie `api:` — nowy pod-blok (naprawia też toasty modułu C):
    moderation: {
      hidden: 'Treść ukryta.',
      restored: 'Treść przywrócona.',
      deleted: 'Treść usunięta.',
    },
    // do istniejącego api.reviews { created, updated, notEligible, selfReview } dodaj:
    reviews: {
      // … istniejące klucze …
      notFound: 'Nie znaleziono opinii.',
    },
```

> `api.reviews` już istnieje — NIE twórz drugiego; dopisz tylko `notFound` do istniejącego obiektu. `api.moderation` to nowy pod-blok w `api`.

- [ ] **Step 2: Napisz failujący test wiersza**

`frontend/src/pages/Admin/moderation/__test/ModerationReviewRow.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { ModerationReviewRow } from '../ModerationReviewRow';
import type { ModerationReview } from '../../../../types/models';

const review: ModerationReview = {
  id: 7, verdict: 'down', comment: 'paskudny komentarz', farmerId: 2, farmName: 'Gospodarstwo X',
  authorId: 3, authorName: 'Jan', isModerated: false, createdAt: new Date().toISOString(),
};

const renderRow = (props: Partial<React.ComponentProps<typeof ModerationReviewRow>> = {}) =>
  render(
    <MantineProvider>
      <ModerationReviewRow review={review} checked={false} busy={false} isLast
        onToggle={() => {}} onHide={() => {}} onRestore={() => {}} onRemove={() => {}} {...props} />
    </MantineProvider>,
  );

describe('ModerationReviewRow', () => {
  it('pokazuje komentarz i checkbox wywołuje onToggle', () => {
    const onToggle = vi.fn();
    renderRow({ onToggle });
    expect(screen.getByText('paskudny komentarz')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(onToggle).toHaveBeenCalledWith(7);
  });
});
```

- [ ] **Step 3: Uruchom test — FAIL**

Run: `cd frontend && npx vitest run src/pages/Admin/moderation/__test/ModerationReviewRow.test.tsx`
Expected: FAIL — komponent nie istnieje.

- [ ] **Step 4: Utwórz `ModerationReviewRow.tsx`**

```tsx
import { Badge, Box, Button, Checkbox, Group, Stack, Text, ThemeIcon } from '@mantine/core';
import { ThumbsDown, ThumbsUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ModerationReview } from '../../../types/models';
import { formatDate } from '../../../core/format/datetime';

interface Props {
  review: ModerationReview;
  checked: boolean;
  busy: boolean;
  isLast: boolean;
  onToggle: (id: number) => void;
  onHide: () => void;
  onRestore: () => void;
  onRemove: () => void;
}

/** Wiersz opinii w panelu moderacji: checkbox + werdykt + komentarz + autor/rolnik + akcje. */
export const ModerationReviewRow = ({ review, checked, busy, isLast, onToggle, onHide, onRestore, onRemove }: Props) => {
  const { t } = useTranslation();
  const up = review.verdict === 'up';

  return (
    <Box p="md" style={{ borderBottom: isLast ? undefined : '1px solid var(--mantine-color-gray-2)' }}>
      <Group align="flex-start" wrap="nowrap" gap="md">
        <Checkbox checked={checked} onChange={() => onToggle(review.id)} aria-label={`select-${review.id}`} mt={4} />
        <ThemeIcon size={36} radius="xl" variant="light" color={up ? 'forest' : 'tomato'}>
          {up ? <ThumbsUp size={18} /> : <ThumbsDown size={18} />}
        </ThemeIcon>
        <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
          <Group justify="space-between" wrap="nowrap">
            <Text fw={600} c="forest.9" truncate>
              {review.farmName ?? '—'} · {review.authorName ?? '—'}
            </Text>
            <Group gap="xs" wrap="nowrap">
              <Badge color={review.isModerated ? 'tomato' : 'gray'} variant="light">
                {review.isModerated ? t('admin.moderation.reviews.state.hidden') : t('admin.moderation.reviews.state.visible')}
              </Badge>
              <Text fz="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>{formatDate(review.createdAt)}</Text>
            </Group>
          </Group>
          <Text fz="sm" c={review.comment ? undefined : 'dimmed'}>
            {review.comment ?? t('admin.moderation.reviews.noComment')}
          </Text>
          <Group gap="xs" mt={4}>
            {review.isModerated ? (
              <Button size="xs" variant="default" loading={busy} onClick={onRestore}>
                {t('admin.moderation.reviews.actions.restore')}
              </Button>
            ) : (
              <Button size="xs" variant="default" loading={busy} onClick={onHide}>
                {t('admin.moderation.reviews.actions.hide')}
              </Button>
            )}
            <Button size="xs" color="tomato" variant="light" loading={busy} onClick={onRemove}>
              {t('admin.moderation.reviews.actions.remove')}
            </Button>
          </Group>
        </Stack>
      </Group>
    </Box>
  );
};
```

- [ ] **Step 5: Uruchom test — PASS**

Run: `cd frontend && npx vitest run src/pages/Admin/moderation/__test/ModerationReviewRow.test.tsx`
Expected: PASS.

- [ ] **Step 6: Podłącz zakładkę „Opinie" w `AdminModerationPage.tsx`**

Dodaj importy:
```ts
import { ModerationReviewRow } from './ModerationReviewRow';
import { useModerationReviews } from './useModerationReviews';
import { useModerationReviewActions } from './useModerationReviewActions';
import type { ModerationReview } from '../../../types/models';
import { Checkbox } from '@mantine/core';
```

Dodaj stan i hooki (obok ofert/wydarzeń):
```ts
  const [reviewPending, setReviewPending] = useState<{ action: ActionKind; review: ModerationReview } | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const reviews = useModerationReviews();
  const reviewActions = useModerationReviewActions(reviews.reload, reviews.clearSelection);
  const reviewSubmitting = reviewPending !== null && reviewActions.busyId === reviewPending.review.id;
  const reviewInitialLoading = reviews.loading && reviews.items.length === 0;

  const handleReviewConfirm = async (reason: string) => {
    if (!reviewPending) return;
    const { action, review } = reviewPending;
    if (action === 'hide') await reviewActions.hide(review.id, reason);
    else if (action === 'restore') await reviewActions.restore(review.id);
    else await reviewActions.remove(review.id);
    setReviewPending(null);
  };

  const reviewVisibilityData: { value: 'all' | 'visible' | 'hidden'; label: string }[] = [
    { value: 'all', label: t('admin.moderation.reviews.visibility.all') },
    { value: 'visible', label: t('admin.moderation.reviews.visibility.visible') },
    { value: 'hidden', label: t('admin.moderation.reviews.visibility.hidden') },
  ];

  const reviewItem: ModerationItem | null = reviewPending
    ? { id: reviewPending.review.id, title: reviewPending.review.farmName ?? '—', ownerName: reviewPending.review.authorName }
    : null;
```

Dodaj zakładkę w `<Tabs.List>`:
```tsx
          <Tabs.Tab value="reviews">{t('admin.moderation.tabs.reviews')}</Tabs.Tab>
```

Dodaj `Tabs.Panel` (po panelu wydarzeń):
```tsx
        <Tabs.Panel value="reviews" pt="md">
          <Stack gap="md">
            <Flex direction={{ base: 'column', sm: 'row' }} align={{ sm: 'flex-end' }} gap="sm">
              <Select
                value={reviews.visibility}
                onChange={(v) => v && reviews.setVisibility(v)}
                allowDeselect={false}
                disabled={reviewInitialLoading}
                data={reviewVisibilityData}
              />
              <TextInput
                flex={{ sm: 1 }}
                w={{ base: '100%', sm: 'auto' }}
                placeholder={t('admin.moderation.reviews.search')}
                value={reviews.query}
                onChange={(e) => reviews.setQuery(e.currentTarget.value)}
                disabled={reviewInitialLoading}
              />
            </Flex>

            {reviews.items.length > 0 && (
              <Group justify="space-between">
                <Checkbox
                  label={t('admin.moderation.reviews.selectAll')}
                  checked={reviews.selected.size === reviews.items.length}
                  indeterminate={reviews.selected.size > 0 && reviews.selected.size < reviews.items.length}
                  onChange={(e) => (e.currentTarget.checked ? reviews.selectAllOnPage() : reviews.clearSelection())}
                />
                {reviews.selected.size > 0 && (
                  <Button color="tomato" loading={reviewActions.busyBulk} onClick={() => setBulkOpen(true)}>
                    {t('admin.moderation.reviews.bulkDelete', { count: reviews.selected.size })}
                  </Button>
                )}
              </Group>
            )}

            {reviews.loading ? (
              <Center p="xl"><Loader color="forest" /></Center>
            ) : reviews.items.length === 0 ? (
              <Text c="dimmed" ta="center" p="xl">{t('admin.moderation.reviews.empty')}</Text>
            ) : (
              <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
                {reviews.items.map((review, i) => (
                  <ModerationReviewRow
                    key={review.id}
                    review={review}
                    checked={reviews.selected.has(review.id)}
                    busy={reviewActions.busyId === review.id}
                    isLast={i === reviews.items.length - 1}
                    onToggle={reviews.toggle}
                    onHide={() => setReviewPending({ action: 'hide', review })}
                    onRestore={() => setReviewPending({ action: 'restore', review })}
                    onRemove={() => setReviewPending({ action: 'remove', review })}
                  />
                ))}
              </Paper>
            )}

            {reviews.hasMore && (
              <Center>
                <Button variant="default" loading={reviews.loadingMore} onClick={reviews.loadMore}>
                  {t('admin.moderation.loadMore')}
                </Button>
              </Center>
            )}
          </Stack>
        </Tabs.Panel>
```

Dodaj modal pojedynczej akcji opinii (obok modali ofert/wydarzeń):
```tsx
      <ModerationActionModal
        action={reviewPending?.action ?? null}
        item={reviewItem}
        submitting={reviewSubmitting}
        onConfirm={handleReviewConfirm}
        onClose={() => { if (!reviewSubmitting) setReviewPending(null); }}
      />
```

Dodaj modal masowego usuwania (na końcu, przed zamknięciem `</Stack>`):
```tsx
      <Modal
        opened={bulkOpen}
        onClose={() => { if (!reviewActions.busyBulk) setBulkOpen(false); }}
        title={t('admin.moderation.reviews.bulkConfirm.title')}
        centered
        styles={forestModalHeaderStyles}
      >
        <Stack>
          <Text>{t('admin.moderation.reviews.bulkConfirm.body', { count: reviews.selected.size })}</Text>
          <Button
            color="tomato"
            loading={reviewActions.busyBulk}
            onClick={async () => { await reviewActions.removeMany([...reviews.selected]); setBulkOpen(false); }}
          >
            {t('admin.moderation.reviews.bulkConfirm.confirm')}
          </Button>
        </Stack>
      </Modal>
```

Dodaj brakujące importy na górze pliku: `Modal` (z `@mantine/core`) i `forestModalHeaderStyles` (z `../../../components/forestModalStyles`), jeśli jeszcze nie są.

- [ ] **Step 7: Uruchom testy frontu + tsc + eslint**

Run: `cd frontend && npx tsc -b && npx vitest run && npx eslint src/pages/Admin/moderation`
Expected: tsc czysty, testy PASS, eslint bez błędów.

- [ ] **Step 8: Commit**

```bash
git add frontend/src/pages/Admin/moderation/ModerationReviewRow.tsx frontend/src/pages/Admin/moderation/AdminModerationPage.tsx frontend/src/core/locale/locale.ts frontend/src/pages/Admin/moderation/__test/ModerationReviewRow.test.tsx
git commit -m "feat(admin-mod): zakładka Opinie w panelu moderacji + masowe usuwanie"
```

---

### Task 13: Frontend — baner „Ukryta do poprawy" w `ReviewCard` (autor)

**Files:**
- Modify: `frontend/src/pages/Account/reviews/ReviewCard.tsx`
- Modify: `frontend/src/core/locale/locale.ts` (klucze `account.reviews.moderated*`)
- Test: `frontend/src/pages/Account/reviews/__test/ReviewCard.test.tsx`

**Interfaces:**
- Consumes: `Review.isModerated`.
- Produces: baner ostrzegawczy w karcie opinii autora (`perspective === 'byMe'`), gdy `review.isModerated`.

- [ ] **Step 1: Dodaj klucze i18n**

W `frontend/src/core/locale/locale.ts`, w sekcji `account.reviews`, dodaj:

```ts
          moderatedTitle: 'Ukryta do poprawy',
          moderatedBody: 'Administracja ukryła tę opinię. Możesz poprawić jej treść — o przywróceniu decyduje administracja.',
```

- [ ] **Step 2: Napisz failujący test**

`frontend/src/pages/Account/reviews/__test/ReviewCard.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { ReviewCard } from '../ReviewCard';
import type { Review } from '../../../../types/models';

const base: Review = {
  id: 1, verdict: 'up', comment: 'ok', farmerId: 2, farmName: 'Gosp. X',
  authorId: 3, authorName: 'Jan', isModerated: true, createdAt: new Date().toISOString(),
};

const renderCard = (review: Review, perspective: 'aboutMe' | 'byMe') =>
  render(<MantineProvider><ReviewCard review={review} perspective={perspective} /></MantineProvider>);

describe('ReviewCard — baner ukrycia', () => {
  it('pokazuje baner „do poprawy" dla autora gdy isModerated', () => {
    renderCard(base, 'byMe');
    expect(screen.getByText('Ukryta do poprawy')).toBeInTheDocument();
  });
  it('nie pokazuje banera gdy opinia widoczna', () => {
    renderCard({ ...base, isModerated: false }, 'byMe');
    expect(screen.queryByText('Ukryta do poprawy')).toBeNull();
  });
});
```

> Jeśli istniejący `ReviewCard.test.tsx` już jest, dopisz te przypadki zamiast tworzyć nowy plik.

- [ ] **Step 3: Uruchom test — FAIL**

Run: `cd frontend && npx vitest run src/pages/Account/reviews/__test/ReviewCard.test.tsx`
Expected: FAIL — baner nie istnieje.

- [ ] **Step 4: Dodaj baner w `ReviewCard.tsx`**

Dodaj import `Alert` z `@mantine/core` oraz ikonę `EyeOff` z `lucide-react`. W `ReviewCard`, w `Stack` z treścią, po `Text` z komentarzem, dodaj warunkowo baner tylko w perspektywie autora:

```tsx
          {perspective === 'byMe' && review.isModerated && (
            <Alert color="tomato" variant="light" icon={<EyeOff size={16} />} mt={4} p="xs">
              <Text fw={600} fz="sm">{t('account.reviews.moderatedTitle')}</Text>
              <Text fz="xs">{t('account.reviews.moderatedBody')}</Text>
            </Alert>
          )}
```

- [ ] **Step 5: Uruchom test — PASS**

Run: `cd frontend && npx vitest run src/pages/Account/reviews/__test/ReviewCard.test.tsx`
Expected: PASS.

- [ ] **Step 6: Pełna weryfikacja frontu**

Run: `cd frontend && npx tsc -b && npx vitest run && npx eslint src/pages/Account/reviews src/pages/Admin/moderation`
Expected: tsc czysty, testy PASS, eslint bez błędów.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/pages/Account/reviews/ReviewCard.tsx frontend/src/core/locale/locale.ts frontend/src/pages/Account/reviews/__test/ReviewCard.test.tsx
git commit -m "feat(admin-mod): baner „Ukryta do poprawy" w karcie opinii autora"
```

---

## Weryfikacja końcowa (po wszystkich zadaniach)

- [ ] Backend: `cd backend && npx tsc --noEmit -p . && npx vitest run` — tsc czysty, wszystkie testy PASS.
- [ ] Frontend: `cd frontend && npx tsc -b && npx vitest run && npx eslint src` — tsc czysty, testy PASS, eslint bez błędów.
- [ ] Migracja dev zastosowana (Task 1, Step 2). Dla innych środowisk autor odpala ALTER z sekcji 10 specu.
- [ ] Ręczna weryfikacja w przeglądarce (autor): zakładka `/admin/moderacja` → „Opinie"; ukrycie pojedynczej opinii → autor dostaje wiadomość z nazwą rolnika i widzi baner „do poprawy" w `Konto → Opinie`; przywrócenie; masowe zaznaczenie + „Usuń zaznaczone"; ukryta opinia nie liczy się do kciuków na publicznym profilu.

## Świadomy dług (do ewentualnego domknięcia później)

- Wspólny helper paginacji kursorowej + `runAction` współdzielony między `useModerationOffers/Events/Reviews` — dług wleczony z C1/C2; do refaktoru gdy wzorzec się ustabilizuje (teraz 3. kopia — moment na ekstrakcję, jeśli autor zechce).
- `recomputeReputation` jest teraz wspólny dla `upsert_review` + akcji moderacji (DRY domknięte w tym module).
