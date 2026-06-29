# Moduł 2B2 — Zgłoszenia treści — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dać zalogowanym użytkownikom zgłaszanie nieodpowiednich ofert/wydarzeń/opinii, a adminowi grupowaną kolejkę zgłoszeń z reakcją (reużycie moderacji B1/C) i ręcznym domknięciem — domyka Punkt 2.

**Architecture:** Nowa polimorficzna tabela `reports` (offer/event/review). Backend: `POST /api/reports` (zalogowany) + trasy admina `/api/admin/reports/*` (grupowana lista, zgłoszenia grupy, domknięcie, licznik otwartych). Reakcja admina reużywa istniejących endpointów moderacji (C1/C2/B1). Front: wspólny `ReportButton`+`ReportModal` na stronie oferty/wydarzenia/karcie opinii; osobna pozycja nawigacji „Zgłoszenia" z plakietką + strona kolejki.

**Tech Stack:** Express + mysql2 (surowy SQL) + TypeScript; React + Vite + Mantine + TypeScript; zod; i18next; Vitest.

## Global Constraints

- Arrow functions wszędzie (`const fn = () => {}`), backend i frontend.
- Testy w katalogach `__test/` współlokowanych, pliki `*.test.ts`.
- i18n: żadnych stringów w JSX; klucze `reports.*` (front klient), `admin.reports.*` (panel), `api.reports.*` (komunikaty). Teksty z `{{count}}` przez interpolację.
- Modale: wspólny `forestModalHeaderStyles` (`frontend/src/components/forestModalStyles.ts`).
- Logika w hookach, widok w komponentach.
- Surowy SQL przez pulę mysql2 (`pool`/connection), BEZ ORM; named params `:x`.
- Zgłaszanie: trasa `POST /api/reports` przez `[requireAuth, forbidAdmin]`. Trasy panelu przez `...adminOnly` (`[requireAuth, requireAdmin]`).
- **Bez migracji `audit_log`** — domknięcie zgłoszenia nieaudytowane; akcje moderacyjne (reużyte) i tak audytowane.
- Polimorfizm: `content_type ENUM('offer','event','review')` + `content_id` (BEZ FK do treści).
- `reports.reporter_id` / `resolved_by` → `ON DELETE SET NULL`.
- Dedup egzekwowany w aplikacji: jeden **otwarty** raport na `(reporter_id, content_type, content_id)`.
- Commity: autor robi je ręcznie (kroki „Commit" informacyjne; przy pracy z autorem-człowiekiem commit zostawiamy autorowi).

**Spec:** `docs/superpowers/specs/2026-06-25-panel-admina-02b2-zgloszenia-tresci-design.md`

---

## Wzorzec testów backendu (OBOWIĄZUJE)

Testy integracyjne na bazie dev `prosto_z_pola_dev`, `fileParallelism: false`. Konwencje z repo (`moderate_offer.test.ts`, `admin_delete_reviews.test.ts`):
- Bezpośrednio `pool` (`pool.query`/`pool.execute`), BEZ supertest/`app` (testów tras NIE piszemy — w repo ich nie ma).
- Koperta `ApiEnvelope` ma `error: boolean` → sukces `expect(env.error).toBe(false)`, błąd `.toBe(true)`.
- Admina-aktora bierzemy z seedu `tester@prostozpola.local`.
- Dane testowe: tymczasowi userzy + treści wstawiane wprost; sprzątanie w `afterEach`.

Wspólny prolog do plików testowych query (wklej na górze, dopasuj importy):

```ts
import { pool } from '../../../db/pool';

let seq = 0;
const tmpUser = async (role: 'farmer' | 'customer'): Promise<number> => {
  seq += 1;
  const tag = `b2_${role}_${seq}_${Date.now()}`;
  const [r] = await pool.execute(
    `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, farm_name, email_verified_at)
     VALUES (?, 'x', ?, ?, ?, ?, NOW())`,
    [`${tag}@b2.local`, role, tag, tag, role === 'farmer' ? `Gospodarstwo ${tag}` : null],
  );
  return (r as { insertId: number }).insertId;
};
/** Wstawia minimalną aktywną ofertę danego rolnika; zwraca jej id. */
const tmpOffer = async (sellerId: number): Promise<number> => {
  const [[cat]] = (await pool.query(`SELECT id FROM categories LIMIT 1`)) as [{ id: number }[], unknown];
  const [[unit]] = (await pool.query(`SELECT id FROM units LIMIT 1`)) as [{ id: number }[], unknown];
  const [r] = await pool.execute(
    `INSERT INTO offers (seller_id, category_id, title, unit_id, pickup_crate, pickup_self_harvest, status)
     VALUES (?, ?, '__b2_offer__', ?, 1, 0, 'active')`,
    [sellerId, cat.id, unit.id],
  );
  return (r as { insertId: number }).insertId;
};
const insertReport = async (
  reporterId: number | null, contentType: string, contentId: number,
  reason = 'spam', status = 'open', comment: string | null = null,
): Promise<number> => {
  const [r] = await pool.execute(
    `INSERT INTO reports (reporter_id, content_type, content_id, reason, comment, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [reporterId, contentType, contentId, reason, comment, status],
  );
  return (r as { insertId: number }).insertId;
};
const seedAdminId = async (): Promise<number> => {
  const [[u]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  if (!u) throw new Error('seed tester@ missing');
  return u.id;
};
const cleanup = async () => {
  await pool.execute(`DELETE FROM reports WHERE content_id IN (SELECT id FROM offers WHERE title='__b2_offer__')`);
  await pool.execute(`DELETE FROM offers WHERE title='__b2_offer__'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%@b2.local'`);
};
```

> Uwaga: `reports` nie ma FK do treści, więc kasując oferty trzeba najpierw posprzątać raporty (kolejność w `cleanup`). Raporty zostawione bez treści są nieszkodliwe, ale czyścimy dla higieny.

---

# FAZA 1 — Backend rdzeń (zgłaszanie)

### Task 1: Tabela `reports` (schema + migracja dev)

**Files:**
- Modify: `backend/db/schema.sql` (nowa tabela, po `reviews`)

**Interfaces:**
- Produces: tabela `reports` (kolumny wg spec §2).

- [ ] **Step 1: Dodaj tabelę do `schema.sql`**

W `backend/db/schema.sql`, po definicji tabeli `reviews` (a przed `events` lub w sekcji moderacji), dodaj:

```sql
-- ------------------------------------------------------------
--  REPORTS (zgłoszenia treści przez użytkowników — moduł 2B2)
--  Polimorficzne (offer/event/review). Reakcja admina reużywa moderacji C/B1.
-- ------------------------------------------------------------
CREATE TABLE reports (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reporter_id   BIGINT UNSIGNED NULL,                            -- NULL = zgłaszający usunął konto (zgłoszenie zostaje)
  content_type  ENUM('offer','event','review') NOT NULL,
  content_id    BIGINT UNSIGNED NOT NULL,                        -- polimorficzne, BEZ FK
  reason        ENUM('spam','fraud','offensive','misleading','other') NOT NULL,
  comment       VARCHAR(500)    NULL,
  status        ENUM('open','resolved','dismissed') NOT NULL DEFAULT 'open',
  resolved_by   BIGINT UNSIGNED NULL,                            -- admin, który domknął
  created_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at   TIMESTAMP       NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_id)
      REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_reports_resolver FOREIGN KEY (resolved_by)
      REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_reports_content (content_type, content_id, status),
  KEY idx_reports_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

- [ ] **Step 2: Zastosuj migrację na bazie dev**

Run:
```bash
PW=$(grep MYSQL_PASSWORD backend/.env | cut -d= -f2-)
mysql -uroot -p"$PW" prosto_z_pola_dev -e "CREATE TABLE reports (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, reporter_id BIGINT UNSIGNED NULL, content_type ENUM('offer','event','review') NOT NULL, content_id BIGINT UNSIGNED NOT NULL, reason ENUM('spam','fraud','offensive','misleading','other') NOT NULL, comment VARCHAR(500) NULL, status ENUM('open','resolved','dismissed') NOT NULL DEFAULT 'open', resolved_by BIGINT UNSIGNED NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, resolved_at TIMESTAMP NULL, PRIMARY KEY (id), CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_id) REFERENCES users (id) ON DELETE SET NULL, CONSTRAINT fk_reports_resolver FOREIGN KEY (resolved_by) REFERENCES users (id) ON DELETE SET NULL, KEY idx_reports_content (content_type, content_id, status), KEY idx_reports_status_created (status, created_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;"
```
Expected: brak błędu. Weryfikacja: `SHOW TABLES LIKE 'reports';` → 1 wiersz.

- [ ] **Step 3: Weryfikacja tsc (bez zmian w TS, sanity)**

Run: `cd backend && npx tsc --noEmit -p .`
Expected: czysto.

- [ ] **Step 4: Commit**

```bash
git add backend/db/schema.sql
git commit -m "feat(reports): tabela reports (zgłoszenia treści)"
```

---

### Task 2: Schemat walidacji `createReportSchema`

**Files:**
- Modify: `backend/src/config/schemas.ts`
- Test: `backend/src/config/__test/report-schema.test.ts`

**Interfaces:**
- Produces: `createReportSchema` (zod) + typ `CreateReportInput`. Pola: `contentType: 'offer'|'event'|'review'`, `contentId: number(int,pos)`, `reason: 'spam'|'fraud'|'offensive'|'misleading'|'other'`, `comment?: string(≤500)`.

- [ ] **Step 1: Napisz failujący test**

`backend/src/config/__test/report-schema.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { createReportSchema } from '../schemas';

describe('createReportSchema', () => {
  it('akceptuje poprawne zgłoszenie', () => {
    expect(createReportSchema.safeParse({ contentType: 'offer', contentId: 5, reason: 'spam' }).success).toBe(true);
    expect(createReportSchema.safeParse({ contentType: 'review', contentId: 9, reason: 'other', comment: 'x' }).success).toBe(true);
  });
  it('odrzuca zły typ treści / powód', () => {
    expect(createReportSchema.safeParse({ contentType: 'user', contentId: 1, reason: 'spam' }).success).toBe(false);
    expect(createReportSchema.safeParse({ contentType: 'offer', contentId: 1, reason: 'nope' }).success).toBe(false);
  });
  it('odrzuca contentId niedodatnie i za długi komentarz', () => {
    expect(createReportSchema.safeParse({ contentType: 'offer', contentId: 0, reason: 'spam' }).success).toBe(false);
    expect(createReportSchema.safeParse({ contentType: 'offer', contentId: 1, reason: 'spam', comment: 'a'.repeat(501) }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/config/__test/report-schema.test.ts`
Expected: FAIL (brak `createReportSchema`).

- [ ] **Step 3: Dodaj schemat w `schemas.ts`**

```ts
export const reportReasons = ['spam', 'fraud', 'offensive', 'misleading', 'other'] as const;
export const reportContentTypes = ['offer', 'event', 'review'] as const;

export const createReportSchema = z.object({
  contentType: z.enum(reportContentTypes, { message: 'api.validation.report.contentType' }),
  contentId: z.number().int().positive({ message: 'api.validation.report.contentId' }),
  reason: z.enum(reportReasons, { message: 'api.validation.report.reason' }),
  comment: z.string().max(500, 'api.validation.report.commentMax').optional(),
});
export type CreateReportInput = z.infer<typeof createReportSchema>;
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/config/__test/report-schema.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/config/schemas.ts backend/src/config/__test/report-schema.test.ts
git commit -m "feat(reports): createReportSchema (walidacja zgłoszenia)"
```

---

### Task 3: `create_report` (walidacja treści + blok właściciela + dedup)

**Files:**
- Create: `backend/src/query/reports/create_report.ts`
- Test: `backend/src/query/reports/__test/create_report.test.ts`

**Interfaces:**
- Consumes: `CreateReportInput`; `ok`/`fail`/`ApiEnvelope`.
- Produces: `create_report(input: CreateReportInput, reporterId: number): Promise<ApiEnvelope<{ id: number } | null>>`.
  - Walidacja istnienia treści w tabeli wg `contentType` (offers/events/reviews po `content_id`). Brak → `fail('api.reports.contentNotFound')`.
  - Ustala właściciela: offer→`seller_id`, event→`organizer_id`, review→`author_id`. Gdy `reporterId === owner` → `fail('api.reports.ownContent')`.
  - Dedup: istnieje OTWARTE zgłoszenie `(reporterId, contentType, contentId, status='open')` → `fail('api.reports.alreadyReported')`.
  - INSERT (status 'open'); zwraca `ok('api.reports.created', { id })`.

- [ ] **Step 1: Napisz failujący test** (wklej wspólny prolog)

`backend/src/query/reports/__test/create_report.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { create_report } from '../create_report';
// + wspólny prolog (pool, tmpUser, tmpOffer, insertReport, cleanup)

describe('create_report', () => {
  afterEach(cleanup);

  it('tworzy zgłoszenie oferty przez obcego usera', async () => {
    const seller = await tmpUser('farmer');
    const reporter = await tmpUser('customer');
    const offerId = await tmpOffer(seller);
    const env = await create_report({ contentType: 'offer', contentId: offerId, reason: 'spam' }, reporter);
    expect(env.error).toBe(false);
    expect(env.data?.id).toBeGreaterThan(0);
  });

  it('blokuje zgłoszenie własnej treści', async () => {
    const seller = await tmpUser('farmer');
    const offerId = await tmpOffer(seller);
    const env = await create_report({ contentType: 'offer', contentId: offerId, reason: 'spam' }, seller);
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.reports.ownContent');
  });

  it('odrzuca nieistniejącą treść', async () => {
    const reporter = await tmpUser('customer');
    const env = await create_report({ contentType: 'offer', contentId: 2_000_000_000, reason: 'spam' }, reporter);
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.reports.contentNotFound');
  });

  it('dedup: drugie otwarte zgłoszenie tej samej treści → błąd', async () => {
    const seller = await tmpUser('farmer');
    const reporter = await tmpUser('customer');
    const offerId = await tmpOffer(seller);
    await create_report({ contentType: 'offer', contentId: offerId, reason: 'spam' }, reporter);
    const env = await create_report({ contentType: 'offer', contentId: offerId, reason: 'fraud' }, reporter);
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.reports.alreadyReported');
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/query/reports/__test/create_report.test.ts`
Expected: FAIL (moduł nie istnieje).

- [ ] **Step 3: Utwórz `create_report.ts`**

```ts
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { CreateReportInput } from '../../config/schemas.js';

const OWNER_SQL: Record<CreateReportInput['contentType'], string> = {
  offer: 'SELECT seller_id AS owner FROM offers WHERE id = :id',
  event: 'SELECT organizer_id AS owner FROM events WHERE id = :id',
  review: 'SELECT author_id AS owner FROM reviews WHERE id = :id',
};

/**
 * Tworzy zgłoszenie treści (offer/event/review). Waliduje istnienie treści, blokuje
 * zgłoszenie własnej treści i deduplikuje (jedno OTWARTE zgłoszenie na parę reporter+treść).
 */
export const create_report = async (
  input: CreateReportInput,
  reporterId: number,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  // 1. Istnienie treści + właściciel.
  const [ownerRows] = await pool.execute<RowDataPacket[]>(OWNER_SQL[input.contentType], { id: input.contentId });
  const ownerRow = ownerRows[0] as { owner: number | null } | undefined;
  if (!ownerRow) return fail('api.reports.contentNotFound');

  // 2. Blok własnej treści.
  if (ownerRow.owner === reporterId) return fail('api.reports.ownContent');

  // 3. Dedup (otwarte zgłoszenie tej pary).
  const [dup] = await pool.execute<RowDataPacket[]>(
    `SELECT 1 FROM reports
      WHERE reporter_id = :reporterId AND content_type = :ct AND content_id = :cid AND status = 'open'
      LIMIT 1`,
    { reporterId, ct: input.contentType, cid: input.contentId },
  );
  if (dup.length > 0) return fail('api.reports.alreadyReported');

  // 4. Insert.
  const [res] = await pool.execute<ResultSetHeader>(
    `INSERT INTO reports (reporter_id, content_type, content_id, reason, comment)
     VALUES (:reporterId, :ct, :cid, :reason, :comment)`,
    { reporterId, ct: input.contentType, cid: input.contentId, reason: input.reason, comment: input.comment?.trim() || null },
  );
  return ok('api.reports.created', { id: res.insertId });
};
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/query/reports/__test/create_report.test.ts`
Expected: PASS (4/4).

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/reports/create_report.ts backend/src/query/reports/__test/create_report.test.ts
git commit -m "feat(reports): create_report (walidacja treści + blok właściciela + dedup)"
```

---

### Task 4: Trasa `POST /api/reports`

**Files:**
- Create: `backend/src/routes/reports_api.ts`
- Modify: `backend/src/server.ts` (montaż routera)
- (Brak testu trasy — repo nie ma supertest; logika pokryta w Task 3.)

**Interfaces:**
- Consumes: `create_report`, `createReportSchema`, `requireAuth`, `forbidAdmin`, `validationFields`, `fail`.
- Produces: `POST /api/reports` (`[requireAuth, forbidAdmin]`).

- [ ] **Step 1: Utwórz `reports_api.ts`**

Wzór: istniejący router (np. `reviews_api.ts`) co do importów (`Router`, `requireAuth`, `forbidAdmin`, `logger`, `fail`, `validationFields`).

```ts
import { Router } from 'express';
import { requireAuth, forbidAdmin } from '../middleware/require-auth.js';
import { fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { validationFields } from '../lib/validation.js';
import { createReportSchema } from '../config/schemas.js';
import { create_report } from '../query/reports/create_report.js';

export const reportsApi = Router();

/** POST /api/reports — zgłoszenie treści przez zalogowanego użytkownika (nie admina). */
reportsApi.post('/', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const parsed = createReportSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    }
    const env = await create_report(parsed.data, req.user!.id);
    if (env.error) return res.status(400).json(env);
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /api/reports', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 2: Zamontuj router w `server.ts`**

Dodaj import i `app.use` obok innych (np. po `reviewsApi`):

```ts
import { reportsApi } from './routes/reports_api.js';
// ...
app.use('/api/reports', reportsApi);
```

- [ ] **Step 3: Build + pełna suita backendu**

Run: `cd backend && npx tsc --noEmit -p . && npx vitest run`
Expected: tsc czysto; testy PASS (4 znane faile `send_message.test.ts` = artefakt dev, nie z B2).

- [ ] **Step 4: Commit**

```bash
git add backend/src/routes/reports_api.ts backend/src/server.ts
git commit -m "feat(reports): trasa POST /api/reports"
```

---

# FAZA 2 — Backend kolejka (admin)

### Task 5: `list_reports_grouped` (grupowana lista)

**Files:**
- Create: `backend/src/query/reports/list_reports_grouped.ts`
- Test: `backend/src/query/reports/__test/list_reports_grouped.test.ts`

**Interfaces:**
- Consumes: `clampLimit` (`../reservations/reservation_select.js`); `encodeCursor`, `Cursor`, `Page` (`../../lib/cursor.js`).
- Produces:
  - `type ReportStatusFilter = 'open' | 'resolved' | 'dismissed' | 'all'`.
  - `interface ReportGroup { contentType: 'offer'|'event'|'review'; contentId: number; count: number; openCount: number; reasons: Record<'spam'|'fraud'|'offensive'|'misleading'|'other', number>; latestAt: string; title: string | null; ownerName: string | null }` (`title`/`ownerName` = null gdy treść niedostępna).
  - `list_reports_grouped(status: ReportStatusFilter, cursor: Cursor | null, limit?: number): Promise<Page<ReportGroup>>`.

- [ ] **Step 1: Napisz failujący test** (wspólny prolog)

`backend/src/query/reports/__test/list_reports_grouped.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { list_reports_grouped } from '../list_reports_grouped';
// + wspólny prolog (pool, tmpUser, tmpOffer, insertReport, cleanup)

describe('list_reports_grouped', () => {
  afterEach(cleanup);

  it('grupuje per treść z licznikiem, rozkładem powodów i metadanymi', async () => {
    const seller = await tmpUser('farmer');
    const r1 = await tmpUser('customer');
    const r2 = await tmpUser('customer');
    const offerId = await tmpOffer(seller);
    await insertReport(r1, 'offer', offerId, 'fraud', 'open');
    await insertReport(r2, 'offer', offerId, 'spam', 'open');

    const page = await list_reports_grouped('open', null);
    const grp = page.items.find((g) => g.contentType === 'offer' && g.contentId === offerId);
    expect(grp).toBeTruthy();
    expect(grp!.count).toBe(2);
    expect(grp!.openCount).toBe(2);
    expect(grp!.reasons.fraud).toBe(1);
    expect(grp!.reasons.spam).toBe(1);
    expect(grp!.title).toBe('__b2_offer__');
    expect(typeof grp!.ownerName).toBe('string');
  });

  it('treść niedostępna → title/ownerName null', async () => {
    const r1 = await tmpUser('customer');
    await insertReport(r1, 'offer', 2_000_000_000, 'spam', 'open');
    const page = await list_reports_grouped('open', null);
    const grp = page.items.find((g) => g.contentId === 2_000_000_000);
    expect(grp).toBeTruthy();
    expect(grp!.title).toBeNull();
    expect(grp!.ownerName).toBeNull();
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/query/reports/__test/list_reports_grouped.test.ts`
Expected: FAIL (moduł nie istnieje).

- [ ] **Step 3: Utwórz `list_reports_grouped.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export type ReportStatusFilter = 'open' | 'resolved' | 'dismissed' | 'all';
type ContentType = 'offer' | 'event' | 'review';
type Reason = 'spam' | 'fraud' | 'offensive' | 'misleading' | 'other';

export interface ReportGroup {
  contentType: ContentType;
  contentId: number;
  count: number;
  openCount: number;
  reasons: Record<Reason, number>;
  latestAt: string;
  title: string | null;
  ownerName: string | null;
}

interface GroupRow extends RowDataPacket {
  content_type: ContentType;
  content_id: number;
  cnt: number;
  openCnt: number;
  spam: number; fraud: number; offensive: number; misleading: number; other: number;
  latestAt: string | Date;
  maxId: number;
}

/** SQL zwracający metadane treści (title + ownerName) per typ — batch po id. */
const META_SQL: Record<ContentType, (placeholders: string) => string> = {
  offer: (p) => `SELECT o.id, o.title AS title, u.display_name AS ownerName
                   FROM offers o JOIN users u ON u.id = o.seller_id WHERE o.id IN (${p})`,
  event: (p) => `SELECT e.id, e.title AS title, u.display_name AS ownerName
                   FROM events e JOIN users u ON u.id = e.organizer_id WHERE e.id IN (${p})`,
  review: (p) => `SELECT rv.id, rv.comment AS title, u.display_name AS ownerName
                   FROM reviews rv LEFT JOIN users u ON u.id = rv.author_id WHERE rv.id IN (${p})`,
};

const fetchMeta = async (type: ContentType, ids: number[]): Promise<Map<number, { title: string | null; ownerName: string | null }>> => {
  const map = new Map<number, { title: string | null; ownerName: string | null }>();
  if (ids.length === 0) return map;
  const placeholders = ids.map((_, i) => `:m${i}`).join(', ');
  const params = Object.fromEntries(ids.map((id, i) => [`m${i}`, id]));
  const [rows] = await pool.execute<RowDataPacket[]>(META_SQL[type](placeholders), params);
  for (const r of rows as { id: number; title: string | null; ownerName: string | null }[]) {
    map.set(r.id, { title: r.title, ownerName: r.ownerName });
  }
  return map;
};

export const list_reports_grouped = async (
  status: ReportStatusFilter,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<ReportGroup>> => {
  const lim = clampLimit(limit);
  const params: Record<string, unknown> = {};
  const whereParts: string[] = [];
  if (status !== 'all') { whereParts.push('status = :status'); params.status = status; }
  const where = whereParts.length ? ` WHERE ${whereParts.join(' AND ')}` : '';

  // Kursor na (latestAt, maxId) — HAVING, bo to agregaty.
  let having = '';
  if (cursor) {
    having = ` HAVING latestAt < :cv OR (latestAt = :cv AND maxId < :cid)`;
    params.cv = new Date(cursor.value);
    params.cid = cursor.id;
  }

  const [rows] = await pool.execute<GroupRow[]>(
    `SELECT content_type, content_id,
            COUNT(*) AS cnt,
            SUM(status = 'open') AS openCnt,
            SUM(reason = 'spam') AS spam,
            SUM(reason = 'fraud') AS fraud,
            SUM(reason = 'offensive') AS offensive,
            SUM(reason = 'misleading') AS misleading,
            SUM(reason = 'other') AS other,
            MAX(created_at) AS latestAt,
            MAX(id) AS maxId
       FROM reports${where}
      GROUP BY content_type, content_id${having}
      ORDER BY latestAt DESC, maxId DESC
      LIMIT ${lim + 1}`,
    params as Record<string, string | number | Date | null>,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;

  // Batch metadanych per typ.
  const byType: Record<ContentType, number[]> = { offer: [], event: [], review: [] };
  for (const r of kept) byType[r.content_type].push(r.content_id);
  const meta: Record<ContentType, Map<number, { title: string | null; ownerName: string | null }>> = {
    offer: await fetchMeta('offer', byType.offer),
    event: await fetchMeta('event', byType.event),
    review: await fetchMeta('review', byType.review),
  };

  const items: ReportGroup[] = kept.map((r) => {
    const m = meta[r.content_type].get(r.content_id) ?? { title: null, ownerName: null };
    return {
      contentType: r.content_type,
      contentId: r.content_id,
      count: Number(r.cnt),
      openCount: Number(r.openCnt),
      reasons: {
        spam: Number(r.spam), fraud: Number(r.fraud), offensive: Number(r.offensive),
        misleading: Number(r.misleading), other: Number(r.other),
      },
      latestAt: new Date(r.latestAt).toISOString(),
      title: m.title,
      ownerName: m.ownerName,
    };
  });

  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.latestAt).toISOString(), Number(last.maxId)) : null;
  return { items, nextCursor };
};
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/query/reports/__test/list_reports_grouped.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/reports/list_reports_grouped.ts backend/src/query/reports/__test/list_reports_grouped.test.ts
git commit -m "feat(reports): list_reports_grouped (grupowana kolejka + metadane treści)"
```

---

### Task 6: `list_reports_for_content` (zgłoszenia grupy)

**Files:**
- Create: `backend/src/query/reports/list_reports_for_content.ts`
- Test: `backend/src/query/reports/__test/list_reports_for_content.test.ts`

**Interfaces:**
- Produces:
  - `interface ReportRow { id: number; reporterName: string | null; reason: string; comment: string | null; status: string; createdAt: string }`.
  - `list_reports_for_content(contentType: 'offer'|'event'|'review', contentId: number): Promise<ReportRow[]>` — wszystkie zgłoszenia danej treści, najnowsze pierwsze.

- [ ] **Step 1: Napisz failujący test** (wspólny prolog)

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { list_reports_for_content } from '../list_reports_for_content';
// + wspólny prolog

describe('list_reports_for_content', () => {
  afterEach(cleanup);
  it('zwraca zgłoszenia treści z nazwą zgłaszającego', async () => {
    const seller = await tmpUser('farmer');
    const reporter = await tmpUser('customer');
    const offerId = await tmpOffer(seller);
    await insertReport(reporter, 'offer', offerId, 'fraud', 'open', 'oszustwo');
    const rows = await list_reports_for_content('offer', offerId);
    expect(rows.length).toBe(1);
    expect(rows[0].reason).toBe('fraud');
    expect(rows[0].comment).toBe('oszustwo');
    expect(typeof rows[0].reporterName).toBe('string');
  });
});
```

- [ ] **Step 2: Uruchom — FAIL** (`npx vitest run src/query/reports/__test/list_reports_for_content.test.ts`)

- [ ] **Step 3: Utwórz `list_reports_for_content.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface ReportRow {
  id: number;
  reporterName: string | null;
  reason: string;
  comment: string | null;
  status: string;
  createdAt: string;
}

interface DbRow extends RowDataPacket {
  id: number;
  reporterName: string | null;
  reason: string;
  comment: string | null;
  status: string;
  createdAt: string | Date;
}

/** Pojedyncze zgłoszenia danej treści (do rozwinięcia w kolejce), najnowsze pierwsze. */
export const list_reports_for_content = async (
  contentType: 'offer' | 'event' | 'review',
  contentId: number,
): Promise<ReportRow[]> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT r.id, u.display_name AS reporterName, r.reason, r.comment, r.status, r.created_at AS createdAt
       FROM reports r LEFT JOIN users u ON u.id = r.reporter_id
      WHERE r.content_type = :ct AND r.content_id = :cid
      ORDER BY r.created_at DESC, r.id DESC`,
    { ct: contentType, cid: contentId },
  );
  return rows.map((r) => ({
    id: r.id,
    reporterName: r.reporterName,
    reason: r.reason,
    comment: r.comment,
    status: r.status,
    createdAt: new Date(r.createdAt).toISOString(),
  }));
};
```

- [ ] **Step 4: Uruchom — PASS**. **Step 5: Commit**

```bash
git add backend/src/query/reports/list_reports_for_content.ts backend/src/query/reports/__test/list_reports_for_content.test.ts
git commit -m "feat(reports): list_reports_for_content (zgłoszenia grupy)"
```

---

### Task 7: `resolve_reports` (ręczne domknięcie grupy)

**Files:**
- Create: `backend/src/query/reports/resolve_reports.ts`
- Test: `backend/src/query/reports/__test/resolve_reports.test.ts`

**Interfaces:**
- Consumes: `ok`/`fail`/`ApiEnvelope`.
- Produces: `resolve_reports(contentType, contentId, status: 'resolved'|'dismissed', adminId: number): Promise<ApiEnvelope<{ closed: number } | null>>` — ustawia WSZYSTKIE otwarte zgłoszenia treści na `status` + `resolved_by`/`resolved_at`. Zwraca liczbę domkniętych.

- [ ] **Step 1: Napisz failujący test** (wspólny prolog)

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { resolve_reports } from '../resolve_reports';
// + wspólny prolog

describe('resolve_reports', () => {
  afterEach(cleanup);
  it('domyka tylko otwarte zgłoszenia danej treści', async () => {
    const seller = await tmpUser('farmer');
    const r1 = await tmpUser('customer');
    const r2 = await tmpUser('customer');
    const admin = await seedAdminId();
    const offerId = await tmpOffer(seller);
    await insertReport(r1, 'offer', offerId, 'spam', 'open');
    await insertReport(r2, 'offer', offerId, 'fraud', 'open');
    await insertReport(r1, 'offer', offerId, 'other', 'dismissed'); // już zamknięte — nietknięte

    const env = await resolve_reports('offer', offerId, 'resolved', admin);
    expect(env.error).toBe(false);
    expect(env.data?.closed).toBe(2);

    const [[open]] = (await pool.query(
      `SELECT COUNT(*) AS c FROM reports WHERE content_type='offer' AND content_id=? AND status='open'`, [offerId],
    )) as [{ c: number }[], unknown];
    expect(open.c).toBe(0);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

- [ ] **Step 3: Utwórz `resolve_reports.ts`**

```ts
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, type ApiEnvelope } from '../../lib/response.js';

/** Domyka (ręcznie) wszystkie OTWARTE zgłoszenia danej treści: status + resolver + czas. */
export const resolve_reports = async (
  contentType: 'offer' | 'event' | 'review',
  contentId: number,
  status: 'resolved' | 'dismissed',
  adminId: number,
): Promise<ApiEnvelope<{ closed: number } | null>> => {
  const [res] = await pool.execute<ResultSetHeader>(
    `UPDATE reports
        SET status = :status, resolved_by = :adminId, resolved_at = NOW()
      WHERE content_type = :ct AND content_id = :cid AND status = 'open'`,
    { status, adminId, ct: contentType, cid: contentId },
  );
  return ok('api.reports.closed', { closed: res.affectedRows });
};
```

- [ ] **Step 4: Uruchom — PASS**. **Step 5: Commit**

```bash
git add backend/src/query/reports/resolve_reports.ts backend/src/query/reports/__test/resolve_reports.test.ts
git commit -m "feat(reports): resolve_reports (ręczne domknięcie grupy)"
```

---

### Task 8: Auto-rozpatrzenie przy usunięciu treści

**Files:**
- Create: `backend/src/query/reports/resolve_reports_for_deletion.ts`
- Modify: `backend/src/query/admin_moderation/admin_delete_offer.ts`, `admin_delete_event.ts`, `admin_delete_reviews.ts`
- Test: `backend/src/query/reports/__test/resolve_on_delete.test.ts`

**Interfaces:**
- Produces: `autoResolveReportsOnDelete(contentType, contentId, adminId): Promise<void>` — best-effort UPDATE otwartych zgłoszeń treści na `resolved` (+ resolver/czas); łyka i loguje błędy (nie wywraca usunięcia).

- [ ] **Step 1: Napisz failujący test** (wspólny prolog)

`backend/src/query/reports/__test/resolve_on_delete.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { admin_delete_offer } from '../../admin_moderation/admin_delete_offer';
// + wspólny prolog

describe('admin_delete_offer — auto-rozpatrzenie zgłoszeń', () => {
  afterEach(cleanup);
  it('usunięcie oferty domyka jej otwarte zgłoszenia', async () => {
    const seller = await tmpUser('farmer');
    const reporter = await tmpUser('customer');
    const admin = await seedAdminId();
    const offerId = await tmpOffer(seller);
    await insertReport(reporter, 'offer', offerId, 'spam', 'open');

    const env = await admin_delete_offer(offerId, { adminId: admin, userEmail: null });
    expect(env.error).toBe(false);

    const [[open]] = (await pool.query(
      `SELECT COUNT(*) AS c FROM reports WHERE content_type='offer' AND content_id=? AND status='open'`, [offerId],
    )) as [{ c: number }[], unknown];
    expect(open.c).toBe(0);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL** (zgłoszenie zostaje otwarte).

- [ ] **Step 3: Utwórz helper `resolve_reports_for_deletion.ts`**

```ts
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';

/**
 * Best-effort: po twardym usunięciu treści domyka jej OTWARTE zgłoszenia (status 'resolved').
 * Łyka błędy (treść i tak usunięta) — nie wolno wywrócić akcji usunięcia.
 */
export const autoResolveReportsOnDelete = async (
  contentType: 'offer' | 'event' | 'review',
  contentId: number,
  adminId: number,
): Promise<void> => {
  try {
    await pool.execute<ResultSetHeader>(
      `UPDATE reports SET status = 'resolved', resolved_by = :adminId, resolved_at = NOW()
        WHERE content_type = :ct AND content_id = :cid AND status = 'open'`,
      { adminId, ct: contentType, cid: contentId },
    );
  } catch (e) {
    logger.error('autoResolveReportsOnDelete nieudane', { err: e, contentType, contentId });
  }
};
```

- [ ] **Step 4: Podłącz w trzech `admin_delete_*`**

W `admin_delete_offer.ts`: dodaj import `import { autoResolveReportsOnDelete } from '../reports/resolve_reports_for_deletion.js';`. Po udanym DELETE (po bloku audytu, przed `return ok(...)`) dodaj:
```ts
    await autoResolveReportsOnDelete('offer', offerId, ctx.adminId);
```
W `admin_delete_event.ts`: analogicznie `await autoResolveReportsOnDelete('event', eventId, ctx.adminId);` po DELETE.
W `admin_delete_reviews.ts`: po commicie transakcji (po pętli audytu, przed `return ok`), dla każdego usuniętego id:
```ts
    for (const id of existingIds) await autoResolveReportsOnDelete('review', id, ctx.adminId);
```
(`existingIds` istnieje po poprawce ghost-audit; jeśli nazwa inna — użyj listy faktycznie usuniętych id.)

- [ ] **Step 5: Uruchom — PASS** (`npx vitest run src/query/reports/__test/resolve_on_delete.test.ts`), potem pełna suita backendu (`npx tsc --noEmit -p . && npx vitest run`) — istniejące testy `admin_delete_*` dalej zielone.

- [ ] **Step 6: Commit**

```bash
git add backend/src/query/reports/resolve_reports_for_deletion.ts backend/src/query/admin_moderation/admin_delete_offer.ts backend/src/query/admin_moderation/admin_delete_event.ts backend/src/query/admin_moderation/admin_delete_reviews.ts backend/src/query/reports/__test/resolve_on_delete.test.ts
git commit -m "feat(reports): auto-rozpatrzenie zgłoszeń przy twardym usunięciu treści"
```

---

### Task 9: `count_open_report_groups` (plakietka)

**Files:**
- Create: `backend/src/query/reports/count_open_report_groups.ts`
- Test: `backend/src/query/reports/__test/count_open_report_groups.test.ts`

**Interfaces:**
- Produces: `count_open_report_groups(): Promise<number>` — liczba różnych `(content_type, content_id)` z ≥1 otwartym zgłoszeniem.

- [ ] **Step 1: Napisz failujący test** (wspólny prolog)

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { count_open_report_groups } from '../count_open_report_groups';
// + wspólny prolog

describe('count_open_report_groups', () => {
  afterEach(cleanup);
  it('liczy różne treści z otwartymi zgłoszeniami', async () => {
    const seller = await tmpUser('farmer');
    const r1 = await tmpUser('customer');
    const r2 = await tmpUser('customer');
    const offerId = await tmpOffer(seller);
    const before = await count_open_report_groups();
    await insertReport(r1, 'offer', offerId, 'spam', 'open');
    await insertReport(r2, 'offer', offerId, 'fraud', 'open'); // ta sama treść → +1 grupa
    const after = await count_open_report_groups();
    expect(after).toBe(before + 1);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

- [ ] **Step 3: Utwórz `count_open_report_groups.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Liczba różnych treści (content_type+content_id) z ≥1 otwartym zgłoszeniem — do plakietki nawigacji. */
export const count_open_report_groups = async (): Promise<number> => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS c FROM (
       SELECT 1 FROM reports WHERE status = 'open' GROUP BY content_type, content_id
     ) g`,
  );
  return Number((rows[0] as { c: number }).c);
};
```

- [ ] **Step 4: Uruchom — PASS**. **Step 5: Commit**

```bash
git add backend/src/query/reports/count_open_report_groups.ts backend/src/query/reports/__test/count_open_report_groups.test.ts
git commit -m "feat(reports): count_open_report_groups (plakietka otwartych)"
```

---

### Task 10: Trasy admina `/api/admin/reports/*`

**Files:**
- Modify: `backend/src/routes/admin_api.ts` (importy + 4 trasy + schema body resolve)
- Modify: `backend/src/config/schemas.ts` (`resolveReportsSchema`)
- Test: `backend/src/config/__test/resolve-reports-schema.test.ts`

**Interfaces:**
- Consumes: `list_reports_grouped`+`ReportStatusFilter`, `list_reports_for_content`, `resolve_reports`, `count_open_report_groups`; istniejące `adminOnly`, `parseId`, `decodeCursor`, `validationFields`, `ok`, `fail`, `logger`.
- Produces:
  - `GET /api/admin/reports?status=&cursor=&limit=` → `Page<ReportGroup>`.
  - `GET /api/admin/reports/:contentType/:contentId` → `ReportRow[]`.
  - `POST /api/admin/reports/resolve` (body `{ contentType, contentId, status }`) → `{ closed }`.
  - `GET /api/admin/reports/open-count` → `{ count }`.

- [ ] **Step 1: Napisz failujący test schematu**

`backend/src/config/__test/resolve-reports-schema.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { resolveReportsSchema } from '../schemas';

describe('resolveReportsSchema', () => {
  it('akceptuje poprawne domknięcie', () => {
    expect(resolveReportsSchema.safeParse({ contentType: 'offer', contentId: 3, status: 'resolved' }).success).toBe(true);
    expect(resolveReportsSchema.safeParse({ contentType: 'review', contentId: 1, status: 'dismissed' }).success).toBe(true);
  });
  it('odrzuca zły status / typ', () => {
    expect(resolveReportsSchema.safeParse({ contentType: 'offer', contentId: 3, status: 'open' }).success).toBe(false);
    expect(resolveReportsSchema.safeParse({ contentType: 'x', contentId: 3, status: 'resolved' }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL** (`npx vitest run src/config/__test/resolve-reports-schema.test.ts`)

- [ ] **Step 3: Dodaj schemat + uruchom PASS**

W `backend/src/config/schemas.ts`:
```ts
export const resolveReportsSchema = z.object({
  contentType: z.enum(reportContentTypes),
  contentId: z.number().int().positive(),
  status: z.enum(['resolved', 'dismissed']),
});
```
Run: `cd backend && npx vitest run src/config/__test/resolve-reports-schema.test.ts` → PASS.

- [ ] **Step 4: Dodaj importy w `admin_api.ts`**

```ts
import { list_reports_grouped, type ReportStatusFilter } from '../query/reports/list_reports_grouped.js';
import { list_reports_for_content } from '../query/reports/list_reports_for_content.js';
import { resolve_reports } from '../query/reports/resolve_reports.js';
import { count_open_report_groups } from '../query/reports/count_open_report_groups.js';
import { resolveReportsSchema } from '../config/schemas.js';
```

- [ ] **Step 5: Dodaj trasy w `admin_api.ts`** (po sekcji moderacji opinii)

```ts
// ---------------------------------------------------------------------------
// Zgłoszenia treści
// ---------------------------------------------------------------------------

const REPORT_STATUS = new Set<ReportStatusFilter>(['open', 'resolved', 'dismissed', 'all']);
const REPORT_TYPES = new Set(['offer', 'event', 'review']);

/** GET /api/admin/reports/open-count — liczba otwartych grup (plakietka). UWAGA: przed '/:contentType/:contentId'. */
adminApi.get('/reports/open-count', ...adminOnly, async (_req, res) => {
  try {
    const count = await count_open_report_groups();
    return res.json(ok('', { count }));
  } catch (error) {
    logger.error('Błąd GET /admin/reports/open-count', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/reports — grupowana kolejka. */
adminApi.get('/reports', ...adminOnly, async (req, res) => {
  try {
    const sRaw = typeof req.query.status === 'string' ? req.query.status : 'open';
    const status = (REPORT_STATUS.has(sRaw as ReportStatusFilter) ? sRaw : 'open') as ReportStatusFilter;
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await list_reports_grouped(status, cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/reports', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/reports/:contentType/:contentId — zgłoszenia grupy (rozwinięcie). */
adminApi.get('/reports/:contentType/:contentId', ...adminOnly, async (req, res) => {
  try {
    const { contentType } = req.params;
    const contentId = parseId(req.params.contentId);
    if (!REPORT_TYPES.has(contentType) || contentId === null) {
      return res.status(400).json(fail('api.validation.failed'));
    }
    const rows = await list_reports_for_content(contentType as 'offer' | 'event' | 'review', contentId);
    return res.json(ok('', rows));
  } catch (error) {
    logger.error('Błąd GET /admin/reports/:type/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/admin/reports/resolve — ręczne domknięcie grupy. */
adminApi.post('/reports/resolve', ...adminOnly, async (req, res) => {
  try {
    const parsed = resolveReportsSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const { contentType, contentId, status } = parsed.data;
    const env = await resolve_reports(contentType, contentId, status, req.user!.id);
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/reports/resolve', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

> **Kolejność tras:** `/reports/open-count` i `/reports/resolve` MUSZĄ być przed `/reports/:contentType/:contentId` (Express dopasowuje po kolei; inaczej „open-count" trafi w `:contentType`). W kodzie powyżej `open-count` jest pierwszy; `resolve` to POST (inna metoda), więc nie koliduje z GET `:type/:id`, ale dla czytelności trzymaj go w tej sekcji.

- [ ] **Step 6: Build + pełna suita backendu**

Run: `cd backend && npx tsc --noEmit -p . && npx vitest run`
Expected: tsc czysto; testy PASS (4 znane faile send_message).

- [ ] **Step 7: Commit**

```bash
git add backend/src/routes/admin_api.ts backend/src/config/schemas.ts backend/src/config/__test/resolve-reports-schema.test.ts
git commit -m "feat(reports): trasy /api/admin/reports (kolejka, grupa, domknięcie, licznik)"
```

---

# FAZA 3 — Front klient (zgłaszanie)

### Task 11: Typy + `api/reports.ts`

**Files:**
- Modify: `frontend/src/types/models.ts` (typy zgłoszeń)
- Create: `frontend/src/api/reports.ts`

**Interfaces:**
- Produces:
  - `type ReportContentType = 'offer' | 'event' | 'review'`.
  - `type ReportReason = 'spam' | 'fraud' | 'offensive' | 'misleading' | 'other'`.
  - `interface ReportGroup { contentType: ReportContentType; contentId: number; count: number; openCount: number; reasons: Record<ReportReason, number>; latestAt: string; title: string | null; ownerName: string | null }`.
  - `interface ReportItem { id: number; reporterName: string | null; reason: ReportReason; comment: string | null; status: 'open'|'resolved'|'dismissed'; createdAt: string }`.
  - api: `submitReport(input)`, `listReports(status, cursor?)`, `listReportsForContent(type, id)`, `resolveReports(input)`, `reportsOpenCount()`.

- [ ] **Step 1: Dodaj typy w `models.ts`**

```ts
export type ReportContentType = 'offer' | 'event' | 'review';
export type ReportReason = 'spam' | 'fraud' | 'offensive' | 'misleading' | 'other';

/** Grupa zgłoszeń jednej treści w kolejce admina. */
export interface ReportGroup {
  contentType: ReportContentType;
  contentId: number;
  count: number;
  openCount: number;
  reasons: Record<ReportReason, number>;
  latestAt: string;
  title: string | null;   // null = treść niedostępna
  ownerName: string | null;
}

/** Pojedyncze zgłoszenie (rozwinięcie grupy). */
export interface ReportItem {
  id: number;
  reporterName: string | null;
  reason: ReportReason;
  comment: string | null;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}
```

- [ ] **Step 2: Utwórz `api/reports.ts`**

```ts
import { apiGet, apiPost } from './client';
import type { Page, ReportContentType, ReportGroup, ReportItem, ReportReason } from '../types/models';

/** Zgłoszenie treści przez zalogowanego użytkownika. */
export const submitReport = (input: { contentType: ReportContentType; contentId: number; reason: ReportReason; comment?: string }) =>
  apiPost<{ id: number }>('/api/reports', input);

/** Kolejka zgłoszeń (panel admina), grupowana per treść. */
export const listReports = (status: string, cursor?: string) => {
  const p = new URLSearchParams();
  if (status) p.set('status', status);
  if (cursor) p.set('cursor', cursor);
  const s = p.toString();
  return apiGet<Page<ReportGroup>>(`/api/admin/reports${s ? `?${s}` : ''}`);
};

/** Zgłoszenia pojedynczej grupy (rozwinięcie). */
export const listReportsForContent = (contentType: ReportContentType, contentId: number) =>
  apiGet<ReportItem[]>(`/api/admin/reports/${contentType}/${contentId}`);

/** Domknięcie grupy. */
export const resolveReports = (input: { contentType: ReportContentType; contentId: number; status: 'resolved' | 'dismissed' }) =>
  apiPost<{ closed: number }>('/api/admin/reports/resolve', input);

/** Liczba otwartych grup (plakietka nawigacji). */
export const reportsOpenCount = () => apiGet<{ count: number }>('/api/admin/reports/open-count');
```

- [ ] **Step 3: Weryfikacja** `cd frontend && npx tsc -b && npx eslint src/api/reports.ts src/types/models.ts` → czysto.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/types/models.ts frontend/src/api/reports.ts
git commit -m "feat(reports): typy zgłoszeń + klient api/reports"
```

---

### Task 12: `useReport` hook + `ReportModal` (wspólne)

**Files:**
- Create: `frontend/src/components/report/useReport.ts`
- Create: `frontend/src/components/report/ReportModal.tsx`

**Interfaces:**
- Consumes: `submitReport`; `notifications`; `useTk`; `ApiError`; `forestModalHeaderStyles`.
- Produces:
  - `useReport()` → `{ target, open(t: { contentType; contentId }), close, reason, setReason, comment, setComment, submitting, submit, done }` (`done` = czy zgłoszono w tej sesji modala).
  - `ReportModal` (props z hooka) — select powodu (5 kategorii, i18n `reports.reasons.*`) + Textarea komentarz + „Wyślij zgłoszenie".

- [ ] **Step 1: Utwórz `useReport.ts`**

```ts
import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../core/i18n/useTk';
import { ApiError } from '../../api/client';
import { submitReport } from '../../api/reports';
import type { ReportContentType, ReportReason } from '../../types/models';

interface ReportTarget { contentType: ReportContentType; contentId: number; }

/** Logika zgłaszania treści: otwarcie modala, wybór powodu+komentarz, wysyłka. */
export const useReport = () => {
  const { tk } = useTk();
  const [target, setTarget] = useState<ReportTarget | null>(null);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const open = useCallback((t: ReportTarget) => {
    setTarget(t); setReason(null); setComment('');
  }, []);
  const close = useCallback(() => setTarget(null), []);

  const submit = useCallback(async () => {
    if (!target || !reason) return;
    setSubmitting(true);
    try {
      const env = await submitReport({ contentType: target.contentType, contentId: target.contentId, reason, comment: comment.trim() || undefined });
      notifications.show({ color: 'green', message: tk(env.message ?? 'api.reports.created') });
      setTarget(null);
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setSubmitting(false);
    }
  }, [target, reason, comment, tk]);

  return { target, open, close, reason, setReason, comment, setComment, submitting, submit };
};
```

- [ ] **Step 2: Utwórz `ReportModal.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Button, Modal, Select, Stack, Textarea } from '@mantine/core';
import { forestModalHeaderStyles } from '../forestModalStyles';
import type { ReportReason } from '../../types/models';

const REASONS: ReportReason[] = ['spam', 'fraud', 'offensive', 'misleading', 'other'];

interface Props {
  opened: boolean;
  reason: ReportReason | null;
  onReasonChange: (r: ReportReason) => void;
  comment: string;
  onCommentChange: (c: string) => void;
  submitting: boolean;
  onClose: () => void;
  onSubmit: () => void;
}

/** Modal zgłoszenia treści: kategoria powodu + opcjonalny komentarz. */
export const ReportModal = ({ opened, reason, onReasonChange, comment, onCommentChange, submitting, onClose, onSubmit }: Props) => {
  const { t } = useTranslation();
  return (
    <Modal
      opened={opened}
      onClose={() => { if (!submitting) onClose(); }}
      title={t('reports.modal.title')}
      centered
      closeOnClickOutside={!submitting}
      withCloseButton={!submitting}
      styles={forestModalHeaderStyles}
    >
      <Stack>
        <Select
          label={t('reports.modal.reasonLabel')}
          placeholder={t('reports.modal.reasonPlaceholder')}
          value={reason}
          onChange={(v) => v && onReasonChange(v as ReportReason)}
          data={REASONS.map((r) => ({ value: r, label: t(`reports.reasons.${r}` as never) }))}
        />
        <Textarea
          label={t('reports.modal.commentLabel')}
          placeholder={t('reports.modal.commentPlaceholder')}
          autosize minRows={2} maxRows={5} maxLength={500}
          value={comment}
          onChange={(e) => onCommentChange(e.currentTarget.value)}
        />
        <Button color="tomato" loading={submitting} disabled={!reason} onClick={onSubmit}>
          {t('reports.modal.submit')}
        </Button>
      </Stack>
    </Modal>
  );
};
```

- [ ] **Step 3: Weryfikacja** `cd frontend && npx tsc -b && npx eslint src/components/report` → czysto. (i18n klucze dodamy w Task 13.)

- [ ] **Step 4: Commit**

```bash
git add frontend/src/components/report/useReport.ts frontend/src/components/report/ReportModal.tsx
git commit -m "feat(reports): wspólny useReport + ReportModal"
```

---

### Task 13: `ReportButton` + osadzenie (oferta / wydarzenie / opinia) + i18n

**Files:**
- Create: `frontend/src/components/report/ReportButton.tsx`
- Modify: `frontend/src/pages/Offers/OfferPage.tsx`, `frontend/src/pages/Events/EventDetailPage.tsx`, `frontend/src/pages/Offers/detail/ReviewsModal.tsx`
- Modify: `frontend/src/core/locale/locale.ts` (klucze `reports.*` + `api.reports.*` + `api.validation.report.*`)
- Test: `frontend/src/components/report/__test/ReportButton.test.tsx`

**Interfaces:**
- Consumes: `useAuth`/`useRole`, `useNavigate`, `useReport`, `ReportModal`.
- Produces: `ReportButton({ contentType, contentId, ownerId })` — przycisk „Zgłoś"; ukryty gdy zalogowany = `ownerId` lub admin; klik niezalogowanego → `navigate('/logowanie')`; zalogowany → otwiera własny `ReportModal`.

- [ ] **Step 1: Dodaj klucze i18n**

W `locale.ts` dodaj klucz główny `reports` (front) — np. obok `favorites`:
```ts
  reports: {
    button: 'Zgłoś',
    reasons: {
      spam: 'Spam', fraud: 'Oszustwo', offensive: 'Treści obraźliwe',
      misleading: 'Wprowadza w błąd / nieaktualne', other: 'Inne',
    },
    modal: {
      title: 'Zgłoś treść',
      reasonLabel: 'Powód', reasonPlaceholder: 'Wybierz powód',
      commentLabel: 'Komentarz (opcjonalnie)', commentPlaceholder: 'Opisz krótko problem…',
      submit: 'Wyślij zgłoszenie',
    },
  },
```
W bloku `api` dodaj:
```ts
    reports: {
      created: 'Dziękujemy — zgłoszenie przyjęte.',
      alreadyReported: 'Już zgłosiłeś tę treść.',
      ownContent: 'Nie możesz zgłosić własnej treści.',
      contentNotFound: 'Nie znaleziono treści.',
      closed: 'Zgłoszenia domknięte.',
    },
```
W bloku `api.validation` dodaj:
```ts
      report: {
        contentType: 'Nieprawidłowy typ treści.',
        contentId: 'Nieprawidłowa treść.',
        reason: 'Wybierz powód zgłoszenia.',
        commentMax: 'Komentarz może mieć maksymalnie 500 znaków.',
      },
```

- [ ] **Step 2: Napisz failujący test** `ReportButton.test.tsx`

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { MemoryRouter } from 'react-router-dom';
import '../../../core/i18n';
import { ReportButton } from '../ReportButton';

vi.mock('../../../core/auth/auth', () => ({ useAuth: () => ({ user: { id: 7, role: 'customer' } }) }));

const renderBtn = (props: { contentType: 'offer'; contentId: number; ownerId: number }) =>
  render(<MantineProvider><MemoryRouter><ReportButton {...props} /></MemoryRouter></MantineProvider>);

describe('ReportButton', () => {
  it('pokazuje „Zgłoś" gdy user nie jest właścicielem', () => {
    renderBtn({ contentType: 'offer', contentId: 1, ownerId: 99 });
    expect(screen.getByText('Zgłoś')).toBeInTheDocument();
  });
  it('ukrywa przycisk gdy user jest właścicielem', () => {
    renderBtn({ contentType: 'offer', contentId: 1, ownerId: 7 });
    expect(screen.queryByText('Zgłoś')).toBeNull();
  });
});
```

- [ ] **Step 3: Uruchom — FAIL** (`npx vitest run src/components/report/__test/ReportButton.test.tsx`)

- [ ] **Step 4: Utwórz `ReportButton.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Button } from '@mantine/core';
import { Flag } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../core/auth/auth';
import { useReport } from './useReport';
import { ReportModal } from './ReportModal';
import type { ReportContentType } from '../../types/models';

/**
 * Przycisk „Zgłoś" dla treści publicznej. Ukryty dla właściciela i admina.
 * Niezalogowany → przekierowanie na logowanie. Zalogowany → modal zgłoszenia.
 */
export const ReportButton = ({
  contentType,
  contentId,
  ownerId,
}: {
  contentType: ReportContentType;
  contentId: number;
  ownerId: number | null;
}) => {
  const { t } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const report = useReport();

  if (user && (user.role === 'admin' || user.id === ownerId)) return null;

  const onClick = () => {
    if (!user) { navigate('/logowanie'); return; }
    report.open({ contentType, contentId });
  };

  return (
    <>
      <Button size="xs" variant="subtle" color="gray" leftSection={<Flag size={14} />} onClick={onClick}>
        {t('reports.button')}
      </Button>
      <ReportModal
        opened={report.target !== null}
        reason={report.reason}
        onReasonChange={report.setReason}
        comment={report.comment}
        onCommentChange={report.setComment}
        submitting={report.submitting}
        onClose={report.close}
        onSubmit={() => void report.submit()}
      />
    </>
  );
};
```

- [ ] **Step 5: Uruchom — PASS**

- [ ] **Step 6: Osadź `ReportButton` na trzech powierzchniach**

- `OfferPage.tsx`: w sekcji nagłówka/akcji oferty dodaj `<ReportButton contentType="offer" contentId={offer.id} ownerId={offer.sellerId} />` (użyj realnych pól z obiektu oferty na tej stronie — `sellerId`/`seller.id`).
- `EventDetailPage.tsx`: analogicznie `<ReportButton contentType="event" contentId={event.id} ownerId={event.organizerId} />`.
- `Offers/detail/ReviewsModal.tsx`: przy każdej publicznej karcie opinii dodaj `<ReportButton contentType="review" contentId={review.id} ownerId={review.authorId} />` (pole autora opinii; `authorId` może być null — wtedy i tak `user.id === null` nie zachodzi).

> Dla każdej powierzchni dobierz właściwe nazwy pól z istniejących typów (OfferDetail/EventDetail/Review). Jeśli na stronie gospodarstwa (`FarmerPage`) też są opinie publiczne, dodaj tam analogicznie — sprawdź, czy renderuje karty opinii.

- [ ] **Step 7: Weryfikacja** `cd frontend && npx tsc -b && npx vitest run && npx eslint src/components/report src/pages/Offers src/pages/Events src/core/locale/locale.ts` → tsc/eslint czyste, testy PASS.

- [ ] **Step 8: Commit**

```bash
git add frontend/src/components/report frontend/src/pages/Offers/OfferPage.tsx frontend/src/pages/Events/EventDetailPage.tsx frontend/src/pages/Offers/detail/ReviewsModal.tsx frontend/src/core/locale/locale.ts
git commit -m "feat(reports): przycisk Zgłoś + osadzenie (oferta/wydarzenie/opinia)"
```

---

# FAZA 4 — Front admin (kolejka)

### Task 14: Pozycja nawigacji „Zgłoszenia" + plakietka otwartych

**Files:**
- Modify: `frontend/src/pages/Admin/nav.ts` (pozycja)
- Modify: `frontend/src/pages/Admin/AdminNav.tsx` (plakietka licznika)
- Create: `frontend/src/pages/Admin/reports/useReportsBadge.ts`
- Modify: `frontend/src/core/locale/locale.ts` (`admin.nav.reports`)
- Test: `frontend/src/pages/Admin/reports/__test/useReportsBadge.test.ts`

**Interfaces:**
- Consumes: `reportsOpenCount`.
- Produces:
  - pozycja `{ to: '/admin/zgloszenia', labelKey: 'admin.nav.reports', icon: Flag }` w `ADMIN_NAV_ITEMS` (przed soon-ami).
  - `useReportsBadge()` → `{ count }` (liczba otwartych grup; `0` gdy brak/loading).

- [ ] **Step 1: Dodaj pozycję nav + i18n**

`nav.ts`: import `Flag` (lucide-react); dodaj pozycję po `moderation` (lub po `messages`), przed soon-ami:
```ts
  { to: '/admin/zgloszenia', labelKey: 'admin.nav.reports', icon: Flag },
```
`locale.ts` w `admin.nav`: `reports: 'Zgłoszenia',`.

- [ ] **Step 2: Napisz failujący test `useReportsBadge`**

```ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useReportsBadge } from '../useReportsBadge';

vi.mock('../../../../api/reports', () => ({ reportsOpenCount: vi.fn().mockResolvedValue({ count: 3 }) }));

describe('useReportsBadge', () => {
  it('zwraca liczbę otwartych grup', async () => {
    const { result } = renderHook(() => useReportsBadge());
    await waitFor(() => expect(result.current.count).toBe(3));
  });
});
```

- [ ] **Step 3: Uruchom — FAIL**

- [ ] **Step 4: Utwórz `useReportsBadge.ts`**

```ts
import { useEffect, useState } from 'react';
import { reportsOpenCount } from '../../../api/reports';

/** Liczba otwartych grup zgłoszeń — do plakietki przy pozycji „Zgłoszenia". */
export const useReportsBadge = () => {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    void reportsOpenCount().then((d) => { if (alive) setCount(d.count); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return { count };
};
```

- [ ] **Step 5: Uruchom — PASS**

- [ ] **Step 6: Pokaż plakietkę w `AdminNav.tsx`**

W `AdminNav`: zaimportuj `useReportsBadge`; pobierz `const { count } = useReportsBadge();`. W renderze pozycji nieaktywnych/aktywnych, dla pozycji `item.to === '/admin/zgloszenia'` i `count > 0` dodaj `rightSection={<Badge size="xs" circle color="tomato">{count}</Badge>}` do `NavLink`. (Reuse istniejącego importu `Badge`.)

- [ ] **Step 7: Weryfikacja** `cd frontend && npx tsc -b && npx vitest run && npx eslint src/pages/Admin` → czysto.

- [ ] **Step 8: Commit**

```bash
git add frontend/src/pages/Admin/nav.ts frontend/src/pages/Admin/AdminNav.tsx frontend/src/pages/Admin/reports frontend/src/core/locale/locale.ts
git commit -m "feat(reports): pozycja nawigacji Zgłoszenia + plakietka otwartych"
```

---

### Task 15: Hooki kolejki — `useAdminReports` + `useReportActions`

**Files:**
- Create: `frontend/src/pages/Admin/reports/useAdminReports.ts`
- Create: `frontend/src/pages/Admin/reports/useReportActions.ts`
- Test: `frontend/src/pages/Admin/reports/__test/useAdminReports.test.ts`

**Interfaces:**
- Consumes: `listReports`, `resolveReports`, `listReportsForContent`; `usePaginatedList`; `notifications`; `useTk`; `ApiError`; `ReportGroup`, `ReportItem`.
- Produces:
  - `useAdminReports()` → `{ items, loading, loadingMore, hasMore, loadMore, status, setStatus, reload }` (filtr statusu zmienia referencję fetch → reload; `reload` przez reloadKey).
  - `useReportActions(reload)` → `{ busyKey, resolve(g, status), expand(g) → Promise<ReportItem[]> }` (`busyKey` = `${contentType}:${contentId}`; resolve woła `resolveReports` + toast + `reload`).

- [ ] **Step 1: Napisz failujący test logiki filtra/reload** `useAdminReports.test.ts`

```ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAdminReports } from '../useAdminReports';

const listReports = vi.fn().mockResolvedValue({ items: [{ contentType: 'offer', contentId: 1 }], nextCursor: null });
vi.mock('../../../../api/reports', () => ({ listReports: (s: string, c?: string) => listReports(s, c) }));

describe('useAdminReports', () => {
  it('zmiana statusu przeładowuje listę z nowym filtrem', async () => {
    const { result } = renderHook(() => useAdminReports());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    act(() => result.current.setStatus('resolved'));
    await waitFor(() => expect(listReports).toHaveBeenCalledWith('resolved', undefined));
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

- [ ] **Step 3: Utwórz `useAdminReports.ts`**

```ts
import { useCallback, useState } from 'react';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import type { ReportGroup } from '../../../types/models';
import { listReports } from '../../../api/reports';

/** Lista kolejki zgłoszeń: filtr statusu + paginacja kursorowa + reload po akcji. */
export const useAdminReports = () => {
  const [status, setStatus] = useState('open');
  const [reloadKey, setReloadKey] = useState(0);
  const fetchPage = useCallback(
    (cursor?: string) => listReports(status, cursor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [status, reloadKey],
  );
  const list = usePaginatedList<ReportGroup>(fetchPage, { showLoaderOnReload: true });
  return {
    items: list.items, loading: list.loading, loadingMore: list.loadingMore,
    hasMore: list.hasMore, loadMore: list.loadMore,
    status, setStatus, reload: () => setReloadKey((k) => k + 1),
  };
};
```

- [ ] **Step 4: Uruchom — PASS**

- [ ] **Step 5: Utwórz `useReportActions.ts`**

```ts
import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import { resolveReports, listReportsForContent } from '../../../api/reports';
import type { ReportGroup, ReportItem } from '../../../types/models';

const keyOf = (g: Pick<ReportGroup, 'contentType' | 'contentId'>) => `${g.contentType}:${g.contentId}`;

/** Akcje kolejki: domknięcie grupy (resolve/dismiss) + dociągnięcie zgłoszeń grupy (rozwinięcie). */
export const useReportActions = (reload: () => void) => {
  const { tk } = useTk();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const resolve = useCallback(
    async (g: Pick<ReportGroup, 'contentType' | 'contentId'>, status: 'resolved' | 'dismissed') => {
      setBusyKey(keyOf(g));
      try {
        const env = await resolveReports({ contentType: g.contentType, contentId: g.contentId, status });
        notifications.show({ color: 'green', message: tk(env.message ?? 'api.reports.closed') });
        reload();
      } catch (e) {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      } finally {
        setBusyKey(null);
      }
    },
    [reload, tk],
  );

  const expand = useCallback(
    (g: Pick<ReportGroup, 'contentType' | 'contentId'>): Promise<ReportItem[]> =>
      listReportsForContent(g.contentType, g.contentId),
    [],
  );

  return { busyKey, resolve, expand };
};
```

- [ ] **Step 6: Weryfikacja** `cd frontend && npx tsc -b && npx eslint src/pages/Admin/reports` → czysto.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/pages/Admin/reports/useAdminReports.ts frontend/src/pages/Admin/reports/useReportActions.ts frontend/src/pages/Admin/reports/__test/useAdminReports.test.ts
git commit -m "feat(reports): hooki kolejki admina (useAdminReports + useReportActions)"
```

---

### Task 16: `AdminReportsPage` (strona kolejki) + routing + i18n

**Files:**
- Create: `frontend/src/pages/Admin/reports/AdminReportsPage.tsx`
- Create: `frontend/src/pages/Admin/reports/ReportGroupRow.tsx`
- Modify: `frontend/src/core/router.tsx` (trasa `zgloszenia`)
- Modify: `frontend/src/core/locale/locale.ts` (`admin.reports.*`)
- Test: `frontend/src/pages/Admin/reports/__test/ReportGroupRow.test.tsx`

**Interfaces:**
- Consumes: `useAdminReports`, `useReportActions`; `ReportGroup`, `ReportItem`; istniejący `api/moderation` (akcje inline); `ModerationActionModal` (opcjonalnie, dla reużycia powodu — patrz niżej).
- Produces: strona `/admin/zgloszenia` (grupy + filtr statusu + paginacja + rozwijanie + akcje moderacyjne inline + domknięcie).

- [ ] **Step 1: Dodaj klucze i18n `admin.reports.*`**

```ts
    reports: {
      title: 'Zgłoszenia',
      lead: 'Treści zgłoszone przez użytkowników. Reaguj i domykaj zgłoszenia.',
      empty: 'Brak zgłoszeń.',
      status: { open: 'Otwarte', resolved: 'Rozpatrzone', dismissed: 'Odrzucone', all: 'Wszystkie' },
      type: { offer: 'Oferta', event: 'Wydarzenie', review: 'Opinia' },
      reportedCount: 'Zgłoszono {{count}}×',
      contentUnavailable: 'Treść niedostępna',
      expand: 'Pokaż zgłoszenia',
      collapse: 'Ukryj zgłoszenia',
      actions: { resolve: 'Rozpatrzone', dismiss: 'Odrzucone', hide: 'Ukryj', restore: 'Przywróć', remove: 'Usuń', edit: 'Edytuj' },
      loadMore: 'Pokaż więcej',
    },
```

- [ ] **Step 2: Napisz failujący test `ReportGroupRow`**

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { MemoryRouter } from 'react-router-dom';
import '../../../../core/i18n';
import { ReportGroupRow } from '../ReportGroupRow';
import type { ReportGroup } from '../../../../types/models';

const grp: ReportGroup = {
  contentType: 'offer', contentId: 5, count: 3, openCount: 3,
  reasons: { spam: 1, fraud: 2, offensive: 0, misleading: 0, other: 0 },
  latestAt: new Date().toISOString(), title: 'Marchew', ownerName: 'Rolnik',
};

const renderRow = (g: ReportGroup = grp) =>
  render(<MantineProvider><MemoryRouter>
    <ReportGroupRow group={g} busy={false} onResolve={vi.fn()} onDismiss={vi.fn()} />
  </MemoryRouter></MantineProvider>);

describe('ReportGroupRow', () => {
  it('pokazuje tytuł treści i licznik zgłoszeń', () => {
    renderRow();
    expect(screen.getByText('Marchew')).toBeInTheDocument();
    expect(screen.getByText(/3/)).toBeInTheDocument();
  });
  it('pokazuje „Treść niedostępna" gdy title null', () => {
    renderRow({ ...grp, title: null });
    expect(screen.getByText('Treść niedostępna')).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Uruchom — FAIL**

- [ ] **Step 4: Utwórz `ReportGroupRow.tsx`**

Wiersz grupy: typ + tytuł (lub „Treść niedostępna") + właściciel + licznik + rozkład powodów + data; przyciski „Rozpatrzone"/„Odrzucone" (props `onResolve`/`onDismiss`), `busy`. Akcje moderacyjne inline i rozwijanie dorabiamy w stronie (Step 6) — wiersz dostaje gotowe callbacki, żeby był testowalny niezależnie.

```tsx
import { useTranslation } from 'react-i18next';
import { Badge, Box, Button, Group, Stack, Text } from '@mantine/core';
import type { ReportGroup } from '../../../types/models';
import { formatDate } from '../../../core/format/datetime';

const REASON_KEYS = ['spam', 'fraud', 'offensive', 'misleading', 'other'] as const;

interface Props {
  group: ReportGroup;
  busy: boolean;
  onResolve: () => void;
  onDismiss: () => void;
  children?: React.ReactNode; // miejsce na akcje moderacyjne + rozwinięcie (wstrzykiwane przez stronę)
}

/** Wiersz grupy zgłoszeń: treść + licznik + rozkład powodów + domknięcie. */
export const ReportGroupRow = ({ group, busy, onResolve, onDismiss, children }: Props) => {
  const { t } = useTranslation();
  const reasons = REASON_KEYS.filter((r) => group.reasons[r] > 0)
    .map((r) => `${group.reasons[r]}× ${t(`reports.reasons.${r}` as never)}`).join(', ');

  return (
    <Box p="md" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={2} style={{ minWidth: 0 }}>
          <Group gap="xs">
            <Badge variant="light" color="gray">{t(`admin.reports.type.${group.contentType}` as never)}</Badge>
            <Text fw={600} c="forest.9" truncate>{group.title ?? t('admin.reports.contentUnavailable')}</Text>
          </Group>
          <Text fz="xs" c="dimmed">{group.ownerName ?? '—'} · {t('admin.reports.reportedCount', { count: group.count })} · {reasons}</Text>
          <Text fz="xs" c="dimmed">{formatDate(group.latestAt)}</Text>
        </Stack>
        <Group gap="xs" wrap="nowrap">
          <Button size="xs" variant="light" color="forest" loading={busy} onClick={onResolve}>
            {t('admin.reports.actions.resolve')}
          </Button>
          <Button size="xs" variant="default" loading={busy} onClick={onDismiss}>
            {t('admin.reports.actions.dismiss')}
          </Button>
        </Group>
      </Group>
      {children}
    </Box>
  );
};
```

- [ ] **Step 5: Uruchom — PASS**

- [ ] **Step 6: Utwórz `AdminReportsPage.tsx` + trasa**

Strona składa hooki + wiersze. Filtr statusu (Select), lista `ReportGroupRow`, „Pokaż więcej", rozwijanie (lokalny stan otwartej grupy → `expand()` dociąga `ReportItem[]`), akcje moderacyjne inline (reużycie `api/moderation`: dla `offer` `hideOffer`/`restoreOffer`/`adminDeleteOffer`, `event` `hideEventAdmin`/`restoreEventAdmin`/`adminDeleteEvent`, `review` `hideReview`/`restoreReview`/`adminDeleteReviews`; „Edytuj" jako link do `/admin/moderacja/oferty/:id/edycja` lub `/admin/moderacja/wydarzenia/:id/edycja`). Akcje moderacyjne wstrzyknij jako `children` do `ReportGroupRow`. Wzór strony: `AdminModerationPage.tsx` (Select filtra + Paper + lista + LoadMore + toasty przez hook).

Szkielet (uzupełnij akcje moderacyjne wg typu):
```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Center, Loader, Paper, Select, Stack, Text, Title } from '@mantine/core';
import { ReportGroupRow } from './ReportGroupRow';
import { useAdminReports } from './useAdminReports';
import { useReportActions } from './useReportActions';

type StatusFilter = 'open' | 'resolved' | 'dismissed' | 'all';

export const AdminReportsPage = () => {
  const { t } = useTranslation();
  const reports = useAdminReports();
  const actions = useReportActions(reports.reload);
  const initialLoading = reports.loading && reports.items.length === 0;

  const statusData: { value: StatusFilter; label: string }[] = [
    { value: 'open', label: t('admin.reports.status.open') },
    { value: 'resolved', label: t('admin.reports.status.resolved') },
    { value: 'dismissed', label: t('admin.reports.status.dismissed') },
    { value: 'all', label: t('admin.reports.status.all') },
  ];

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('admin.reports.title')}</Title>
        <Text c="dimmed">{t('admin.reports.lead')}</Text>
      </div>
      <Select
        value={reports.status}
        onChange={(v) => v && reports.setStatus(v)}
        allowDeselect={false}
        disabled={initialLoading}
        data={statusData}
        maw={220}
      />
      {reports.loading ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : reports.items.length === 0 ? (
        <Text c="dimmed" ta="center" p="xl">{t('admin.reports.empty')}</Text>
      ) : (
        <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
          {reports.items.map((g) => {
            const key = `${g.contentType}:${g.contentId}`;
            return (
              <ReportGroupRow
                key={key}
                group={g}
                busy={actions.busyKey === key}
                onResolve={() => void actions.resolve(g, 'resolved')}
                onDismiss={() => void actions.resolve(g, 'dismissed')}
              />
            );
          })}
        </Paper>
      )}
      {reports.hasMore && (
        <Center>
          <Button variant="default" loading={reports.loadingMore} onClick={reports.loadMore}>
            {t('admin.reports.loadMore')}
          </Button>
        </Center>
      )}
    </Stack>
  );
};
```

W `router.tsx`, w children trasy `/admin` (obok `moderacja`), dodaj:
```tsx
import { AdminReportsPage } from '../pages/Admin/reports/AdminReportsPage';
// ...
{ path: 'zgloszenia', element: <AdminReportsPage /> },
```

> **Rozwinięcie + akcje moderacyjne inline** (rozwinięcie grupy do `ReportItem[]` przez `actions.expand`, oraz przyciski Ukryj/Przywróć/Usuń/Edytuj wg typu) dołóż jako `children` `ReportGroupRow` — to przyrostowe wzbogacenie strony; trzymaj logikę dociągania/akcji w stronie/hooku, widok w `ReportGroupRow`. Stany akcji moderacyjnych zarządzaj lokalnie (reużyj `api/moderation`), po akcji wołaj `reports.reload`.

- [ ] **Step 7: Pełna weryfikacja**

Run: `cd frontend && npx tsc -b && npx vitest run && npx eslint src/pages/Admin/reports src/core/router.tsx`
Expected: tsc/eslint czyste; testy PASS (w tym `ReportGroupRow`).

- [ ] **Step 8: Commit**

```bash
git add frontend/src/pages/Admin/reports/AdminReportsPage.tsx frontend/src/pages/Admin/reports/ReportGroupRow.tsx frontend/src/core/router.tsx frontend/src/core/locale/locale.ts
git commit -m "feat(reports): strona kolejki /admin/zgloszenia (grupy + filtr + domknięcie + akcje)"
```

---

## Weryfikacja końcowa (po wszystkich zadaniach)

- [ ] Backend: `cd backend && npx tsc --noEmit -p . && npx vitest run` — tsc czysty; testy PASS (4 znane faile `send_message.test.ts` = artefakt dev).
- [ ] Frontend: `cd frontend && npx tsc -b && npx vitest run && npx eslint src` — czysto, testy PASS.
- [ ] Migracja dev `reports` zastosowana (Task 1, Step 2). Inne środowiska: autor odpala `CREATE TABLE reports` z `schema.sql`. Bez zmian w `audit_log`.
- [ ] Ręczna weryfikacja w przeglądarce (autor): zgłoszenie oferty/wydarzenia/opinii jako klient (gość → redirect na logowanie; właściciel → brak przycisku; drugie zgłoszenie tej samej treści → „Już zgłosiłeś"); kolejka `/admin/zgloszenia` (grupy + licznik + rozkład powodów + plakietka w nav); domknięcie „Rozpatrzone"/„Odrzucone"; akcja moderacyjna z wiersza; twarde usunięcie treści → jej otwarte zgłoszenia znikają z „Otwarte".

## Świadomy dług / uwagi
- Reakcja moderacyjna inline w kolejce reużywa endpointów C/B1 — bez nowych tras moderacji. „Edytuj" tylko dla oferty/wydarzenia (opinie nie mają edycji admina).
- Plakietka licznika odświeża się przy montażu nawigacji (bez realtime — spójne z decyzją o braku WebSocket).
- Auto-rozpatrzenie przy usunięciu treści jest best-effort (poza transakcją dla offer/event; treść i tak usunięta).
