# Moderacja wydarzeń (Panel admina, Moduł 2C-2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dać administracji pełną moderację wydarzeń (przeglądarka + edycja + ukryj/przywróć/usuń) analogicznie do moderacji ofert (C1), z półlockiem i powiadomieniem właściciela przez kanał „Rozmowy z administracją".

**Architecture:** Wierna kalka modułu C1 (oferty), przeniesiona na model wydarzeń. Różnice wynikają z modelu danych: właściciel to `organizer_id` (nie `seller_id`); ukrycie to toggle `events.hidden_at` (nie status ENUM); wydarzenia NIE mają kategorii/jednostek (formularz nie ładuje słowników). Półlock i „dokładne przywrócenie" jak w C1: nowa kolumna `events.moderated_prev_hidden` pamięta, czy wydarzenie było już ukryte przez rolnika przed moderacją.

**Tech Stack:** Express + mysql2 (surowy SQL) + TypeScript (backend); React + Mantine + i18next + Vitest (frontend).

## Global Constraints

- **Commity robi AUTOR ręcznie po review (CLAUDE.md).** Wykonawca (też subagent) **NIE uruchamia `git commit`/`git push`**. Praca na `main` bez commitów. „Punkt kontrolny" = moment na przegląd. Postęp śledź w `.superpowers/sdd/progress.md` (nowa sekcja dla tego planu).
- **Funkcje strzałkowe wszędzie** (`const fn = () => {}`). Query-per-file w `backend/src/query/admin_moderation/`. Testy w `__test/` współlokowane.
- **Backend testy query = integracyjne na bazie dev** (`prosto_z_pola_dev`; konta `tester@prostozpola.local` [rolnik/organizator], `klient@prostozpola.local`). Wzór: `backend/src/query/admin_moderation/__test/admin_update_offer.test.ts`, `.../moderate_offer.test.ts`. `vitest.config.ts` ma `fileParallelism: false`. Czyste funkcje testujemy jednostkowo.
- **WAŻNE — stan danych dev:** tester@ ma 0 aktywnych OFERT po wcześniejszym testowaniu moderacji, ale do TESTÓW WYDARZEŃ potrzebne jest ≥1 wydarzenie testera. Testy integracyjne wydarzeń MUSZĄ same tworzyć wydarzenie w setupie (INSERT/`create_event`) i sprzątać po sobie (`afterEach`/`finally` DELETE), wzorem `moderate_offer.test.ts` (afterEach przywraca stan). Nie zakładaj istniejących danych.
- **Frontend testy hooków:** `renderHook` + `vi.mock` warstwy `api` — wzór `frontend/src/pages/Account/offer/__test/useOfferForm.admin.test.ts` i `frontend/src/pages/Admin/moderation/__test/useModerationOffers.test.ts`.
- **Trasy admina:** `...adminOnly` (`[requireAuth, requireAdmin]`, prefiks `/api/admin`) w `backend/src/routes/admin_api.ts`. Koperta `ApiEnvelope<T> = { message; error; data }`, budowana `ok(msg, data?)`/`fail(msg, data?)` z `backend/src/lib/response.ts`. `parseId`, `decodeCursor`, `validationFields` już zaimportowane w `admin_api.ts`.
- **Paginacja kursorowa:** `encodeCursor`/`decodeCursor`/`Cursor`/`Page` z `backend/src/lib/cursor.js`; `clampLimit` reużyj z `backend/src/query/reservations/reservation_select.js` (jak w `list_all_offers`).
- **Powiadomienie właściciela:** prywatny helper `notifyOwner(req, ownerId, body)` w `admin_api.ts` (już istnieje, działa przez `send_admin_message`) + `buildModerationNotice(action, kind, title, reason?)` z `backend/src/query/admin_moderation/moderation_notice.ts` — **już obsługuje `kind: 'event'`** (LEAD.event = „Twoje wydarzenie").
- **Audyt:** ENUM `audit_log.action` już ma `moderate_hide`, `moderate_restore`, `admin_edit` (z C1). `AdminEditCtx` (`{ adminId, userEmail, ip?, userAgent? }`) importuj z `backend/src/query/admin_moderation/admin_update_offer.js` (jak robią `moderate_offer.ts`/`admin_delete_offer.ts`).
- **Walidacja:** wydarzenia mają JEDEN schemat `createEventSchema` (z `backend/src/config/schemas.ts`) dla create i update; typ `CreateEventInput`. Trasa admina PATCH używa `createEventSchema.safeParse`.
- **Modale (Mantine):** wspólny `forestModalHeaderStyles`. **Reużyj istniejący** `frontend/src/pages/Admin/moderation/ModerationActionModal.tsx` (generyczny: action+reason) — NIE twórz nowego.
- **i18n:** żadnych tekstów na sztywno; klucze admina pod `admin.moderation.*`, klucze panelu rolnika pod istniejącym kluczem modułu wydarzeń. Logika w hookach, widok w komponentach.
- **Półlock wydarzeń:** rolnik MOŻE edytować zamoderowane wydarzenie (`update_event` bez zmian), ale NIE odkryje go (`set_event_hidden(false)` dostaje warunek `AND moderated_by IS NULL`). Tylko admin czyści `moderated_by`.
- **Weryfikacja:** backend `npx tsc --noEmit` + `npx vitest run`; frontend `npx tsc -b` + `npx eslint` + `npx vitest run`.

---

## Design decisions (kalka C1, różnice dla wydarzeń)

- **Właściciel:** `events.organizer_id` (odpowiednik `offers.seller_id`).
- **Ukrycie moderacyjne:** `hidden_at = NOW(), moderated_by = adminId` (odpowiednik `archived + moderated_by` w ofertach). Katalog publiczny już pomija `hidden_at IS NOT NULL`.
- **Dokładne przywrócenie (decyzja autora 2026-06-24):** nowa kolumna `events.moderated_prev_hidden TINYINT(1) NULL`. `moderate_hide_event` zapisuje do niej, czy wydarzenie było już ukryte (`hidden_at IS NOT NULL`) PRZED moderacją; `moderate_restore_event` przywraca dokładnie: jeśli było ukryte przez rolnika → zostaje ukryte (zdejmuje tylko `moderated_by`), inaczej → odkrywa. To events-owy odpowiednik `offers.moderated_prev_status`.
- **Brak słowników:** formularz wydarzenia NIE ładuje kategorii/jednostek — problem 403 na `/api/categories`/`/api/units` z C1 NIE dotyczy wydarzeń. `EventForm` na montażu woła tylko `getMyEvent` (zastępowalne przez override).
- **Filtr przeglądarki:** wydarzenia nie mają statusu ENUM — filtr po WIDOCZNOŚCI: `all | visible | hidden | moderated` (odpowiednik filtra statusu ofert) + szukajka `q` po tytule.
- **Usuwanie plików:** `delete_event` NIE kasuje pliku `cover_url` z dysku — `admin_delete_event` mirroruje to (tylko DELETE wiersza), dla spójności z istniejącym zachowaniem.

---

## File Structure

**Backend (tworzone):**
- `backend/src/query/admin_moderation/list_all_events.ts` (+ `__test/`)
- `backend/src/query/admin_moderation/admin_get_event.ts`
- `backend/src/query/admin_moderation/admin_update_event.ts` (+ `__test/`)
- `backend/src/query/admin_moderation/moderate_event.ts` (+ `__test/`)
- `backend/src/query/admin_moderation/admin_delete_event.ts` (+ `__test/`)

**Backend (modyfikowane):**
- `backend/db/schema.sql` (kolumna `moderated_prev_hidden`)
- `backend/src/query/events/set_event_hidden.ts` (lock) + `__test/`
- `backend/src/query/events/event_select.ts` + `backend/src/query/events/list_my_events.ts` (`isModerated`)
- `backend/src/routes/admin_api.ts` (trasy `/api/admin/events/*`)
- `backend/src/query/admin_moderation/__test/moderation_notice.test.ts` (testy `kind:'event'`)

**Frontend (tworzone):**
- `frontend/src/pages/Admin/moderation/useModerationEvents.ts` (+ `__test/`)
- `frontend/src/pages/Admin/moderation/useModerationEventActions.ts`
- `frontend/src/pages/Admin/moderation/ModerationEventRow.tsx`
- `frontend/src/pages/Admin/moderation/AdminEventEditPage.tsx`

**Frontend (modyfikowane):**
- `frontend/src/api/moderation.ts` (funkcje event), `frontend/src/types/models.ts` (`ModerationEvent`, `MyEvent.isModerated`, `EventInput` jeśli brak)
- `frontend/src/pages/Account/events/useEventForm.ts` + `EventForm.tsx` (options)
- `frontend/src/pages/Admin/moderation/AdminModerationPage.tsx` (zakładka events)
- `frontend/src/pages/Account/events/MyEventsList.tsx` (baner + blokada)
- `frontend/src/core/router.tsx` (trasa edycji), `frontend/src/core/locale/locale.ts` (i18n)

---

# FAZA 1 — Backend

## Task 1: Migracja — `events.moderated_prev_hidden`

**Files:**
- Modify: `backend/db/schema.sql`

**Interfaces:**
- Produces: kolumna `events.moderated_prev_hidden TINYINT(1) NULL` (NULL = niezamoderowane / brak zapamiętanego stanu).

- [ ] **Step 1: Dodaj kolumnę do schematu**

W `backend/db/schema.sql`, w definicji tabeli `events`, ZARAZ po linii `moderated_by  BIGINT UNSIGNED NULL, ...` dodaj:

```sql
  moderated_prev_hidden TINYINT(1) NULL,                          -- czy było ukryte przez rolnika przed moderacją (NULL=niezamoderowane)
```

- [ ] **Step 2: Zastosuj migrację na bazie dev**

Run:
```bash
mysql -uroot -pprogrupabase prosto_z_pola_dev -e "ALTER TABLE events ADD COLUMN moderated_prev_hidden TINYINT(1) NULL AFTER moderated_by;"
```
Expected: brak błędu (`Query OK`).

- [ ] **Step 3: Zweryfikuj kolumnę**

Run:
```bash
mysql -uroot -pprogrupabase prosto_z_pola_dev -e "SHOW COLUMNS FROM events LIKE 'moderated_prev_hidden';"
```
Expected: jeden wiersz, `Type = tinyint(1)`, `Null = YES`.

- [ ] **Step 4: tsc (sanity)**

Run: `cd backend && npx tsc --noEmit`
Expected: czysto.
Zaznacz Task 1 w ledgerze. **WYMAGA migracji dev przez autora na innych środowiskach** — dopisz do sekcji „WYMAGA migracji" w ledgerze: `ALTER TABLE events ADD COLUMN moderated_prev_hidden TINYINT(1) NULL AFTER moderated_by;`

---

## Task 2: Testy `buildModerationNotice` dla `kind: 'event'`

**Files:**
- Modify: `backend/src/query/admin_moderation/__test/moderation_notice.test.ts`

**Interfaces:**
- Consumes: `buildModerationNotice(action, kind, title, reason?)` (już istnieje, obsługuje `kind:'event'`).

- [ ] **Step 1: Otwórz istniejący test i obejrzyj wzór dla `kind:'offer'`**

Przeczytaj `backend/src/query/admin_moderation/__test/moderation_notice.test.ts` oraz `backend/src/query/admin_moderation/moderation_notice.ts` (zobacz dokładne frazy LEAD.event i czasowniki dla `edit/hide/restore/delete`, żeby asercje pasowały co do znaku).

- [ ] **Step 2: Dopisz blok testów dla wydarzeń**

Dodaj nowy `describe` (lub `it`-ki) asercjonujący, że dla `kind:'event'` komunikat zawiera frazę „Twoje wydarzenie" i właściwy czasownik dla każdej akcji, oraz że `reason` (gdy podany) trafia do treści. Przykład (DOPASUJ oczekiwane podłańcuchy do realnych fraz z `moderation_notice.ts` — odczytaj je w Kroku 1):

```ts
describe('buildModerationNotice — wydarzenia', () => {
  it("kind='event' zawiera frazę o wydarzeniu i działa dla hide/restore/edit/delete", () => {
    for (const action of ['edit', 'hide', 'restore', 'delete'] as const) {
      const msg = buildModerationNotice(action, 'event', 'Dzień otwarty', null);
      expect(msg).toContain('wydarzenie');
      expect(msg).toContain('Dzień otwarty');
    }
  });

  it('dołącza powód, gdy podany', () => {
    const msg = buildModerationNotice('hide', 'event', 'Targ', 'Spam');
    expect(msg).toContain('Spam');
  });
});
```

- [ ] **Step 3: Uruchom — ma przejść**

Run: `cd backend && npx vitest run src/query/admin_moderation/__test/moderation_notice.test.ts`
Expected: PASS (stare + nowe).
Zaznacz Task 2 w ledgerze.

---

## Task 3: Lock w `set_event_hidden` (półlock)

**Files:**
- Modify: `backend/src/query/events/set_event_hidden.ts`
- Test: `backend/src/query/events/__test/set_event_hidden_lock.test.ts`

**Interfaces:**
- Produces: `set_event_hidden(eventId, hidden, ctx)` — przy `hidden=false` UPDATE ma dodatkowy warunek `AND moderated_by IS NULL` (rolnik nie odkryje zamoderowanego wydarzenia).

- [ ] **Step 1: Napisz failing test (integracyjny, baza dev)**

Utwórz `backend/src/query/events/__test/set_event_hidden_lock.test.ts`. Wzór setupu/sprzątania: `backend/src/query/admin_moderation/__test/moderate_offer.test.ts`. Test tworzy wydarzenie testera, ustawia je jako zamoderowane-ukryte (`hidden_at=NOW(), moderated_by=<adminId>`), próbuje odkryć jako rolnik i oczekuje porażki + braku zmiany.

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { set_event_hidden } from '../set_event_hidden';

const ids = async () => {
  const [[org]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[admin]] = (await pool.query(`SELECT id FROM users WHERE role='admin' LIMIT 1`)) as [{ id: number }[], unknown];
  if (!org || !admin) throw new Error('Brak konta testera/admina w bazie dev');
  return { organizerId: org.id, adminId: admin.id };
};

let createdId: number | null = null;
afterEach(async () => {
  if (createdId !== null) { await pool.execute(`DELETE FROM events WHERE id=?`, [createdId]); createdId = null; }
});

const makeHiddenModerated = async (organizerId: number, adminId: number) => {
  const [r] = (await pool.execute(
    `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule, hidden_at, moderated_by)
     VALUES (?, 'Test lock', CURDATE(), 'loose', '[]', NOW(), ?)`,
    [organizerId, adminId],
  )) as [{ insertId: number }, unknown];
  return r.insertId;
};

describe('set_event_hidden — lock półlocka', () => {
  it('rolnik NIE odkryje zamoderowanego wydarzenia (moderated_by != NULL)', async () => {
    const { organizerId, adminId } = await ids();
    createdId = await makeHiddenModerated(organizerId, adminId);
    const env = await set_event_hidden(createdId, false, { organizerId, userEmail: null });
    expect(env.error).toBe(true);
    const [[row]] = (await pool.query(`SELECT hidden_at FROM events WHERE id=?`, [createdId])) as [{ hidden_at: string | null }[], unknown];
    expect(row.hidden_at).not.toBeNull(); // wciąż ukryte
  });

  it('rolnik ODKRYJE własne NIEzamoderowane wydarzenie', async () => {
    const { organizerId } = await ids();
    const [r] = (await pool.execute(
      `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule, hidden_at)
       VALUES (?, 'Test unlock', CURDATE(), 'loose', '[]', NOW())`,
      [organizerId],
    )) as [{ insertId: number }, unknown];
    createdId = r.insertId;
    const env = await set_event_hidden(createdId, false, { organizerId, userEmail: null });
    expect(env.error).toBe(false);
    const [[row]] = (await pool.query(`SELECT hidden_at FROM events WHERE id=?`, [createdId])) as [{ hidden_at: string | null }[], unknown];
    expect(row.hidden_at).toBeNull();
  });
});
```

- [ ] **Step 2: Uruchom — ma NIE przejść**

Run: `cd backend && npx vitest run src/query/events/__test/set_event_hidden_lock.test.ts`
Expected: FAIL — pierwszy test nie przechodzi (dziś rolnik odkrywa zamoderowane, bo brak warunku).

- [ ] **Step 3: Dodaj warunek do UPDATE**

W `backend/src/query/events/set_event_hidden.ts`, w zapytaniu UPDATE, dołóż warunek tylko dla ścieżki odkrywania. Zmień:

```ts
      `UPDATE events SET hidden_at = ${hidden ? 'NOW()' : 'NULL'}
        WHERE id = :eventId AND organizer_id = :organizerId`,
```

na:

```ts
      // Półlock: rolnik NIE odkryje (hidden=false) wydarzenia zablokowanego przez admina
      // (moderated_by != NULL). Ukrycie własne (hidden=true) pozostaje wolne.
      `UPDATE events SET hidden_at = ${hidden ? 'NOW()' : 'NULL'}
        WHERE id = :eventId AND organizer_id = :organizerId${hidden ? '' : ' AND moderated_by IS NULL'}`,
```

(`affectedRows === 0` już zwraca `fail('api.events.notFound')` — zablokowane odkrycie wpada w tę gałąź.)

- [ ] **Step 4: Uruchom — ma przejść**

Run: `cd backend && npx vitest run src/query/events/__test/set_event_hidden_lock.test.ts`
Expected: PASS (2/2).

- [ ] **Step 5: Weryfikacja**

Run: `cd backend && npx tsc --noEmit`
Expected: czysto. Zaznacz Task 3 w ledgerze.

---

## Task 4: `list_all_events` — przeglądarka wydarzeń

**Files:**
- Create: `backend/src/query/admin_moderation/list_all_events.ts`
- Test: `backend/src/query/admin_moderation/__test/list_all_events.test.ts`

**Interfaces:**
- Produces:
  - `type EventVisibilityFilter = 'all' | 'visible' | 'hidden' | 'moderated'`
  - `interface ModerationEventRow { id; title; organizerId; organizerName: string | null; eventDate: string; hidden: boolean; isModerated: boolean; createdAt: string }`
  - `list_all_events(visibility: EventVisibilityFilter, q: string | undefined, cursor: Cursor | null, limit?: number): Promise<Page<ModerationEventRow>>`

- [ ] **Step 1: Napisz failing test (integracyjny)**

Utwórz `backend/src/query/admin_moderation/__test/list_all_events.test.ts`. Wzór: `list_all_offers.test.ts`. Minimalny test: tworzy wydarzenie testera, woła `list_all_events('all', undefined, null, 20)`, sprawdza że wynik zawiera ten rekord z polami `isModerated`/`hidden`; potem sprząta.

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { list_all_events } from '../list_all_events';

let createdId: number | null = null;
afterEach(async () => {
  if (createdId !== null) { await pool.execute(`DELETE FROM events WHERE id=?`, [createdId]); createdId = null; }
});

describe('list_all_events', () => {
  it('zwraca wydarzenie z polami isModerated/hidden i stronicuje', async () => {
    const [[org]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    if (!org) throw new Error('Brak testera w bazie dev');
    const [r] = (await pool.execute(
      `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule)
       VALUES (?, 'Mod list test', CURDATE(), 'loose', '[]')`,
      [org.id],
    )) as [{ insertId: number }, unknown];
    createdId = r.insertId;

    const page = await list_all_events('all', undefined, null, 20);
    expect(Array.isArray(page.items)).toBe(true);
    const found = page.items.find((e) => e.id === createdId);
    expect(found).toBeDefined();
    expect(found!.isModerated).toBe(false);
    expect(found!.hidden).toBe(false);
    expect(typeof found!.organizerName === 'string' || found!.organizerName === null).toBe(true);
  });

  it("filtr 'moderated' pomija niezamoderowane", async () => {
    const page = await list_all_events('moderated', undefined, null, 20);
    expect(page.items.every((e) => e.isModerated)).toBe(true);
  });
});
```

- [ ] **Step 2: Uruchom — ma NIE przejść**

Run: `cd backend && npx vitest run src/query/admin_moderation/__test/list_all_events.test.ts`
Expected: FAIL — brak modułu `../list_all_events`.

- [ ] **Step 3: Zaimplementuj `list_all_events`**

Utwórz `backend/src/query/admin_moderation/list_all_events.ts`. Wzór 1:1 to `list_all_offers.ts`; różnice: filtr po widoczności (nie status), tabela `events`, alias `organizer_id`, pola `event_date`/`hidden`/`isModerated`.

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export type EventVisibilityFilter = 'all' | 'visible' | 'hidden' | 'moderated';

export interface ModerationEventRow {
  id: number;
  title: string;
  organizerId: number;
  organizerName: string | null;
  eventDate: string; // 'YYYY-MM-DD'
  hidden: boolean;
  isModerated: boolean;
  createdAt: string;
}

interface Row extends RowDataPacket {
  id: number;
  title: string;
  organizerId: number;
  organizerName: string | null;
  eventDate: string;
  hiddenAt: string | Date | null;
  moderatedBy: number | null;
  createdAt: string | Date;
}

const visibilityWhere = (v: EventVisibilityFilter): string => {
  switch (v) {
    case 'visible':
      return 'e.hidden_at IS NULL';
    case 'hidden':
      return 'e.hidden_at IS NOT NULL';
    case 'moderated':
      return 'e.moderated_by IS NOT NULL';
    default:
      return '';
  }
};

export const list_all_events = async (
  visibility: EventVisibilityFilter,
  q: string | undefined,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<ModerationEventRow>> => {
  const lim = clampLimit(limit);
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};

  const vis = visibilityWhere(visibility);
  if (vis) clauses.push(vis);

  const term = q?.trim();
  if (term) {
    clauses.push("e.title LIKE :q ESCAPE '\\\\'");
    params.q = `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  }

  const whereBase = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
  const curSql = cursor
    ? `${whereBase ? ' AND' : ' WHERE'} (e.created_at < :cv OR (e.created_at = :cv AND e.id < :cid))`
    : '';
  if (cursor) {
    params.cv = new Date(cursor.value);
    params.cid = cursor.id;
  }

  const [rows] = await pool.execute<Row[]>(
    `SELECT e.id AS id, e.title AS title,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS eventDate,
            e.hidden_at AS hiddenAt, e.moderated_by AS moderatedBy,
            e.created_at AS createdAt
       FROM events e
       JOIN users u ON u.id = e.organizer_id${whereBase}${curSql}
      ORDER BY e.created_at DESC, e.id DESC
      LIMIT ${lim + 1}`,
    params as Record<string, string | number | boolean | Date | null>,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1];

  const items: ModerationEventRow[] = kept.map((r) => ({
    id: r.id,
    title: r.title,
    organizerId: r.organizerId,
    organizerName: r.organizerName,
    eventDate: r.eventDate,
    hidden: r.hiddenAt !== null,
    isModerated: r.moderatedBy !== null,
    createdAt: new Date(r.createdAt).toISOString(),
  }));

  const nextCursor =
    hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), last.id) : null;

  return { items, nextCursor };
};
```

- [ ] **Step 4: Uruchom — ma przejść.** Run: `cd backend && npx vitest run src/query/admin_moderation/__test/list_all_events.test.ts` → PASS.
- [ ] **Step 5: Weryfikacja.** Run: `cd backend && npx tsc --noEmit` → czysto. Ledger.

---

## Task 5: `admin_get_event` + `admin_update_event` (bez guardu właściciela)

**Files:**
- Create: `backend/src/query/admin_moderation/admin_get_event.ts`
- Create: `backend/src/query/admin_moderation/admin_update_event.ts`
- Test: `backend/src/query/admin_moderation/__test/admin_update_event.test.ts`

**Interfaces:**
- Consumes: `AdminEditCtx` z `admin_update_offer.js`; `CreateEventInput` z `config/schemas.js`; `EventEditData` z `query/events/get_my_event.js`.
- Produces:
  - `admin_get_event(eventId: number): Promise<EventEditData | null>` (kształt jak `get_my_event`, bez `organizer_id`).
  - `admin_update_event(eventId: number, input: CreateEventInput, ctx: AdminEditCtx): Promise<ApiEnvelope<{ id: number } | null>>` (UPDATE bez `organizer_id`, audyt `admin_edit`).

- [ ] **Step 1: Zaimplementuj `admin_get_event`** (bez TDD — czysty SELECT-mapper, pokryty trasą; analog `admin_get_offer`)

Utwórz `backend/src/query/admin_moderation/admin_get_event.ts`:

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { EventEditData } from '../events/get_my_event.js';

interface DbRow extends RowDataPacket {
  title: string;
  description: string | null;
  coverUrl: string | null;
  date: string;
  timeFrom: string | null;
  timeTo: string | null;
  scheduleMode: 'timed' | 'loose';
  schedule: unknown;
}

const parseSchedule = (v: unknown): { time: string; text: string }[] => {
  const arr = typeof v === 'string' ? JSON.parse(v) : v;
  return Array.isArray(arr) ? (arr as { time: string; text: string }[]) : [];
};

/**
 * Wydarzenie do formularza edycji ADMINA — kształt jak `get_my_event`, BEZ guardu
 * organizatora (admin moderuje cudze). Trasa `GET /api/admin/events/:id` pod requireAdmin.
 */
export const admin_get_event = async (eventId: number): Promise<EventEditData | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT e.title, e.description, e.cover_url AS coverUrl,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS date,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.schedule_mode AS scheduleMode, e.schedule
       FROM events e
      WHERE e.id = :eventId
      LIMIT 1`,
    { eventId },
  );
  const r = rows[0];
  if (!r) return null;
  return {
    name: r.title,
    description: r.description,
    photos: r.coverUrl ? [r.coverUrl] : [],
    date: r.date,
    timeFrom: r.timeFrom ?? '',
    timeTo: r.timeTo ?? '',
    scheduleMode: r.scheduleMode,
    schedule: parseSchedule(r.schedule),
  };
};
```

- [ ] **Step 2: Napisz failing test dla `admin_update_event`**

Utwórz `backend/src/query/admin_moderation/__test/admin_update_event.test.ts`. Wzór: `admin_update_offer.test.ts`. Tworzy wydarzenie testera, edytuje je adminowo (zmiana tytułu), sprawdza zapis, sprząta.

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { admin_update_event } from '../admin_update_event';

let createdId: number | null = null;
afterEach(async () => {
  if (createdId !== null) { await pool.execute(`DELETE FROM events WHERE id=?`, [createdId]); createdId = null; }
});

describe('admin_update_event', () => {
  it('edytuje CUDZE wydarzenie (bez guardu organizatora)', async () => {
    const [[org]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    if (!org) throw new Error('Brak testera w bazie dev');
    const [r] = (await pool.execute(
      `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule)
       VALUES (?, 'Przed edycją', CURDATE(), 'loose', '[]')`,
      [org.id],
    )) as [{ insertId: number }, unknown];
    createdId = r.insertId;

    const env = await admin_update_event(createdId, {
      name: 'Po edycji admina', description: null, photos: [],
      date: new Date().toISOString().slice(0, 10), timeFrom: '10:00', timeTo: '',
      scheduleMode: 'loose', schedule: [],
    } as never, { adminId: 1, userEmail: null });

    expect(env.error).toBe(false);
    const [[row]] = (await pool.query(`SELECT title FROM events WHERE id=?`, [createdId])) as [{ title: string }[], unknown];
    expect(row.title).toBe('Po edycji admina');
  });
});
```

- [ ] **Step 3: Uruchom — ma NIE przejść.** Run: `cd backend && npx vitest run src/query/admin_moderation/__test/admin_update_event.test.ts` → FAIL (brak modułu).

- [ ] **Step 4: Zaimplementuj `admin_update_event`**

Utwórz `backend/src/query/admin_moderation/admin_update_event.ts`. UPDATE jak `update_event`, ale WHERE tylko po `id`, audyt `admin_edit`. Zdjęcia (cover) ustawiane jak w update_event.

```ts
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { sanitizeOrNull } from '../offers/create_offer.js';
import type { CreateEventInput } from '../../config/schemas.js';
import type { AdminEditCtx } from './admin_update_offer.js';

/**
 * Edycja wydarzenia przez administrację (BEZ guardu organizer_id — admin moderuje cudze).
 * UPDATE identyczny jak `update_event`, ale WHERE tylko po `id`. Audyt `admin_edit`.
 * Powiadomienie właściciela robi TRASA (Task 8).
 */
export const admin_update_event = async (
  eventId: number,
  input: CreateEventInput,
  ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    const description = sanitizeOrNull(input.description);
    const coverUrl = input.photos[0] ?? null;

    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE events SET
         title = :title, description = :description, cover_url = :coverUrl,
         event_date = :eventDate, time_from = :timeFrom, time_to = :timeTo,
         schedule_mode = :scheduleMode, schedule = :schedule
       WHERE id = :eventId`,
      {
        title: input.name, description, coverUrl,
        eventDate: input.date, timeFrom: input.timeFrom, timeTo: input.timeTo,
        scheduleMode: input.scheduleMode, schedule: JSON.stringify(input.schedule),
        eventId,
      },
    );
    if (result.affectedRows === 0) return fail('api.events.notFound');

    try {
      await writeAudit({
        userId: ctx.adminId, userEmail: ctx.userEmail,
        action: 'admin_edit', entityType: 'event', entityId: eventId,
        dataAfter: { id: eventId }, ip: ctx.ip, userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt admin_update_event nieudany', { err: e, eventId });
    }

    return ok('api.events.updated', { id: eventId });
  } catch (error) {
    logger.error('Błąd admin_update_event', { error });
    return fail('api.server.error');
  }
};
```

- [ ] **Step 5: Uruchom — ma przejść.** Run: `cd backend && npx vitest run src/query/admin_moderation/__test/admin_update_event.test.ts` → PASS.
- [ ] **Step 6: Weryfikacja.** `cd backend && npx tsc --noEmit` → czysto. Ledger.

---

## Task 6: `moderate_hide_event` + `moderate_restore_event`

**Files:**
- Create: `backend/src/query/admin_moderation/moderate_event.ts`
- Test: `backend/src/query/admin_moderation/__test/moderate_event.test.ts`

**Interfaces:**
- Consumes: `AdminEditCtx` z `admin_update_offer.js`.
- Produces:
  - `moderate_hide_event(eventId, ctx): Promise<ApiEnvelope<{ id; organizerId; title } | null>>`
  - `moderate_restore_event(eventId, ctx): Promise<ApiEnvelope<{ id; organizerId; title } | null>>`

- [ ] **Step 1: Napisz failing test (integracyjny)**

Utwórz `backend/src/query/admin_moderation/__test/moderate_event.test.ts`. Wzór: `moderate_offer.test.ts`. Pokrywa: hide ustawia `hidden_at`+`moderated_by`+`moderated_prev_hidden`; restore wraca DOKŁADNIE (event widoczny przed moderacją → po restore widoczny; event ukryty przez rolnika przed moderacją → po restore wciąż ukryty, `moderated_by` wyczyszczony).

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { moderate_hide_event, moderate_restore_event } from '../moderate_event';

const ctx = { adminId: 0, userEmail: null as string | null };
let createdId: number | null = null;

const adminId = async () => {
  const [[a]] = (await pool.query(`SELECT id FROM users WHERE role='admin' LIMIT 1`)) as [{ id: number }[], unknown];
  if (!a) throw new Error('Brak admina w bazie dev');
  return a.id;
};
const organizerId = async () => {
  const [[o]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  if (!o) throw new Error('Brak testera w bazie dev');
  return o.id;
};
const insertEvent = async (orgId: number, hidden: boolean) => {
  const [r] = (await pool.execute(
    `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule, hidden_at)
     VALUES (?, 'Mod ev', CURDATE(), 'loose', '[]', ${hidden ? 'NOW()' : 'NULL'})`,
    [orgId],
  )) as [{ insertId: number }, unknown];
  return r.insertId;
};
const row = async (id: number) => {
  const [[r]] = (await pool.query(`SELECT hidden_at, moderated_by, moderated_prev_hidden FROM events WHERE id=?`, [id])) as [
    { hidden_at: string | null; moderated_by: number | null; moderated_prev_hidden: number | null }[], unknown];
  return r;
};

afterEach(async () => {
  if (createdId !== null) { await pool.execute(`DELETE FROM events WHERE id=?`, [createdId]); createdId = null; }
});

describe('moderate_event', () => {
  it('hide widoczne → ukryte+moderated; restore → znów widoczne', async () => {
    ctx.adminId = await adminId();
    createdId = await insertEvent(await organizerId(), false);
    const h = await moderate_hide_event(createdId, ctx);
    expect(h.error).toBe(false);
    let r = await row(createdId);
    expect(r.hidden_at).not.toBeNull();
    expect(r.moderated_by).toBe(ctx.adminId);
    expect(r.moderated_prev_hidden).toBe(0); // było widoczne

    const res = await moderate_restore_event(createdId, ctx);
    expect(res.error).toBe(false);
    r = await row(createdId);
    expect(r.hidden_at).toBeNull(); // odkryte
    expect(r.moderated_by).toBeNull();
    expect(r.moderated_prev_hidden).toBeNull();
  });

  it('hide JUŻ ukryte przez rolnika → restore zostawia ukryte (zdejmuje tylko moderację)', async () => {
    ctx.adminId = await adminId();
    createdId = await insertEvent(await organizerId(), true);
    await moderate_hide_event(createdId, ctx);
    let r = await row(createdId);
    expect(r.moderated_prev_hidden).toBe(1); // było ukryte

    await moderate_restore_event(createdId, ctx);
    r = await row(createdId);
    expect(r.hidden_at).not.toBeNull(); // wciąż ukryte (rolnik tak chciał)
    expect(r.moderated_by).toBeNull();
    expect(r.moderated_prev_hidden).toBeNull();
  });

  it('nieistniejące → notFound', async () => {
    ctx.adminId = await adminId();
    const env = await moderate_hide_event(999_999_999, ctx);
    expect(env.error).toBe(true);
  });
});
```

- [ ] **Step 2: Uruchom — ma NIE przejść.** Run: `cd backend && npx vitest run src/query/admin_moderation/__test/moderate_event.test.ts` → FAIL (brak modułu).

- [ ] **Step 3: Zaimplementuj `moderate_event`**

Utwórz `backend/src/query/admin_moderation/moderate_event.ts`:

```ts
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { AdminEditCtx } from './admin_update_offer.js';

interface EventMeta extends RowDataPacket {
  organizer_id: number;
  title: string;
  moderated_prev_hidden: number | null;
}

const eventMeta = async (
  eventId: number,
): Promise<{ organizerId: number; title: string; prevHidden: number | null } | null> => {
  const [rows] = await pool.execute<EventMeta[]>(
    `SELECT organizer_id, title, moderated_prev_hidden FROM events WHERE id = :eventId LIMIT 1`,
    { eventId },
  );
  const r = rows[0];
  return r ? { organizerId: r.organizer_id, title: r.title, prevHidden: r.moderated_prev_hidden } : null;
};

/** Ukrywa wydarzenie moderacyjnie: hidden_at=NOW + moderated_by=admin. Zapamiętuje, czy było już ukryte. */
export const moderate_hide_event = async (
  eventId: number,
  ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number; organizerId: number; title: string } | null>> => {
  const meta = await eventMeta(eventId);
  if (!meta) return fail('api.events.notFound');

  await pool.execute<ResultSetHeader>(
    `UPDATE events
        SET moderated_prev_hidden = (hidden_at IS NOT NULL),
            hidden_at = NOW(),
            moderated_by = :adminId
      WHERE id = :eventId`,
    { eventId, adminId: ctx.adminId },
  );

  try {
    await writeAudit({
      userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_hide',
      entityType: 'event', entityId: eventId, ip: ctx.ip, userAgent: ctx.userAgent,
    });
  } catch (e) {
    logger.error('Audyt moderate_hide_event nieudany', { err: e, eventId });
  }
  return ok('api.moderation.hidden', { id: eventId, organizerId: meta.organizerId, title: meta.title });
};

/** Przywraca: czyści moderated_by + moderated_prev_hidden; hidden_at wraca DOKŁADNIE — jeśli rolnik ukrył przed moderacją, zostaje ukryte. */
export const moderate_restore_event = async (
  eventId: number,
  ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ id: number; organizerId: number; title: string } | null>> => {
  const meta = await eventMeta(eventId);
  if (!meta) return fail('api.events.notFound');

  await pool.execute<ResultSetHeader>(
    `UPDATE events
        SET hidden_at = IF(moderated_prev_hidden = 1, hidden_at, NULL),
            moderated_by = NULL,
            moderated_prev_hidden = NULL
      WHERE id = :eventId`,
    { eventId },
  );

  try {
    await writeAudit({
      userId: ctx.adminId, userEmail: ctx.userEmail, action: 'moderate_restore',
      entityType: 'event', entityId: eventId, ip: ctx.ip, userAgent: ctx.userAgent,
    });
  } catch (e) {
    logger.error('Audyt moderate_restore_event nieudany', { err: e, eventId });
  }
  return ok('api.moderation.restored', { id: eventId, organizerId: meta.organizerId, title: meta.title });
};
```

- [ ] **Step 4: Uruchom — ma przejść.** Run: `cd backend && npx vitest run src/query/admin_moderation/__test/moderate_event.test.ts` → PASS (3/3).
- [ ] **Step 5: Weryfikacja.** `cd backend && npx tsc --noEmit` → czysto. Ledger.

---

## Task 7: `admin_delete_event`

**Files:**
- Create: `backend/src/query/admin_moderation/admin_delete_event.ts`
- Test: `backend/src/query/admin_moderation/__test/admin_delete_event.test.ts`

**Interfaces:**
- Consumes: `AdminEditCtx` z `admin_update_offer.js`.
- Produces: `admin_delete_event(eventId, ctx): Promise<ApiEnvelope<{ organizerId; title } | null>>` (zwraca meta PRZED DELETE, audyt `hard_delete`).

- [ ] **Step 1: Napisz failing test (integracyjny)**

Utwórz `backend/src/query/admin_moderation/__test/admin_delete_event.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { pool } from '../../../db/pool';
import { admin_delete_event } from '../admin_delete_event';

describe('admin_delete_event', () => {
  it('usuwa CUDZE wydarzenie i zwraca organizerId+title', async () => {
    const [[org]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    if (!org) throw new Error('Brak testera w bazie dev');
    const [r] = (await pool.execute(
      `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule)
       VALUES (?, 'Do usunięcia', CURDATE(), 'loose', '[]')`,
      [org.id],
    )) as [{ insertId: number }, unknown];
    const id = r.insertId;

    const env = await admin_delete_event(id, { adminId: 1, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.organizerId).toBe(org.id);
    expect(env.data?.title).toBe('Do usunięcia');
    const [[gone]] = (await pool.query(`SELECT id FROM events WHERE id=?`, [id])) as [{ id: number }[], unknown];
    expect(gone).toBeUndefined();
  });

  it('nieistniejące → notFound', async () => {
    const env = await admin_delete_event(999_999_999, { adminId: 1, userEmail: null });
    expect(env.error).toBe(true);
  });
});
```

- [ ] **Step 2: Uruchom — ma NIE przejść.** → FAIL (brak modułu).

- [ ] **Step 3: Zaimplementuj `admin_delete_event`** (mirror `admin_delete_offer`, ale events nie kasują pliku cover — jak `delete_event`)

Utwórz `backend/src/query/admin_moderation/admin_delete_event.ts`:

```ts
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { AdminEditCtx } from './admin_update_offer.js';

interface MetaRow extends RowDataPacket {
  organizer_id: number;
  title: string;
}

/**
 * TWARDE usunięcie DOWOLNEGO wydarzenia przez administrację (bez guardu organizer_id).
 * Pobiera organizerId+title PRZED usunięciem (trasa użyje ich do powiadomienia).
 * Pliku cover NIE kasuje (spójnie z `delete_event`). Audyt `hard_delete`.
 */
export const admin_delete_event = async (
  eventId: number,
  ctx: AdminEditCtx,
): Promise<ApiEnvelope<{ organizerId: number; title: string } | null>> => {
  try {
    const [metaRows] = await pool.execute<MetaRow[]>(
      `SELECT organizer_id, title FROM events WHERE id = :eventId LIMIT 1`,
      { eventId },
    );
    const meta = metaRows[0];
    if (!meta) return fail('api.events.notFound');

    const [result] = await pool.execute<ResultSetHeader>(
      `DELETE FROM events WHERE id = :eventId`,
      { eventId },
    );
    if (result.affectedRows === 0) return fail('api.events.notFound');

    try {
      await writeAudit({
        userId: ctx.adminId, userEmail: ctx.userEmail, action: 'hard_delete',
        entityType: 'event', entityId: eventId,
        dataBefore: { id: eventId, organizer_id: meta.organizer_id, title: meta.title },
        ip: ctx.ip, userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt admin_delete_event nieudany', { err: e, eventId });
    }

    return ok('api.moderation.deleted', { organizerId: meta.organizer_id, title: meta.title });
  } catch (error) {
    logger.error('Błąd admin_delete_event', { error });
    return fail('api.server.error');
  }
};
```

- [ ] **Step 4: Uruchom — ma przejść.** → PASS (2/2).
- [ ] **Step 5: Weryfikacja.** `cd backend && npx tsc --noEmit` → czysto. Ledger.

---

## Task 8: Trasy `/api/admin/events/*` + powiadomienia

**Files:**
- Modify: `backend/src/routes/admin_api.ts`

**Interfaces:**
- Consumes: `list_all_events`/`EventVisibilityFilter` (T4), `admin_get_event`+`admin_update_event` (T5), `moderate_hide_event`+`moderate_restore_event` (T6), `admin_delete_event` (T7), istniejące `notifyOwner`/`buildModerationNotice`/`createEventSchema`.
- Produces: 6 tras pod `...adminOnly`: `GET /api/admin/events`, `GET /api/admin/events/:id`, `PATCH /api/admin/events/:id`, `POST /api/admin/events/:id/hide`, `POST /api/admin/events/:id/restore`, `DELETE /api/admin/events/:id`.

- [ ] **Step 1: Dodaj importy**

W `backend/src/routes/admin_api.ts`, w sekcji importów (obok importów moderacji ofert), dodaj:

```ts
import { list_all_events, type EventVisibilityFilter } from '../query/admin_moderation/list_all_events.js';
import { admin_get_event } from '../query/admin_moderation/admin_get_event.js';
import { admin_update_event } from '../query/admin_moderation/admin_update_event.js';
import { moderate_hide_event, moderate_restore_event } from '../query/admin_moderation/moderate_event.js';
import { admin_delete_event } from '../query/admin_moderation/admin_delete_event.js';
import { createEventSchema } from '../config/schemas.js';
```

(Jeśli `createEventSchema` jest już zaimportowany w tym pliku — pomiń duplikat.)

- [ ] **Step 2: Dodaj blok tras na końcu sekcji moderacji** (po trasach ofert, przed ewentualnym `export`)

```ts
// ---------------------------------------------------------------------------
// Moderacja wydarzeń
// ---------------------------------------------------------------------------

const EVENT_VISIBILITY = new Set<EventVisibilityFilter>(['all', 'visible', 'hidden', 'moderated']);
const eventVisibilityOf = (raw: unknown): EventVisibilityFilter =>
  typeof raw === 'string' && EVENT_VISIBILITY.has(raw as EventVisibilityFilter) ? (raw as EventVisibilityFilter) : 'all';

/** GET /api/admin/events — lista wydarzeń (filtr widoczności, q, kursor). */
adminApi.get('/events', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const page = await list_all_events(eventVisibilityOf(req.query.visibility), q, cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/events', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/events/:id — pojedyncze wydarzenie do formularza edycji admina. */
adminApi.get('/events/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const event = await admin_get_event(id);
    if (!event) return res.status(404).json(fail('api.events.notFound'));
    return res.json(ok('', event));
  } catch (error) {
    logger.error('Błąd GET /admin/events/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/admin/events/:id — edycja wydarzenia przez admina + powiadomienie właściciela. */
adminApi.patch('/events/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const parsed = createEventSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await admin_update_event(id, parsed.data, {
      adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent'),
    });
    if (env.error) return res.status(400).json(env);
    const [metaRows] = await pool.execute<import('mysql2').RowDataPacket[]>(
      `SELECT organizer_id AS organizerId, title FROM events WHERE id = :id`, { id },
    );
    const meta = metaRows[0] as { organizerId: number; title: string } | undefined;
    if (meta) await notifyOwner(req, meta.organizerId, buildModerationNotice('edit', 'event', meta.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd PATCH /admin/events/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/events/:id/hide — ukrycie wydarzenia + powiadomienie. */
adminApi.post('/events/:id/hide', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await moderate_hide_event(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.organizerId, buildModerationNotice('hide', 'event', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/events/:id/hide', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/events/:id/restore — przywrócenie wydarzenia + powiadomienie. */
adminApi.post('/events/:id/restore', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await moderate_restore_event(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.organizerId, buildModerationNotice('restore', 'event', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/events/:id/restore', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/admin/events/:id — usunięcie wydarzenia + powiadomienie. */
adminApi.delete('/events/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const env = await admin_delete_event(id, { adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent') });
    if (env.error || !env.data) return res.status(env.error ? 400 : 200).json(env);
    await notifyOwner(req, env.data.organizerId, buildModerationNotice('delete', 'event', env.data.title, reason));
    return res.json(env);
  } catch (error) {
    logger.error('Błąd DELETE /admin/events/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 3: Weryfikacja**

Run: `cd backend && npx tsc --noEmit && npx vitest run`
Expected: tsc czysto; testy PASS (poza znanymi 4 failami `send_message.test.ts`, jeśli tester nadal nie ma aktywnej oferty — to artefakt danych, nie ten plan). **FAZA 1 BACKEND GOTOWA.** Ledger.

---

# FAZA 2 — Frontend (panel admina)

## Task 9: Parametryzacja `useEventForm` (override wczytania/zapisu/nawigacji)

**Files:**
- Modify: `frontend/src/pages/Account/events/useEventForm.ts`
- Modify: `frontend/src/pages/Account/events/EventForm.tsx`
- Test: `frontend/src/pages/Account/events/__test/useEventForm.admin.test.ts`

**Interfaces:**
- Consumes: `getMyEvent` (`api/events`), `EventEditData` (kształt wczytania), `EventInput` (kształt zapisu — z `api/events`/`types/models`).
- Produces:
  - `interface UseEventFormOptions { onLoadOverride?: (id: number) => Promise<EventEditData>; onSubmitOverride?: (id: number, input: EventInput) => Promise<{ id: number }>; redirectTo?: string }`
  - `useEventForm(options?: UseEventFormOptions)` — zachowanie rolnika bez zmian.
  - `EventForm` przyjmuje opcjonalny prop `options?: UseEventFormOptions` i przekazuje do hooka.

- [ ] **Step 1: Napisz failing test hooka**

Wzór: `frontend/src/pages/Account/offer/__test/useOfferForm.admin.test.ts` (mock `api/events`, `react-router-dom`, `useTk`). Utwórz `frontend/src/pages/Account/events/__test/useEventForm.admin.test.ts`:

```ts
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { getMyEvent, updateEvent, createEvent } = vi.hoisted(() => ({
  getMyEvent: vi.fn(),
  updateEvent: vi.fn(),
  createEvent: vi.fn(),
}));

vi.mock('../../../../api/events', () => ({
  getMyEvent, updateEvent, createEvent,
  getMyEvents: vi.fn(), deleteEvent: vi.fn(), hideEvent: vi.fn(), showEvent: vi.fn(),
  getPublicEvent: vi.fn(), joinEvent: vi.fn(), leaveEvent: vi.fn(),
  getAttendingEvents: vi.fn(), getPublicEvents: vi.fn(), getFarmerEvents: vi.fn(),
}));

const navigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => navigate,
  useParams: () => ({ id: '5' }),
}));

vi.mock('../../../../core/i18n/useTk', () => ({
  useTk: () => ({ t: (k: string) => k, tk: (k: string) => k }),
}));

import { useEventForm } from '../useEventForm';

const EDIT_DATA = {
  name: 'Wydarzenie', description: null, photos: [],
  date: '2026-07-01', timeFrom: '10:00', timeTo: '', scheduleMode: 'loose', schedule: [],
};

describe('useEventForm — tryb admin (override)', () => {
  beforeEach(() => { vi.clearAllMocks(); getMyEvent.mockResolvedValue(EDIT_DATA); });

  it('wczytanie woła onLoadOverride zamiast getMyEvent', async () => {
    const onLoadOverride = vi.fn().mockResolvedValue(EDIT_DATA);
    const { result } = renderHook(() => useEventForm({ onLoadOverride, redirectTo: '/admin/moderacja' }));
    await waitFor(() => expect(result.current.loadingEdit).toBe(false));
    expect(onLoadOverride).toHaveBeenCalledWith(5);
    expect(getMyEvent).not.toHaveBeenCalled();
  });

  it('submit woła onSubmitOverride zamiast updateEvent', async () => {
    const onSubmitOverride = vi.fn().mockResolvedValue({ id: 5 });
    const { result } = renderHook(() => useEventForm({ onSubmitOverride, redirectTo: '/admin/moderacja' }));
    await waitFor(() => expect(result.current.loadingEdit).toBe(false));
    await act(async () => { await result.current.submit(); });
    expect(onSubmitOverride).toHaveBeenCalled();
    expect(updateEvent).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('/admin/moderacja');
  });
});
```

- [ ] **Step 2: Uruchom — ma NIE przejść.** Run: `cd frontend && npx vitest run src/pages/Account/events/__test/useEventForm.admin.test.ts` → FAIL.

- [ ] **Step 3: Dodaj `options` do `useEventForm`**

W `frontend/src/pages/Account/events/useEventForm.ts`:

(a) Pod importami dodaj typ `EventInput` (jeśli nieimportowany) i interfejs opcji. Zmień import z `api/events`, by zawierał typ wczytania:

```ts
import { createEvent, updateEvent, getMyEvent } from '../../../api/events';
import type { EventEditData } from '../../../api/events'; // jeśli EventEditData jest tu reeksportowany; w przeciwnym razie z właściwego modułu typów
import type { EventInput } from '../../../types/models';
```

> Implementer: sprawdź realne miejsce typów. `getMyEvent` zwraca kształt `EventEditData` (zdefiniowany w backendzie; na froncie odpowiada mu typ użyty przez `api/events.getMyEvent`). Jeśli front nie ma osobnego `EventEditData`, użyj typu zwracanego przez `getMyEvent` (np. `Awaited<ReturnType<typeof getMyEvent>>`) dla `onLoadOverride`. `EventInput` to typ payloadu `updateEvent` — użyj realnego (np. `Parameters<typeof updateEvent>[1]`), nie wymyślaj nowego.

Dodaj interfejs (nad `useEventForm`):

```ts
export interface UseEventFormOptions {
  onLoadOverride?: (id: number) => Promise<Awaited<ReturnType<typeof getMyEvent>>>;
  onSubmitOverride?: (id: number, input: Parameters<typeof updateEvent>[1]) => Promise<{ id: number }>;
  redirectTo?: string;
}
```

(b) Zmień sygnaturę: `export const useEventForm = (options?: UseEventFormOptions) => {`.

(c) W efekcie wczytania zmień `const data = await getMyEvent(editId);` na:

```ts
        const data = await (options?.onLoadOverride ?? getMyEvent)(editId);
```

a w gałęzi błędu wczytania zmień `navigate('/konto/wydarzenia');` na `navigate(options?.redirectTo ?? '/konto/wydarzenia');`.

(d) W `submit`, gałąź zapisu — zmień:

```ts
      const res = isEdit ? await updateEvent(editId!, payload) : await createEvent(payload);
      const msg = tk(res.message);
      if (msg) notifications.show({ color: 'green', message: msg });
      navigate('/konto/wydarzenia');
```

na:

```ts
      if (isEdit && options?.onSubmitOverride) {
        await options.onSubmitOverride(editId!, payload);
      } else {
        const res = isEdit ? await updateEvent(editId!, payload) : await createEvent(payload);
        const msg = tk(res.message);
        if (msg) notifications.show({ color: 'green', message: msg });
      }
      navigate(options?.redirectTo ?? '/konto/wydarzenia');
```

- [ ] **Step 4: Przekaż `options` przez `EventForm`**

W `frontend/src/pages/Account/events/EventForm.tsx`: dodaj opcjonalny prop i przekaż do hooka. Znajdź wywołanie `useEventForm()` i sygnaturę komponentu. Zmień komponent tak, by przyjmował `{ options }: { options?: UseEventFormOptions } = {}` i wołał `useEventForm(options)`. Zaimportuj typ: `import type { UseEventFormOptions } from './useEventForm';`.

- [ ] **Step 5: Uruchom — ma przejść.** Run: `cd frontend && npx vitest run src/pages/Account/events/__test/useEventForm.admin.test.ts` → PASS (2/2).
- [ ] **Step 6: Weryfikacja.** `cd frontend && npx tsc -b && npx eslint src/pages/Account/events/useEventForm.ts src/pages/Account/events/EventForm.tsx src/pages/Account/events/__test/useEventForm.admin.test.ts` → czysto. Ledger.

---

## Task 10: Klient API moderacji wydarzeń + typy

**Files:**
- Modify: `frontend/src/api/moderation.ts`
- Modify: `frontend/src/types/models.ts`

**Interfaces:**
- Consumes: `apiGet`/`apiPost`/`apiSend` (`api/client`), `Page` (`types/models`), kształt wczytania edycji (`EventEditData`) i `EventInput`.
- Produces (w `api/moderation.ts`):
  - `listModerationEvents(visibility: string, q: string, cursor?: string)`
  - `getAdminEvent(id: number)` → `Promise<EventEditData>`
  - `adminUpdateEvent(id: number, input: EventInput)` → `ApiEnvelope<{ id: number }>`
  - `hideEventAdmin(id, reason?)`, `restoreEventAdmin(id, reason?)`, `adminDeleteEvent(id, reason?)`
  - typ `ModerationEvent` w `types/models.ts`; pole `isModerated: boolean` w `MyEvent`.

- [ ] **Step 1: Dodaj typ `ModerationEvent` + `MyEvent.isModerated`**

W `frontend/src/types/models.ts`:

```ts
/** Pozycja listy moderacji wydarzeń (panel admina) — odpowiednik ModerationOffer. */
export interface ModerationEvent {
  id: number;
  title: string;
  organizerId: number;
  organizerName: string | null;
  eventDate: string; // 'YYYY-MM-DD'
  hidden: boolean;
  isModerated: boolean;
  createdAt: string;
}
```

oraz w interfejsie `MyEvent` dodaj po `hidden: boolean;`:

```ts
  isModerated: boolean; // moderated_by IS NOT NULL — wydarzenie zablokowane przez admina
```

- [ ] **Step 2: Dodaj funkcje API**

W `frontend/src/api/moderation.ts` (obok funkcji ofert). Wzór: istniejące `listModerationOffers`/`adminUpdateOffer`/`hideOffer`/`restoreOffer`/`adminDeleteOffer`/`getAdminOffer`. Dodaj import typów (`ModerationEvent`, `EventInput`, kształt edycji) i:

```ts
/** Buduje query-string `?visibility=&q=&cursor=` (pomija puste i visibility='all'). */
const eventsQuery = (visibility: string, q: string, cursor?: string): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (visibility !== 'all') p.set('visibility', visibility);
  if (q.trim()) p.set('q', q.trim());
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** Lista wydarzeń do moderacji (panel admina), stronicowana kursorowo. */
export const listModerationEvents = (visibility: string, q: string, cursor?: string) =>
  apiGet<Page<ModerationEvent>>(`/api/admin/events${eventsQuery(visibility, q, cursor)}`);

/** Pojedyncze wydarzenie do formularza edycji admina. */
export const getAdminEvent = (id: number) => apiGet<EventEditData>(`/api/admin/events/${id}`);

/** Edycja wydarzenia przez admina. */
export const adminUpdateEvent = (id: number, input: EventInput) =>
  apiSend<{ id: number }>('PATCH', `/api/admin/events/${id}`, input);

/** Ukrycie wydarzenia przez admina. */
export const hideEventAdmin = (id: number, reason?: string) =>
  apiPost<{ id: number }>(`/api/admin/events/${id}/hide`, { reason });

/** Przywrócenie wydarzenia przez admina. */
export const restoreEventAdmin = (id: number, reason?: string) =>
  apiPost<{ id: number }>(`/api/admin/events/${id}/restore`, { reason });

/** Twarde usunięcie wydarzenia przez admina. */
export const adminDeleteEvent = (id: number, reason?: string) =>
  apiSend<null>('DELETE', `/api/admin/events/${id}`, { reason });
```

> Implementer: użyj realnego typu wczytania (`EventEditData` lub `Awaited<ReturnType<typeof getMyEvent>>` z `api/events`) i realnego `EventInput`. Nie wymyślaj nazw — sprawdź `api/events.ts`/`types/models.ts`.

- [ ] **Step 3: Weryfikacja.** `cd frontend && npx tsc -b && npx eslint src/api/moderation.ts src/types/models.ts` → czysto. Ledger.

---

## Task 11: Hooki listy i akcji moderacji wydarzeń

**Files:**
- Create: `frontend/src/pages/Admin/moderation/useModerationEvents.ts`
- Create: `frontend/src/pages/Admin/moderation/useModerationEventActions.ts`
- Test: `frontend/src/pages/Admin/moderation/__test/useModerationEvents.test.ts`

**Interfaces:**
- Consumes: `listModerationEvents`, `hideEventAdmin`, `restoreEventAdmin`, `adminDeleteEvent` (T10).
- Produces: `useModerationEvents()` (items/loading/loadingMore/hasMore/loadMore/visibility/setVisibility/query/setQuery/reload) i `useModerationEventActions(reload)` (busyId/hide/restore/remove).

- [ ] **Step 1: Napisz failing test hooka**

Wzór 1:1: `frontend/src/pages/Admin/moderation/__test/useModerationOffers.test.ts`. Utwórz analogiczny test dla `useModerationEvents`, mockując `../../../../api/moderation` (`listModerationEvents`) — sprawdź ładowanie pierwszej strony, debounce szukajki i reload. Skopiuj strukturę z testu ofert, podmieniając nazwę hooka, funkcji API i pole filtra (`visibility` zamiast `status`).

- [ ] **Step 2: Uruchom — ma NIE przejść** (brak modułów).

- [ ] **Step 3: Zaimplementuj `useModerationEvents`** — KLON `useModerationOffers.ts`

Przeczytaj `frontend/src/pages/Admin/moderation/useModerationOffers.ts` i skopiuj 1:1 do `useModerationEvents.ts` z transformacjami:
- `listModerationOffers` → `listModerationEvents`
- `ModerationOffer` → `ModerationEvent`
- pole filtra `status`/`setStatus` (domyślnie `'all'`) → `visibility`/`setVisibility` (domyślnie `'all'`)
- zachowaj debounce szukajki, paginację kursorową, `reload`, obsługę koperty (`apiGet` zwraca `Page<...>` bezpośrednio).

- [ ] **Step 4: Zaimplementuj `useModerationEventActions`** — KLON `useModerationActions.ts`

Przeczytaj `frontend/src/pages/Admin/moderation/useModerationActions.ts` i skopiuj 1:1 do `useModerationEventActions.ts` z transformacjami:
- `hideOffer` → `hideEventAdmin`, `restoreOffer` → `restoreEventAdmin`, `adminDeleteOffer` → `adminDeleteEvent`
- reszta (busyId, runAction, notyfikacje, koperta) bez zmian.

- [ ] **Step 5: Uruchom — ma przejść.** → PASS.
- [ ] **Step 6: Weryfikacja.** `cd frontend && npx tsc -b && npx eslint src/pages/Admin/moderation/useModerationEvents.ts src/pages/Admin/moderation/useModerationEventActions.ts src/pages/Admin/moderation/__test/useModerationEvents.test.ts` → czysto. Ledger.

---

## Task 12: Zakładka „Wydarzenia" w `/admin/moderacja` + wiersz + edycja + i18n + routing

**Files:**
- Create: `frontend/src/pages/Admin/moderation/ModerationEventRow.tsx`
- Create: `frontend/src/pages/Admin/moderation/AdminEventEditPage.tsx`
- Modify: `frontend/src/pages/Admin/moderation/AdminModerationPage.tsx`
- Modify: `frontend/src/core/router.tsx`
- Modify: `frontend/src/core/locale/locale.ts`

**Interfaces:**
- Consumes: `useModerationEvents`/`useModerationEventActions` (T11), istniejący `ModerationActionModal`, `getAdminEvent`+`adminUpdateEvent` (T10), `EventForm` z `options` (T9), `ModerationEvent` (T10).

- [ ] **Step 1: `ModerationEventRow`** — KLON `ModerationOfferRow.tsx`

Przeczytaj `frontend/src/pages/Admin/moderation/ModerationOfferRow.tsx` i utwórz `ModerationEventRow.tsx` z transformacjami:
- typ propa `ModerationOffer` → `ModerationEvent`
- pola: zamiast `status`/`archivedReason` pokaż `eventDate` (data wydarzenia) i znacznik `hidden`/`isModerated`; `sellerName` → `organizerName`
- akcja „Edytuj" nawiguje do `/admin/moderacja/wydarzenia/${event.id}/edycja` (zamiast `.../oferty/...`)
- akcje hide/restore/remove wołają callbacki przekazane z rodzica (jak w wierszu ofert); badge „zablokowane" gdy `isModerated`
- i18n pod `admin.moderation.*` (patrz Step 4) — żadnych hardcodów.

- [ ] **Step 2: `AdminEventEditPage`** — analog `AdminOfferEditPage.tsx`

Utwórz `frontend/src/pages/Admin/moderation/AdminEventEditPage.tsx`:

```tsx
import { EventForm } from '../../Account/events/EventForm';
import { adminUpdateEvent, getAdminEvent } from '../../../api/moderation';

/** Edycja wydarzenia przez administrację — ten sam formularz co rolnik, inny odczyt + zapis + powrót. */
export const AdminEventEditPage = () => (
  <EventForm
    options={{
      onLoadOverride: getAdminEvent,
      onSubmitOverride: (id, input) => adminUpdateEvent(id, input).then((r) => r.data ?? { id }),
      redirectTo: '/admin/moderacja',
    }}
  />
);
```

> Implementer: jeśli `EventForm` nie eksportuje się jako nazwany `EventForm`, dostosuj import do realnej nazwy/eksportu. `getAdminEvent` zwraca `EventEditData` bezpośrednio (apiGet rozpakowuje `.data`) — bez `.then(r => r.data)`.

- [ ] **Step 3: Wypełnij zakładkę „events" w `AdminModerationPage`**

W `frontend/src/pages/Admin/moderation/AdminModerationPage.tsx` zastąp placeholder zakładki `events` (dziś `<Text c="dimmed">{t('admin.soon')}</Text>`) realną listą — analogicznie do zakładki `offers`: użyj `useModerationEvents` + `useModerationEventActions`, filtr widoczności (Select: all/visible/hidden/moderated), szukajka, lista `ModerationEventRow`, „Pokaż więcej", oraz reużyty `ModerationActionModal` (stan akcji + powód). Wzoruj się 1:1 na istniejącej obsłudze zakładki `offers` w tym samym pliku (ten sam modal, ten sam wzorzec stanu `pending`/`busyId`).

- [ ] **Step 4: i18n**

W `frontend/src/core/locale/locale.ts`, pod `admin.moderation.*`, dodaj klucze dla wydarzeń (wzór: istniejące klucze ofert w tym samym bloku). Minimalnie:
- filtr widoczności: `admin.moderation.events.visibility.{all,visible,hidden,moderated}` → „Wszystkie" / „Widoczne" / „Ukryte" / „Zablokowane przez admina"
- etykiety wiersza/akcji wydarzeń, jeśli różne od ofert (np. nagłówek listy, placeholder szukajki) — dodaj brakujące, reużyj wspólne (akcje hide/restore/delete/edit, modal) jeśli już istnieją.
Żadnych tekstów na sztywno; zachowaj polskie znaki.

- [ ] **Step 5: Routing**

W `frontend/src/core/router.tsx`: zaimportuj `AdminEventEditPage` i dodaj trasę obok `moderacja/oferty/:id/edycja`:

```tsx
{ path: 'moderacja/wydarzenia/:id/edycja', element: <AdminEventEditPage /> },
```

- [ ] **Step 6: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Admin/moderation/ModerationEventRow.tsx src/pages/Admin/moderation/AdminEventEditPage.tsx src/pages/Admin/moderation/AdminModerationPage.tsx src/core/router.tsx && npx vitest run`
Expected: tsc + eslint czyste; testy PASS. **FAZA 2 GOTOWA.** Ledger + weryfikacja autora w przeglądarce (lista wydarzeń, edycja, ukryj/przywróć/usuń, powiadomienie u rolnika).

---

# FAZA 3 — Panel rolnika

## Task 13: `isModerated` w `list_my_events` + baner + blokada „Pokaż" w `MyEventsList`

**Files:**
- Modify: `backend/src/query/events/event_select.ts` (pole `isModerated` w `EventListItem`/`EventDbRow`/`mapEventRow`)
- Modify: `backend/src/query/events/list_my_events.ts` (SELECT `isModerated`)
- Test: `backend/src/query/events/__test/list_my_events_moderated.test.ts`
- Modify: `frontend/src/types/models.ts` (już zrobione w T10 — `MyEvent.isModerated`)
- Modify: `frontend/src/pages/Account/events/MyEventsList.tsx` (baner + `disabled`)
- Modify: `frontend/src/core/locale/locale.ts` (klucz banera)

**Interfaces:**
- Produces: `EventListItem.isModerated: boolean`; `list_my_events` zwraca to pole; `MyEventsList` pokazuje baner + blokuje przycisk „Pokaż" przy `isModerated`.

- [ ] **Step 1: Napisz failing test (integracyjny) dla `list_my_events`**

Utwórz `backend/src/query/events/__test/list_my_events_moderated.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { pool } from '../../../db/pool';
import { list_my_events } from '../list_my_events';

let createdId: number | null = null;
afterEach(async () => {
  if (createdId !== null) { await pool.execute(`DELETE FROM events WHERE id=?`, [createdId]); createdId = null; }
});

describe('list_my_events — isModerated', () => {
  it('zwraca isModerated=true dla wydarzenia z moderated_by', async () => {
    const [[org]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    const [[admin]] = (await pool.query(`SELECT id FROM users WHERE role='admin' LIMIT 1`)) as [{ id: number }[], unknown];
    if (!org || !admin) throw new Error('Brak konta w bazie dev');
    const [r] = (await pool.execute(
      `INSERT INTO events (organizer_id, title, event_date, schedule_mode, schedule, hidden_at, moderated_by)
       VALUES (?, 'Zamoderowane', CURDATE(), 'loose', '[]', NOW(), ?)`,
      [org.id, admin.id],
    )) as [{ insertId: number }, unknown];
    createdId = r.insertId;

    const list = await list_my_events(org.id);
    const found = list.find((e) => e.id === createdId);
    expect(found).toBeDefined();
    expect(found!.isModerated).toBe(true);
  });
});
```

- [ ] **Step 2: Uruchom — ma NIE przejść** (TS: `isModerated` nie istnieje na `EventListItem` / asercja fałszywa).

- [ ] **Step 3: Dodaj `isModerated` w `event_select.ts`**

W `backend/src/query/events/event_select.ts`:
- w `interface EventListItem` po `hidden: boolean;` dodaj:
  ```ts
  isModerated: boolean; // moderated_by IS NOT NULL — zablokowane przez admina
  ```
- w `interface EventDbRow` po `hidden: 0 | 1;` dodaj:
  ```ts
  isModerated: 0 | 1;
  ```
- w `mapEventRow` po `hidden: Boolean(r.hidden),` dodaj:
  ```ts
  isModerated: Boolean(r.isModerated),
  ```

- [ ] **Step 4: Dołóż kolumnę w `list_my_events.ts`**

W zapytaniu `list_my_events`, po `(e.hidden_at IS NOT NULL) AS hidden,` dodaj:

```sql
            (e.moderated_by IS NOT NULL) AS isModerated,
```

> Uwaga: inne miejsca budujące `EventDbRow`/wołające `mapEventRow` (np. listy publiczne) mogą teraz wymagać tej kolumny w SELECT, bo `mapEventRow` ją czyta. Jeśli `mapEventRow` jest współdzielony, dla zapytań bez `isModerated` MySQL zwróci `undefined` → `Boolean(undefined)=false` (OK), ale TypeScript może wymagać aliasu. Implementer: jeśli `tsc`/test publicznych list zaczną zgłaszać brak, dołóż `(e.moderated_by IS NOT NULL) AS isModerated` także tam, gdzie `mapEventRow` jest używany na surowych wierszach events. Zweryfikuj `npx vitest run` całością.

- [ ] **Step 5: Uruchom — ma przejść.** Run: `cd backend && npx vitest run src/query/events/__test/list_my_events_moderated.test.ts` → PASS. Następnie `npx vitest run` (regresja list publicznych).

- [ ] **Step 6: Baner + blokada w `MyEventsList`**

W `frontend/src/pages/Account/events/MyEventsList.tsx`. Wzór: `frontend/src/pages/Account/offer/OffersList.tsx` (baner `offers.list.moderatedBanner` + `disabled={offer.isModerated}` na „Przywróć"). Dla wydarzeń:
- gdy `event.isModerated` — pokaż `Alert color="tomato" variant="light"` z tekstem klucza (Step 7),
- na przycisku „Pokaż" (odkrycie ukrytego) ustaw `disabled={event.isModerated}` (rolnik nie odkryje zablokowanego — spójnie z backendowym lockiem z Task 3). „Ukryj", „Edytuj", „Usuń" pozostają dostępne (półlock: edycja wolna).

- [ ] **Step 7: i18n banera**

W `frontend/src/core/locale/locale.ts`, pod kluczem modułu wydarzeń (ten sam, którego używa `MyEventsList`), dodaj klucz banera, np.:

```ts
moderatedBanner: 'To wydarzenie zostało zablokowane przez administrację. Możesz je edytować, ale nie odkryjesz go ponownie — w razie pytań napisz do administracji.',
```

(Umieść pod właściwym kluczem głównym modułu — sprawdź, jak `MyEventsList` woła `t(...)`.)

- [ ] **Step 8: Weryfikacja**

Run: `cd backend && npx tsc --noEmit && npx vitest run` oraz `cd frontend && npx tsc -b && npx eslint src/pages/Account/events/MyEventsList.tsx && npx vitest run`
Expected: wszystko czyste/PASS. **FAZA 3 GOTOWA.** Ledger + weryfikacja autora w przeglądarce.

---

## Self-Review (autor planu)

**Spec coverage (vs umbrella spec 02c + decyzje):**
- Przeglądarka wydarzeń (lista bez guardu) → Task 4. ✅
- Edycja admina bez guardu + wczytanie bez guardu → Task 5 (+ trasa T8, front T9/T13). ✅
- Ukryj/przywróć moderacyjnie z dokładnym przywróceniem → Task 1 (DDL) + Task 6. ✅
- Twarde usunięcie → Task 7. ✅
- Trasy `/api/admin/events/*` + powiadomienia kanałem A → Task 8. ✅
- Półlock (rolnik edytuje, nie odkryje) → Task 3 (backend) + Task 13 (front blokada „Pokaż"). ✅
- Reużycie formularza (parametryzacja) → Task 9 + Task 13 reuse. ✅
- Panel admina (zakładka, wiersz, modal, edycja) → Task 11/12. ✅
- Baner u rolnika + `isModerated` → Task 13. ✅
- i18n bez hardcodów → Task 12/13. ✅

**Placeholder scan:** kod podany dla wszystkich nietrywialnych/odmiennych części; pure-mirrory (admin_delete_event, hooki front, wiersz, edit page) mają wskazany konkretny plik-wzorzec C1 + dokładną tabelę transformacji (implementer czyta realny, zrecenzowany plik). Brak „TBD/TODO".

**Type consistency:** `AdminEditCtx` reużyty z `admin_update_offer.js`; `moderate_*_event` zwracają `{ id, organizerId, title }` — trasy T8 czytają `env.data.organizerId`/`title`; `list_all_events` → `ModerationEventRow` (back) ↔ `ModerationEvent` (front, T10) spójne; `EventVisibilityFilter` spójny back (T4) ↔ query front (T10). `admin_get_event` → `EventEditData` ↔ `getAdminEvent` ↔ `onLoadOverride` (T9). `createEventSchema` użyty w PATCH (T8) zgodnie z trasą rolnika.

**Otwarte do uwagi implementera/recenzenta:** dokładny typ `EventInput`/`EventEditData` na froncie (użyć realnych z `api/events`/`types/models`, nie wymyślać) — zaznaczone w T9/T10. Współdzielony `mapEventRow` może wymagać aliasu `isModerated` w listach publicznych — zaznaczone w T13 Step 4.
