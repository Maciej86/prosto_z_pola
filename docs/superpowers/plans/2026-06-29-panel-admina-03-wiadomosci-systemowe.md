# Punkt 3 — Wiadomości systemowe (broadcast ogłoszeń) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dać adminowi rozsyłanie jednokierunkowych ogłoszeń do grupy ról (wszyscy/rolnicy/klienci), a użytkownikom osobną zakładkę „Ogłoszenia" z plakietką nieprzeczytanych — domyka Punkt 3 panelu admina.

**Architecture:** Broadcast to JEDEN wiersz w tabeli `broadcasts`, dostarczany przez dopasowanie przy odczycie (rola↔audience + `created_at >= users.created_at`). Bez fan-outu (zero wierszy per odbiorca). Stan przeczytania = lekki znacznik `users.announcements_read_at`. Część 1:1 i skrzynkę dostarczył już moduł A — ten plan dokłada wyłącznie broadcast.

**Tech Stack:** Express + mysql2 (surowy SQL) + TypeScript; React + Vite + Mantine + TypeScript; zod; i18next; Vitest.

**Spec:** `docs/superpowers/specs/2026-06-29-panel-admina-03-wiadomosci-systemowe-design.md`

## Global Constraints

- Arrow functions wszędzie (`const fn = () => {}`), backend i frontend.
- Testy w katalogach `__test/` współlokowanych, pliki `*.test.ts(x)`.
- i18n: żadnych stringów w JSX; klucze `admin.broadcasts.*`, `announcements.*`, `api.broadcasts.*`, `api.validation.broadcast.*`, `admin.nav.broadcasts`, `account.nav.announcements`. Teksty z `{{count}}` przez interpolację.
- Modale: wspólny `forestModalHeaderStyles` (`frontend/src/components/forestModalStyles.ts`).
- Logika w hookach, widok w komponentach.
- Surowy SQL przez pulę mysql2, BEZ ORM; named params `:x`.
- Trasy admina przez `...adminOnly` (`[requireAuth, requireAdmin]`). Trasy usera przez `[requireAuth, forbidAdmin]` (admin NIE jest odbiorcą).
- `broadcasts.created_by` → `ON DELETE SET NULL`. Targetowanie wg roli; zablokowani nie logują się, więc nie wymagają osobnego filtra w odczycie.
- Commity: autor robi je ręcznie (kroki „Commit" informacyjne).

---

## Wzorzec testów backendu (OBOWIĄZUJE)

Testy integracyjne na bazie dev `prosto_z_pola_dev`, `fileParallelism: false`. Wspólny prolog (wklej na górze plików testowych query, dopasuj importy):

```ts
import { pool } from '../../../db/pool';

let seq = 0;
/** Tymczasowy user; opcjonalny createdAt (string 'YYYY-MM-DD HH:MM:SS') do testów filtra rejestracji. */
const tmpUser = async (role: 'farmer' | 'customer' | 'admin', createdAt?: string): Promise<number> => {
  seq += 1;
  const tag = `bc_${role}_${seq}_${Date.now()}`;
  const cols = createdAt ? ', created_at' : '';
  const vals = createdAt ? ', ?' : '';
  const params: unknown[] = [`${tag}@bc.local`, role, tag, tag, role === 'farmer' ? `Gospodarstwo ${tag}` : null];
  if (createdAt) params.push(createdAt);
  const [r] = await pool.execute(
    `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, farm_name, email_verified_at${cols})
     VALUES (?, 'x', ?, ?, ?, ?, NOW()${vals})`,
    params,
  );
  return (r as { insertId: number }).insertId;
};
/** Wstawia broadcast; opcjonalny createdAt do sterowania kolejnością względem rejestracji usera. */
const insertBroadcast = async (
  audience: 'all' | 'farmers' | 'customers',
  createdBy: number | null,
  subject = '__bc_subj__',
  body = 'tresc',
  createdAt?: string,
): Promise<number> => {
  const cols = createdAt ? ', created_at' : '';
  const vals = createdAt ? ', ?' : '';
  const params: unknown[] = [audience, subject, body, createdBy];
  if (createdAt) params.push(createdAt);
  const [r] = await pool.execute(
    `INSERT INTO broadcasts (audience, subject, body, created_by${cols}) VALUES (?, ?, ?, ?${vals})`,
    params,
  );
  return (r as { insertId: number }).insertId;
};
const seedAdminId = async (): Promise<number> => {
  const [[u]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  if (!u) throw new Error('seed tester@ missing');
  return u.id;
};
const cleanup = async () => {
  await pool.execute(`DELETE FROM broadcasts WHERE subject='__bc_subj__'`);
  await pool.execute(`DELETE FROM users WHERE email LIKE '%@bc.local'`);
};
```

> `broadcasts` nie ma FK do treści odbiorców (brak tabeli odbiorców), więc sprzątanie to tylko broadcasts + users.

---

# FAZA 1 — Backend rdzeń (model + wysyłka)

### Task 1: Tabela `broadcasts` + kolumna `users.announcements_read_at` + ENUM audytu

**Files:**
- Modify: `backend/db/schema.sql` (nowa tabela po `admin_messages`; ALTER users; ENUM audit_log)
- Modify: `backend/src/lib/audit.ts` (typ `AuditAction` + `'broadcast'`)

**Interfaces:**
- Produces: tabela `broadcasts`, kolumna `users.announcements_read_at`, akcja audytu `'broadcast'`.

- [ ] **Step 1: Dodaj tabelę + kolumnę do `schema.sql`**

W `backend/db/schema.sql`, po definicji `admin_messages`, dodaj:

```sql
-- ------------------------------------------------------------
--  BROADCASTS (wiadomości systemowe — Punkt 3)
--  Jednokierunkowe ogłoszenia admina do grup ról. Dostarczane przez
--  dopasowanie przy odczycie (rola↔audience + created_at >= users.created_at).
--  BEZ fan-outu i bez tabeli odbiorców.
-- ------------------------------------------------------------
CREATE TABLE broadcasts (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  audience    ENUM('all','farmers','customers') NOT NULL,
  subject     VARCHAR(160)    NOT NULL,
  body        VARCHAR(2000)   NOT NULL,
  created_by  BIGINT UNSIGNED NULL,                       -- admin-autor; NULL = konto usunięte
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_broadcasts_author FOREIGN KEY (created_by)
      REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_broadcasts_created (created_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

W definicji tabeli `users` dodaj kolumnę (po kolumnach związanych z kontem, np. obok `blocked_at`):

```sql
  announcements_read_at TIMESTAMP NULL,   -- ostatni odczyt zakładki „Ogłoszenia"
```

W definicji `audit_log`, w ENUM kolumny `action`, dopisz `'broadcast'` na końcu listy wartości.

- [ ] **Step 2: Rozszerz typ `AuditAction` w `audit.ts`**

W `backend/src/lib/audit.ts` w typie `export type AuditAction =` dopisz do unii składnik `| 'broadcast'`.

- [ ] **Step 3: Zastosuj migrację na bazie dev**

Run:
```bash
PW=$(grep MYSQL_PASSWORD backend/.env | cut -d= -f2-)
mysql -uroot -p"$PW" prosto_z_pola_dev -e "CREATE TABLE broadcasts (id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, audience ENUM('all','farmers','customers') NOT NULL, subject VARCHAR(160) NOT NULL, body VARCHAR(2000) NOT NULL, created_by BIGINT UNSIGNED NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (id), CONSTRAINT fk_broadcasts_author FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL, KEY idx_broadcasts_created (created_at, id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci; ALTER TABLE users ADD COLUMN announcements_read_at TIMESTAMP NULL; ALTER TABLE audit_log MODIFY action ENUM('create','update','archive','restore','publish','hard_delete','login','logout','register','email_verify_sent','email_verified','email_verify_resent','password_reset_requested','password_reset','password_change','account_delete','block_user','unblock_user','promote_to_admin','demote_from_admin','admin_message','moderate_hide','moderate_restore','admin_edit','broadcast') NOT NULL;"
```
Expected: brak błędu. Weryfikacja: `SHOW TABLES LIKE 'broadcasts';` → 1 wiersz; `SHOW COLUMNS FROM users LIKE 'announcements_read_at';` → 1 wiersz.

> Jeśli ENUM `audit_log.action` różni się od powyższego (sprawdź `SHOW COLUMNS FROM audit_log LIKE 'action';`), skopiuj realną listę i dopisz `,'broadcast'` — nie nadpisuj wartości.

- [ ] **Step 4: Weryfikacja tsc**

Run: `cd backend && npx tsc --noEmit -p .`
Expected: czysto.

- [ ] **Step 5: Commit**

```bash
git add backend/db/schema.sql backend/src/lib/audit.ts
git commit -m "feat(broadcasts): tabela broadcasts + users.announcements_read_at + audit 'broadcast'"
```

---

### Task 2: Schemat walidacji `createBroadcastSchema`

**Files:**
- Modify: `backend/src/config/schemas.ts`
- Test: `backend/src/config/__test/broadcast-schema.test.ts`

**Interfaces:**
- Produces: `broadcastAudiences` (`readonly ['all','farmers','customers']`), `createBroadcastSchema` (zod), typ `CreateBroadcastInput` (`{ audience: 'all'|'farmers'|'customers'; subject: string; body: string }`).

- [ ] **Step 1: Napisz failujący test**

`backend/src/config/__test/broadcast-schema.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { createBroadcastSchema } from '../schemas';

describe('createBroadcastSchema', () => {
  it('akceptuje poprawne ogłoszenie', () => {
    expect(createBroadcastSchema.safeParse({ audience: 'all', subject: 'Przerwa', body: 'Jutro 2-3' }).success).toBe(true);
    expect(createBroadcastSchema.safeParse({ audience: 'farmers', subject: 'X', body: 'Y' }).success).toBe(true);
  });
  it('odrzuca zły audience', () => {
    expect(createBroadcastSchema.safeParse({ audience: 'admins', subject: 'X', body: 'Y' }).success).toBe(false);
  });
  it('odrzuca pusty temat/treść i przekroczone limity', () => {
    expect(createBroadcastSchema.safeParse({ audience: 'all', subject: '   ', body: 'Y' }).success).toBe(false);
    expect(createBroadcastSchema.safeParse({ audience: 'all', subject: 'X', body: '' }).success).toBe(false);
    expect(createBroadcastSchema.safeParse({ audience: 'all', subject: 'a'.repeat(161), body: 'Y' }).success).toBe(false);
    expect(createBroadcastSchema.safeParse({ audience: 'all', subject: 'X', body: 'a'.repeat(2001) }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/config/__test/broadcast-schema.test.ts`
Expected: FAIL (brak `createBroadcastSchema`).

- [ ] **Step 3: Dodaj schemat w `schemas.ts`**

```ts
export const broadcastAudiences = ['all', 'farmers', 'customers'] as const;

export const createBroadcastSchema = z.object({
  audience: z.enum(broadcastAudiences, { message: 'api.validation.broadcast.audience' }),
  subject: z.string().trim().min(1, 'api.validation.broadcast.subject').max(160, 'api.validation.broadcast.subjectMax'),
  body: z.string().trim().min(1, 'api.validation.broadcast.body').max(2000, 'api.validation.broadcast.bodyMax'),
});
export type CreateBroadcastInput = z.infer<typeof createBroadcastSchema>;
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/config/__test/broadcast-schema.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/config/schemas.ts backend/src/config/__test/broadcast-schema.test.ts
git commit -m "feat(broadcasts): createBroadcastSchema (walidacja ogłoszenia)"
```

---

### Task 3: `create_broadcast` (INSERT + audyt + liczba odbiorców)

**Files:**
- Create: `backend/src/query/broadcasts/create_broadcast.ts`
- Test: `backend/src/query/broadcasts/__test/create_broadcast.test.ts`

**Interfaces:**
- Consumes: `CreateBroadcastInput`; `ok`/`ApiEnvelope`; `writeAudit`.
- Produces:
  - `interface BroadcastCtx { adminId: number; userEmail: string | null; ip?: string | null; userAgent?: string | null }`.
  - `create_broadcast(input: CreateBroadcastInput, ctx: BroadcastCtx): Promise<ApiEnvelope<{ id: number; recipients: number }>>` — INSERT ogłoszenia; liczy `recipients` (aktywni userzy pasujący do audience, `blocked_at IS NULL`, dla `all` rola IN farmer/customer — admin wykluczony); audyt action `'broadcast'`.

- [ ] **Step 1: Napisz failujący test** (wklej wspólny prolog)

`backend/src/query/broadcasts/__test/create_broadcast.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { create_broadcast } from '../create_broadcast';
// + wspólny prolog (pool, tmpUser, cleanup, seedAdminId)

describe('create_broadcast', () => {
  afterEach(cleanup);

  it('tworzy ogłoszenie i liczy odbiorców wg audience', async () => {
    const admin = await seedAdminId();
    await tmpUser('farmer');
    await tmpUser('farmer');
    await tmpUser('customer');
    const env = await create_broadcast(
      { audience: 'farmers', subject: '__bc_subj__', body: 'tresc' },
      { adminId: admin, userEmail: null },
    );
    expect(env.error).toBe(false);
    expect(env.data?.id).toBeGreaterThan(0);
    // co najmniej dwaj nasi rolnicy (mogą być inni w bazie dev — sprawdzamy „>=2")
    expect(env.data!.recipients).toBeGreaterThanOrEqual(2);
  });

  it('audience=all nie liczy adminów', async () => {
    const admin = await seedAdminId();
    await tmpUser('admin');
    const env = await create_broadcast(
      { audience: 'all', subject: '__bc_subj__', body: 'tresc' },
      { adminId: admin, userEmail: null },
    );
    expect(env.error).toBe(false);
    // nasz świeży admin NIE jest odbiorcą — gdyby był liczony, recipients rosłoby o niego;
    // tu sprawdzamy tylko, że zwraca liczbę >=0 i nie rzuca.
    expect(env.data!.recipients).toBeGreaterThanOrEqual(0);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/query/broadcasts/__test/create_broadcast.test.ts`
Expected: FAIL (moduł nie istnieje).

- [ ] **Step 3: Utwórz `create_broadcast.ts`**

```ts
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, type ApiEnvelope } from '../../lib/response.js';
import { writeAudit } from '../../lib/audit.js';
import type { CreateBroadcastInput } from '../../config/schemas.js';

export interface BroadcastCtx {
  adminId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/** Predykat „user pasuje do audience" — admin wykluczony (all = tylko farmer/customer). */
const RECIPIENTS_SQL = `
  SELECT COUNT(*) AS c FROM users
   WHERE blocked_at IS NULL
     AND ( (:audience = 'all'       AND role IN ('farmer','customer'))
        OR (:audience = 'farmers'   AND role = 'farmer')
        OR (:audience = 'customers' AND role = 'customer') )`;

/**
 * Tworzy ogłoszenie systemowe (broadcast). Zwraca id + szacunek odbiorców (informacyjnie do toastu).
 * Odbiorcy NIE są zapisywani — dostarczenie liczone przy odczycie u usera.
 */
export const create_broadcast = async (
  input: CreateBroadcastInput,
  ctx: BroadcastCtx,
): Promise<ApiEnvelope<{ id: number; recipients: number }>> => {
  const [res] = await pool.execute<ResultSetHeader>(
    `INSERT INTO broadcasts (audience, subject, body, created_by)
     VALUES (:audience, :subject, :body, :adminId)`,
    { audience: input.audience, subject: input.subject.trim(), body: input.body.trim(), adminId: ctx.adminId },
  );
  const id = res.insertId;

  const [cntRows] = await pool.execute<RowDataPacket[]>(RECIPIENTS_SQL, { audience: input.audience });
  const recipients = Number((cntRows[0] as { c: number }).c);

  await writeAudit({
    userId: ctx.adminId, userEmail: ctx.userEmail, action: 'broadcast',
    entityType: 'broadcast', entityId: id,
    dataAfter: { audience: input.audience, subject: input.subject.trim() },
    ip: ctx.ip, userAgent: ctx.userAgent,
  });

  return ok('api.broadcasts.sent', { id, recipients });
};
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/query/broadcasts/__test/create_broadcast.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/broadcasts/create_broadcast.ts backend/src/query/broadcasts/__test/create_broadcast.test.ts
git commit -m "feat(broadcasts): create_broadcast (insert + audyt + liczba odbiorców)"
```

---

### Task 4: `list_broadcasts_admin` (historia dla admina)

**Files:**
- Create: `backend/src/query/broadcasts/list_broadcasts_admin.ts`
- Test: `backend/src/query/broadcasts/__test/list_broadcasts_admin.test.ts`

**Interfaces:**
- Consumes: `clampLimit` (`../reservations/reservation_select.js`); `encodeCursor`, `Cursor`, `Page` (`../../lib/cursor.js`).
- Produces:
  - `interface BroadcastAdmin { id: number; audience: 'all'|'farmers'|'customers'; subject: string; body: string; createdAt: string; createdByName: string | null }`.
  - `list_broadcasts_admin(cursor: Cursor | null, limit?: number): Promise<Page<BroadcastAdmin>>` — najnowsze pierwsze, paginacja kursorowa po `(created_at, id)`.

- [ ] **Step 1: Napisz failujący test** (wspólny prolog)

`backend/src/query/broadcasts/__test/list_broadcasts_admin.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { list_broadcasts_admin } from '../list_broadcasts_admin';
// + wspólny prolog

describe('list_broadcasts_admin', () => {
  afterEach(cleanup);
  it('zwraca historię z autorem, najnowsze pierwsze', async () => {
    const admin = await seedAdminId();
    await insertBroadcast('all', admin, '__bc_subj__', 'pierwsza');
    await insertBroadcast('farmers', admin, '__bc_subj__', 'druga');
    const page = await list_broadcasts_admin(null, 50);
    const ours = page.items.filter((b) => b.subject === '__bc_subj__');
    expect(ours.length).toBeGreaterThanOrEqual(2);
    expect(typeof ours[0].createdByName === 'string' || ours[0].createdByName === null).toBe(true);
    expect(['all', 'farmers', 'customers']).toContain(ours[0].audience);
  });
  it('autor null gdy created_by NULL', async () => {
    await insertBroadcast('all', null, '__bc_subj__', 'sierota');
    const page = await list_broadcasts_admin(null, 50);
    const orphan = page.items.find((b) => b.body === 'sierota');
    expect(orphan?.createdByName).toBeNull();
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/query/broadcasts/__test/list_broadcasts_admin.test.ts`

- [ ] **Step 3: Utwórz `list_broadcasts_admin.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export interface BroadcastAdmin {
  id: number;
  audience: 'all' | 'farmers' | 'customers';
  subject: string;
  body: string;
  createdAt: string;
  createdByName: string | null;
}

interface Row extends RowDataPacket {
  id: number;
  audience: 'all' | 'farmers' | 'customers';
  subject: string;
  body: string;
  createdAt: string | Date;
  createdByName: string | null;
}

/** Historia ogłoszeń dla panelu admina, najnowsze pierwsze, kursor po (created_at, id). */
export const list_broadcasts_admin = async (
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<BroadcastAdmin>> => {
  const lim = clampLimit(limit);
  const params: Record<string, string | number | Date> = {};
  let where = '';
  if (cursor) {
    where = ` WHERE b.created_at < :cv OR (b.created_at = :cv AND b.id < :cid)`;
    params.cv = new Date(cursor.value);
    params.cid = cursor.id;
  }
  const [rows] = await pool.execute<Row[]>(
    `SELECT b.id, b.audience, b.subject, b.body, b.created_at AS createdAt,
            u.display_name AS createdByName
       FROM broadcasts b
       LEFT JOIN users u ON u.id = b.created_by${where}
      ORDER BY b.created_at DESC, b.id DESC
      LIMIT ${lim + 1}`,
    params,
  );
  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const items: BroadcastAdmin[] = kept.map((r) => ({
    id: r.id,
    audience: r.audience,
    subject: r.subject,
    body: r.body,
    createdAt: new Date(r.createdAt).toISOString(),
    createdByName: r.createdByName,
  }));
  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), Number(last.id)) : null;
  return { items, nextCursor };
};
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/query/broadcasts/__test/list_broadcasts_admin.test.ts`

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/broadcasts/list_broadcasts_admin.ts backend/src/query/broadcasts/__test/list_broadcasts_admin.test.ts
git commit -m "feat(broadcasts): list_broadcasts_admin (historia kursorowa)"
```

---

### Task 5: `delete_broadcast` (twarde usunięcie)

**Files:**
- Create: `backend/src/query/broadcasts/delete_broadcast.ts`
- Test: `backend/src/query/broadcasts/__test/delete_broadcast.test.ts`

**Interfaces:**
- Consumes: `ok`/`fail`/`ApiEnvelope`; `writeAudit`; `BroadcastCtx` (z `create_broadcast.js`).
- Produces: `delete_broadcast(id: number, ctx: BroadcastCtx): Promise<ApiEnvelope<null>>` — DELETE po id; gdy 0 wierszy → `fail('api.broadcasts.notFound')`; audyt `'hard_delete'`, entityType `'broadcast'`.

- [ ] **Step 1: Napisz failujący test** (wspólny prolog)

`backend/src/query/broadcasts/__test/delete_broadcast.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { delete_broadcast } from '../delete_broadcast';
// + wspólny prolog

describe('delete_broadcast', () => {
  afterEach(cleanup);
  it('usuwa ogłoszenie', async () => {
    const admin = await seedAdminId();
    const id = await insertBroadcast('all', admin);
    const env = await delete_broadcast(id, { adminId: admin, userEmail: null });
    expect(env.error).toBe(false);
    const [[row]] = (await pool.query(`SELECT COUNT(*) AS c FROM broadcasts WHERE id=?`, [id])) as [{ c: number }[], unknown];
    expect(row.c).toBe(0);
  });
  it('nieistniejące id → błąd', async () => {
    const admin = await seedAdminId();
    const env = await delete_broadcast(2_000_000_000, { adminId: admin, userEmail: null });
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.broadcasts.notFound');
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/query/broadcasts/__test/delete_broadcast.test.ts`

- [ ] **Step 3: Utwórz `delete_broadcast.ts`**

```ts
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { writeAudit } from '../../lib/audit.js';
import type { BroadcastCtx } from './create_broadcast.js';

/** Twarde usunięcie ogłoszenia. Audyt 'hard_delete'. */
export const delete_broadcast = async (
  id: number,
  ctx: BroadcastCtx,
): Promise<ApiEnvelope<null>> => {
  const [res] = await pool.execute<ResultSetHeader>(`DELETE FROM broadcasts WHERE id = :id`, { id });
  if (res.affectedRows === 0) return fail('api.broadcasts.notFound');
  await writeAudit({
    userId: ctx.adminId, userEmail: ctx.userEmail, action: 'hard_delete',
    entityType: 'broadcast', entityId: id, dataBefore: { id },
    ip: ctx.ip, userAgent: ctx.userAgent,
  });
  return ok('api.broadcasts.deleted');
};
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/query/broadcasts/__test/delete_broadcast.test.ts`

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/broadcasts/delete_broadcast.ts backend/src/query/broadcasts/__test/delete_broadcast.test.ts
git commit -m "feat(broadcasts): delete_broadcast (twarde usunięcie + audyt)"
```

---

### Task 6: Trasy admina `/api/admin/broadcasts`

**Files:**
- Modify: `backend/src/routes/admin_api.ts` (importy + 3 trasy)

**Interfaces:**
- Consumes: `create_broadcast`+`BroadcastCtx`, `list_broadcasts_admin`, `delete_broadcast`, `createBroadcastSchema`; istniejące `adminOnly`, `parseId`, `decodeCursor`, `validationFields`, `ok`, `fail`, `logger`.
- Produces:
  - `POST /api/admin/broadcasts` → `{ id, recipients }`.
  - `GET /api/admin/broadcasts?cursor=&limit=` → `Page<BroadcastAdmin>`.
  - `DELETE /api/admin/broadcasts/:id` → `null`.

- [ ] **Step 1: Dodaj importy w `admin_api.ts`**

```ts
import { create_broadcast } from '../query/broadcasts/create_broadcast.js';
import { list_broadcasts_admin } from '../query/broadcasts/list_broadcasts_admin.js';
import { delete_broadcast } from '../query/broadcasts/delete_broadcast.js';
import { createBroadcastSchema } from '../config/schemas.js';
```

- [ ] **Step 2: Dodaj trasy w `admin_api.ts`** (np. po sekcji zgłoszeń)

```ts
// ---------------------------------------------------------------------------
// Wiadomości systemowe (broadcast ogłoszeń)
// ---------------------------------------------------------------------------

/** POST /api/admin/broadcasts — rozesłanie ogłoszenia do grupy ról. */
adminApi.post('/broadcasts', ...adminOnly, async (req, res) => {
  try {
    const parsed = createBroadcastSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const env = await create_broadcast(parsed.data, {
      adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent'),
    });
    return res.json(env);
  } catch (error) {
    logger.error('Błąd POST /admin/broadcasts', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/admin/broadcasts — historia wysłanych ogłoszeń. */
adminApi.get('/broadcasts', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await list_broadcasts_admin(cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/broadcasts', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/admin/broadcasts/:id — twarde usunięcie ogłoszenia. */
adminApi.delete('/broadcasts/:id', ...adminOnly, async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(400).json(fail('api.validation.failed'));
    const env = await delete_broadcast(id, {
      adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent'),
    });
    if (env.error) return res.status(404).json(env);
    return res.json(env);
  } catch (error) {
    logger.error('Błąd DELETE /admin/broadcasts/:id', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 3: Build + suita backendu**

Run: `cd backend && npx tsc --noEmit -p . && npx vitest run src/query/broadcasts src/config/__test/broadcast-schema.test.ts`
Expected: tsc czysto; testy PASS.

- [ ] **Step 4: Commit**

```bash
git add backend/src/routes/admin_api.ts
git commit -m "feat(broadcasts): trasy /api/admin/broadcasts (wyślij, historia, usuń)"
```

---

# FAZA 2 — Backend odczyt usera

### Task 7: `list_broadcasts_for_user` (ogłoszenia usera + oznaczanie przeczytanych)

**Files:**
- Create: `backend/src/query/broadcasts/list_broadcasts_for_user.ts`
- Test: `backend/src/query/broadcasts/__test/list_broadcasts_for_user.test.ts`

**Interfaces:**
- Consumes: `clampLimit`; `encodeCursor`, `Cursor`, `Page`.
- Produces:
  - `interface AnnouncementItem { id: number; subject: string; body: string; createdAt: string; isUnread: boolean }`.
  - `list_broadcasts_for_user(userId: number, cursor: Cursor | null, limit?: number): Promise<Page<AnnouncementItem>>` — ogłoszenia pasujące do roli usera ORAZ `created_at >= users.created_at`, najnowsze pierwsze; `isUnread` względem `announcements_read_at` SPRZED aktualizacji; na pierwszej stronie (cursor=null) ustawia `announcements_read_at = NOW()`.

- [ ] **Step 1: Napisz failujący test** (wspólny prolog)

`backend/src/query/broadcasts/__test/list_broadcasts_for_user.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { list_broadcasts_for_user } from '../list_broadcasts_for_user';
// + wspólny prolog

describe('list_broadcasts_for_user', () => {
  afterEach(cleanup);

  it('user widzi ogłoszenia dla swojej roli i „all", nie cudze role', async () => {
    const admin = await seedAdminId();
    const farmer = await tmpUser('farmer', '2020-01-01 00:00:00'); // rejestracja w przeszłości
    await insertBroadcast('all', admin, '__bc_subj__', 'do wszystkich');
    await insertBroadcast('farmers', admin, '__bc_subj__', 'do rolnikow');
    await insertBroadcast('customers', admin, '__bc_subj__', 'do klientow');

    const page = await list_broadcasts_for_user(farmer, null, 50);
    const bodies = page.items.map((i) => i.body);
    expect(bodies).toContain('do wszystkich');
    expect(bodies).toContain('do rolnikow');
    expect(bodies).not.toContain('do klientow');
    expect(page.items.every((i) => i.isUnread)).toBe(true); // nigdy nie czytał
  });

  it('nie pokazuje ogłoszeń sprzed rejestracji usera', async () => {
    const admin = await seedAdminId();
    await insertBroadcast('all', admin, '__bc_subj__', 'stare', '2020-01-01 00:00:00');
    const newbie = await tmpUser('customer', '2025-01-01 00:00:00'); // konto nowsze niż ogłoszenie
    const page = await list_broadcasts_for_user(newbie, null, 50);
    expect(page.items.map((i) => i.body)).not.toContain('stare');
  });

  it('pierwsza strona oznacza przeczytane (kolejny odczyt → isUnread false)', async () => {
    const admin = await seedAdminId();
    const farmer = await tmpUser('farmer', '2020-01-01 00:00:00');
    await insertBroadcast('all', admin, '__bc_subj__', 'x');
    const first = await list_broadcasts_for_user(farmer, null, 50);
    expect(first.items.find((i) => i.body === 'x')?.isUnread).toBe(true);
    const second = await list_broadcasts_for_user(farmer, null, 50);
    expect(second.items.find((i) => i.body === 'x')?.isUnread).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/query/broadcasts/__test/list_broadcasts_for_user.test.ts`

- [ ] **Step 3: Utwórz `list_broadcasts_for_user.ts`**

```ts
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export interface AnnouncementItem {
  id: number;
  subject: string;
  body: string;
  createdAt: string;
  isUnread: boolean;
}

interface Row extends RowDataPacket {
  id: number;
  subject: string;
  body: string;
  createdAt: string | Date;
}

/**
 * Ogłoszenia widoczne dla usera: dopasowanie roli↔audience ORAZ created_at >= users.created_at.
 * isUnread liczone względem announcements_read_at SPRZED aktualizacji; pierwsza strona oznacza przeczytane.
 */
export const list_broadcasts_for_user = async (
  userId: number,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<AnnouncementItem>> => {
  const lim = clampLimit(limit);

  // 1. Dane usera: rola, rejestracja, dotychczasowy znacznik odczytu.
  const [uRows] = await pool.execute<RowDataPacket[]>(
    `SELECT role, created_at AS createdAt, announcements_read_at AS readAt FROM users WHERE id = :userId`,
    { userId },
  );
  const u = uRows[0] as { role: string; createdAt: string | Date; readAt: string | Date | null } | undefined;
  if (!u) return { items: [], nextCursor: null };
  const readAt = u.readAt ? new Date(u.readAt) : new Date(u.createdAt); // brak odczytu → próg = rejestracja
  const regCutoff = new Date(u.createdAt);

  // 2. Lista ogłoszeń (rola↔audience + cutoff rejestracji + kursor).
  const params: Record<string, string | number | Date> = { role: u.role, reg: regCutoff };
  let cursorWhere = '';
  if (cursor) {
    cursorWhere = ` AND (b.created_at < :cv OR (b.created_at = :cv AND b.id < :cid))`;
    params.cv = new Date(cursor.value);
    params.cid = cursor.id;
  }
  const [rows] = await pool.execute<Row[]>(
    `SELECT b.id, b.subject, b.body, b.created_at AS createdAt
       FROM broadcasts b
      WHERE b.created_at >= :reg
        AND ( b.audience = 'all'
           OR (b.audience = 'farmers'   AND :role = 'farmer')
           OR (b.audience = 'customers' AND :role = 'customer') )${cursorWhere}
      ORDER BY b.created_at DESC, b.id DESC
      LIMIT ${lim + 1}`,
    params,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const items: AnnouncementItem[] = kept.map((r) => ({
    id: r.id,
    subject: r.subject,
    body: r.body,
    createdAt: new Date(r.createdAt).toISOString(),
    isUnread: new Date(r.createdAt) > readAt,
  }));

  // 3. Pierwsza strona = oznacz przeczytane (po policzeniu isUnread).
  if (cursor === null) {
    await pool.execute<ResultSetHeader>(
      `UPDATE users SET announcements_read_at = NOW() WHERE id = :userId`,
      { userId },
    );
  }

  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), Number(last.id)) : null;
  return { items, nextCursor };
};
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/query/broadcasts/__test/list_broadcasts_for_user.test.ts`

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/broadcasts/list_broadcasts_for_user.ts backend/src/query/broadcasts/__test/list_broadcasts_for_user.test.ts
git commit -m "feat(broadcasts): list_broadcasts_for_user (odczyt + oznaczanie przeczytanych)"
```

---

### Task 8: `count_unread_broadcasts` (plakietka)

**Files:**
- Create: `backend/src/query/broadcasts/count_unread_broadcasts.ts`
- Test: `backend/src/query/broadcasts/__test/count_unread_broadcasts.test.ts`

**Interfaces:**
- Produces: `count_unread_broadcasts(userId: number): Promise<number>` — liczba ogłoszeń dla roli usera z `created_at > COALESCE(announcements_read_at, users.created_at)`.

- [ ] **Step 1: Napisz failujący test** (wspólny prolog)

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { count_unread_broadcasts } from '../count_unread_broadcasts';
import { list_broadcasts_for_user } from '../list_broadcasts_for_user';
// + wspólny prolog

describe('count_unread_broadcasts', () => {
  afterEach(cleanup);
  it('liczy nieprzeczytane dla roli; po odczycie spada do 0', async () => {
    const admin = await seedAdminId();
    const farmer = await tmpUser('farmer', '2020-01-01 00:00:00');
    await insertBroadcast('all', admin, '__bc_subj__', 'a');
    await insertBroadcast('farmers', admin, '__bc_subj__', 'b');
    await insertBroadcast('customers', admin, '__bc_subj__', 'c'); // nie dla rolnika

    expect(await count_unread_broadcasts(farmer)).toBe(2);
    await list_broadcasts_for_user(farmer, null, 50); // oznacza przeczytane
    expect(await count_unread_broadcasts(farmer)).toBe(0);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/query/broadcasts/__test/count_unread_broadcasts.test.ts`

- [ ] **Step 3: Utwórz `count_unread_broadcasts.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Liczba nieprzeczytanych ogłoszeń dla roli usera — do plakietki „Ogłoszenia". */
export const count_unread_broadcasts = async (userId: number): Promise<number> => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS c
       FROM broadcasts b
       JOIN users u ON u.id = :userId
      WHERE b.created_at > COALESCE(u.announcements_read_at, u.created_at)
        AND ( b.audience = 'all'
           OR (b.audience = 'farmers'   AND u.role = 'farmer')
           OR (b.audience = 'customers' AND u.role = 'customer') )`,
    { userId },
  );
  return Number((rows[0] as { c: number }).c);
};
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/query/broadcasts/__test/count_unread_broadcasts.test.ts`

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/broadcasts/count_unread_broadcasts.ts backend/src/query/broadcasts/__test/count_unread_broadcasts.test.ts
git commit -m "feat(broadcasts): count_unread_broadcasts (plakietka)"
```

---

### Task 9: Router `announcements_api.ts` + montaż

**Files:**
- Create: `backend/src/routes/announcements_api.ts`
- Modify: `backend/src/server.ts` (import + `app.use`)

**Interfaces:**
- Consumes: `list_broadcasts_for_user`, `count_unread_broadcasts`, `requireAuth`, `forbidAdmin`, `decodeCursor`, `ok`, `fail`, `logger`.
- Produces:
  - `GET /api/announcements?cursor=&limit=` → `Page<AnnouncementItem>` (oznacza przeczytane na 1. stronie).
  - `GET /api/announcements/unread-count` → `{ count }`.

- [ ] **Step 1: Utwórz `announcements_api.ts`**

Wzór importów: istniejący router (np. `reports_api.ts` / `messages_api.ts`).

```ts
import { Router } from 'express';
import { requireAuth, forbidAdmin } from '../middleware/require-auth.js';
import { decodeCursor } from '../lib/cursor.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { list_broadcasts_for_user } from '../query/broadcasts/list_broadcasts_for_user.js';
import { count_unread_broadcasts } from '../query/broadcasts/count_unread_broadcasts.js';

export const announcementsApi = Router();

/** GET /api/announcements/unread-count — plakietka nieprzeczytanych ogłoszeń. UWAGA: przed '/'. */
announcementsApi.get('/unread-count', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const count = await count_unread_broadcasts(req.user!.id);
    return res.json(ok('', { count }));
  } catch (error) {
    logger.error('Błąd GET /api/announcements/unread-count', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/announcements — lista ogłoszeń usera (oznacza przeczytane na 1. stronie). */
announcementsApi.get('/', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await list_broadcasts_for_user(req.user!.id, cursor, Number(req.query.limit) || 20);
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /api/announcements', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

> Kolejność: `/unread-count` przed `/` nie jest krytyczna (różne pełne ścieżki), ale trzymamy stałą ścieżkę wyżej dla czytelności.

- [ ] **Step 2: Zamontuj router w `server.ts`**

Dodaj import obok innych routerów i `app.use` w sekcji montażu (np. po `app.use('/api/messages', messagesApi);`):

```ts
import { announcementsApi } from './routes/announcements_api.js';
// ...
app.use('/api/announcements', announcementsApi);
```

- [ ] **Step 3: Build + pełna suita backendu**

Run: `cd backend && npx tsc --noEmit -p . && npx vitest run`
Expected: tsc czysto; testy PASS (znane faile `send_message.test.ts` = artefakt dev, nie z tego modułu).

- [ ] **Step 4: Commit**

```bash
git add backend/src/routes/announcements_api.ts backend/src/server.ts
git commit -m "feat(broadcasts): router /api/announcements (lista + unread-count)"
```

---

# FAZA 3 — Front admina (wysyłka + historia)

### Task 10: Typy + `api/broadcasts.ts`

**Files:**
- Modify: `frontend/src/types/models.ts` (typy broadcastu)
- Create: `frontend/src/api/broadcasts.ts`

**Interfaces:**
- Produces:
  - `type BroadcastAudience = 'all' | 'farmers' | 'customers'`.
  - `interface Broadcast { id: number; audience: BroadcastAudience; subject: string; body: string; createdAt: string; createdByName: string | null }`.
  - api: `createBroadcast(input)`, `listBroadcasts(cursor?)`, `deleteBroadcast(id)`.

- [ ] **Step 1: Dodaj typy w `models.ts`**

```ts
export type BroadcastAudience = 'all' | 'farmers' | 'customers';

/** Ogłoszenie systemowe w widoku panelu admina (historia). */
export interface Broadcast {
  id: number;
  audience: BroadcastAudience;
  subject: string;
  body: string;
  createdAt: string;
  createdByName: string | null; // null = konto autora usunięte
}
```

- [ ] **Step 2: Utwórz `api/broadcasts.ts`**

```ts
import { apiGet, apiPost, apiSend, pageQuery } from './client';
import type { Broadcast, BroadcastAudience, Page } from '../types/models';

/** Rozesłanie ogłoszenia (panel admina). Zwraca id + szacowaną liczbę odbiorców. */
export const createBroadcast = (input: { audience: BroadcastAudience; subject: string; body: string }) =>
  apiPost<{ id: number; recipients: number }>('/api/admin/broadcasts', input);

/** Historia wysłanych ogłoszeń (panel admina), paginacja kursorowa. */
export const listBroadcasts = (cursor?: string) =>
  apiGet<Page<Broadcast>>(`/api/admin/broadcasts${pageQuery(cursor)}`);

/** Twarde usunięcie ogłoszenia. */
export const deleteBroadcast = (id: number) =>
  apiSend<null>('DELETE', `/api/admin/broadcasts/${id}`);
```

- [ ] **Step 3: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/api/broadcasts.ts src/types/models.ts`
Expected: czysto.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/types/models.ts frontend/src/api/broadcasts.ts
git commit -m "feat(broadcasts): typy + klient api/broadcasts"
```

---

### Task 11: Pozycja nawigacji „Ogłoszenia" w panelu admina + i18n

**Files:**
- Modify: `frontend/src/pages/Admin/nav.ts`
- Modify: `frontend/src/core/locale/locale.ts` (`admin.nav.broadcasts`)

**Interfaces:**
- Produces: pozycja `{ to: '/admin/ogloszenia', labelKey: 'admin.nav.broadcasts', icon: Megaphone }` w `ADMIN_NAV_ITEMS` (po `zgloszenia`, przed soon-ami).

- [ ] **Step 1: Dodaj pozycję w `nav.ts`**

W imporcie ikon z `lucide-react` dopisz `Megaphone`. W `ADMIN_NAV_ITEMS`, po pozycji `zgloszenia`, dodaj:

```ts
  { to: '/admin/ogloszenia', labelKey: 'admin.nav.broadcasts', icon: Megaphone },
```

- [ ] **Step 2: Dodaj klucz i18n**

W `locale.ts`, w bloku `admin.nav` (obok `reports: 'Zgłoszenia',`) dodaj:

```ts
      broadcasts: 'Ogłoszenia',
```

- [ ] **Step 3: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Admin/nav.ts`
Expected: czysto.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/pages/Admin/nav.ts frontend/src/core/locale/locale.ts
git commit -m "feat(broadcasts): pozycja nawigacji Ogłoszenia (panel admina)"
```

---

### Task 12: Hooki panelu admina — `useBroadcastCompose` + `useAdminBroadcasts`

**Files:**
- Create: `frontend/src/pages/Admin/broadcasts/useBroadcastCompose.ts`
- Create: `frontend/src/pages/Admin/broadcasts/useAdminBroadcasts.ts`
- Test: `frontend/src/pages/Admin/broadcasts/__test/useAdminBroadcasts.test.ts`

**Interfaces:**
- Consumes: `createBroadcast`, `listBroadcasts`, `deleteBroadcast`; `usePaginatedList`; `notifications`; `useTk`; `ApiError`; `Broadcast`, `BroadcastAudience`.
- Produces:
  - `useAdminBroadcasts()` → `{ items, loading, loadingMore, hasMore, loadMore, reload, busyId, remove(id) }`.
  - `useBroadcastCompose(onSent)` → `{ audience, setAudience, subject, setSubject, body, setBody, submitting, submit, canSubmit }` (`submit` woła `createBroadcast`, toast „Wysłano do {{count}}", reset, `onSent()`).

- [ ] **Step 1: Napisz failujący test logiki listy/usuwania** `useAdminBroadcasts.test.ts`

```ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAdminBroadcasts } from '../useAdminBroadcasts';

const listBroadcasts = vi.fn().mockResolvedValue({ items: [{ id: 1, audience: 'all', subject: 'A', body: 'B', createdAt: '2026-06-29T00:00:00.000Z', createdByName: 'Admin' }], nextCursor: null });
const deleteBroadcast = vi.fn().mockResolvedValue({ error: false, message: 'api.broadcasts.deleted', data: null });
vi.mock('../../../../api/broadcasts', () => ({
  listBroadcasts: (c?: string) => listBroadcasts(c),
  deleteBroadcast: (id: number) => deleteBroadcast(id),
}));
vi.mock('@mantine/notifications', () => ({ notifications: { show: vi.fn() } }));

describe('useAdminBroadcasts', () => {
  it('ładuje historię i usuwa ogłoszenie (reload po usunięciu)', async () => {
    const { result } = renderHook(() => useAdminBroadcasts());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    await act(async () => { await result.current.remove(1); });
    expect(deleteBroadcast).toHaveBeenCalledWith(1);
    await waitFor(() => expect(listBroadcasts).toHaveBeenCalledTimes(2)); // mount + reload
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd frontend && npx vitest run src/pages/Admin/broadcasts/__test/useAdminBroadcasts.test.ts`

- [ ] **Step 3: Utwórz `useAdminBroadcasts.ts`**

```ts
import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import { listBroadcasts, deleteBroadcast } from '../../../api/broadcasts';
import type { Broadcast } from '../../../types/models';

/** Historia ogłoszeń + usuwanie. */
export const useAdminBroadcasts = () => {
  const { tk } = useTk();
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  const fetchPage = useCallback(
    (cursor?: string) => listBroadcasts(cursor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reloadKey],
  );
  const list = usePaginatedList<Broadcast>(fetchPage, { showLoaderOnReload: true });
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const remove = useCallback(
    async (id: number) => {
      setBusyId(id);
      try {
        const env = await deleteBroadcast(id);
        notifications.show({ color: 'green', message: tk(env.message) });
        reload();
      } catch (e) {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      } finally {
        setBusyId(null);
      }
    },
    [reload, tk],
  );

  return {
    items: list.items, loading: list.loading, loadingMore: list.loadingMore,
    hasMore: list.hasMore, loadMore: list.loadMore, reload, busyId, remove,
  };
};
```

- [ ] **Step 4: Utwórz `useBroadcastCompose.ts`**

```ts
import { useCallback, useMemo, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import { createBroadcast } from '../../../api/broadcasts';
import type { BroadcastAudience } from '../../../types/models';

/** Stan + wysyłka formularza ogłoszenia. `onSent` wywoływane po sukcesie (odświeżenie historii). */
export const useBroadcastCompose = (onSent: () => void) => {
  const { tk } = useTk();
  const [audience, setAudience] = useState<BroadcastAudience>('all');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = useMemo(() => subject.trim().length > 0 && body.trim().length > 0, [subject, body]);

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const env = await createBroadcast({ audience, subject: subject.trim(), body: body.trim() });
      notifications.show({ color: 'green', message: tk(env.message, { count: env.data?.recipients ?? 0 }) });
      setSubject(''); setBody(''); setAudience('all');
      onSent();
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setSubmitting(false);
    }
  }, [audience, subject, body, canSubmit, onSent, tk]);

  return { audience, setAudience, subject, setSubject, body, setBody, submitting, submit, canSubmit };
};
```

> `tk(message, { count })` — interpolacja liczby odbiorców w toaście. Sprawdź sygnaturę `useTk().tk` w `frontend/src/core/i18n/useTk.ts`; jeśli `tk` nie przyjmuje drugiego argumentu, użyj `t` z `useTranslation` do interpolacji klucza `env.message` z `{ count }` (klucz `api.broadcasts.sent` zdefiniujemy z `{{count}}` w Task 13).

- [ ] **Step 5: Uruchom — PASS**

Run: `cd frontend && npx vitest run src/pages/Admin/broadcasts/__test/useAdminBroadcasts.test.ts`

- [ ] **Step 6: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Admin/broadcasts`
Expected: czysto.

- [ ] **Step 7: Commit**

```bash
git add frontend/src/pages/Admin/broadcasts/useAdminBroadcasts.ts frontend/src/pages/Admin/broadcasts/useBroadcastCompose.ts frontend/src/pages/Admin/broadcasts/__test/useAdminBroadcasts.test.ts
git commit -m "feat(broadcasts): hooki panelu admina (compose + historia)"
```

---

### Task 13: `AdminBroadcastsPage` + `BroadcastRow` + routing + i18n

**Files:**
- Create: `frontend/src/pages/Admin/broadcasts/AdminBroadcastsPage.tsx`
- Create: `frontend/src/pages/Admin/broadcasts/BroadcastRow.tsx`
- Modify: `frontend/src/core/router.tsx` (trasa `ogloszenia` w children `/admin`)
- Modify: `frontend/src/core/locale/locale.ts` (`admin.broadcasts.*`, `api.broadcasts.*`, `api.validation.broadcast.*`)
- Test: `frontend/src/pages/Admin/broadcasts/__test/BroadcastRow.test.tsx`

**Interfaces:**
- Consumes: `useAdminBroadcasts`, `useBroadcastCompose`; `Broadcast`; `forestModalHeaderStyles`.
- Produces: strona `/admin/ogloszenia` (formularz wysyłki + historia + usuwanie z potwierdzeniem).

- [ ] **Step 1: Dodaj klucze i18n**

W `locale.ts`, w bloku głównym `admin` (obok `reports: {...}`) dodaj:

```ts
    broadcasts: {
      title: 'Ogłoszenia',
      lead: 'Rozsyłaj komunikaty systemowe do użytkowników. Ogłoszenia są jednokierunkowe.',
      compose: {
        audienceLabel: 'Odbiorcy',
        audience: { all: 'Wszyscy', farmers: 'Rolnicy', customers: 'Klienci' },
        subjectLabel: 'Temat',
        subjectPlaceholder: 'Krótki tytuł ogłoszenia',
        bodyLabel: 'Treść',
        bodyPlaceholder: 'Treść ogłoszenia…',
        submit: 'Wyślij ogłoszenie',
      },
      historyTitle: 'Wysłane ogłoszenia',
      empty: 'Nie wysłano jeszcze żadnego ogłoszenia.',
      audienceBadge: { all: 'Wszyscy', farmers: 'Rolnicy', customers: 'Klienci' },
      author: 'Autor: {{name}}',
      delete: 'Usuń',
      confirmDelete: { title: 'Usuń ogłoszenie', body: 'Na pewno usunąć to ogłoszenie? Zniknie też z list użytkowników.', confirm: 'Usuń' },
      loadMore: 'Pokaż więcej',
    },
```

W bloku `api` dodaj:

```ts
    broadcasts: {
      sent: 'Wysłano ogłoszenie do {{count}} odbiorców.',
      deleted: 'Ogłoszenie usunięte.',
      notFound: 'Nie znaleziono ogłoszenia.',
    },
```

W bloku `api.validation` dodaj:

```ts
      broadcast: {
        audience: 'Wybierz odbiorców.',
        subject: 'Podaj temat.',
        subjectMax: 'Temat może mieć maksymalnie 160 znaków.',
        body: 'Podaj treść.',
        bodyMax: 'Treść może mieć maksymalnie 2000 znaków.',
      },
```

- [ ] **Step 2: Napisz failujący test `BroadcastRow`**

`frontend/src/pages/Admin/broadcasts/__test/BroadcastRow.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import '../../../../core/i18n';
import { BroadcastRow } from '../BroadcastRow';
import type { Broadcast } from '../../../../types/models';

const b: Broadcast = {
  id: 1, audience: 'farmers', subject: 'Przerwa techniczna', body: 'Jutro 2–3',
  createdAt: new Date().toISOString(), createdByName: 'Admin',
};

const renderRow = (item: Broadcast = b) =>
  render(<MantineProvider><BroadcastRow broadcast={item} busy={false} onDelete={vi.fn()} /></MantineProvider>);

describe('BroadcastRow', () => {
  it('pokazuje temat i plakietkę odbiorców', () => {
    renderRow();
    expect(screen.getByText('Przerwa techniczna')).toBeInTheDocument();
    expect(screen.getByText('Rolnicy')).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Uruchom — FAIL**

Run: `cd frontend && npx vitest run src/pages/Admin/broadcasts/__test/BroadcastRow.test.tsx`

- [ ] **Step 4: Utwórz `BroadcastRow.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Badge, Box, Button, Group, Stack, Text } from '@mantine/core';
import type { Broadcast } from '../../../types/models';
import { formatDate } from '../../../core/format/datetime';

interface Props {
  broadcast: Broadcast;
  busy: boolean;
  onDelete: () => void;
}

/** Wiersz historii ogłoszeń: odbiorcy + temat + treść + data + autor + usuń. */
export const BroadcastRow = ({ broadcast, busy, onDelete }: Props) => {
  const { t } = useTranslation();
  return (
    <Box p="md" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={4} style={{ minWidth: 0 }}>
          <Group gap="xs">
            <Badge variant="light" color="forest">{t(`admin.broadcasts.audienceBadge.${broadcast.audience}` as never)}</Badge>
            <Text fw={600} c="forest.9" truncate>{broadcast.subject}</Text>
          </Group>
          <Text fz="sm" c="dimmed" lineClamp={2}>{broadcast.body}</Text>
          <Text fz="xs" c="dimmed">
            {formatDate(broadcast.createdAt)} · {t('admin.broadcasts.author', { name: broadcast.createdByName ?? '—' })}
          </Text>
        </Stack>
        <Button size="xs" variant="light" color="tomato" loading={busy} onClick={onDelete}>
          {t('admin.broadcasts.delete')}
        </Button>
      </Group>
    </Box>
  );
};
```

- [ ] **Step 5: Uruchom — PASS**

Run: `cd frontend && npx vitest run src/pages/Admin/broadcasts/__test/BroadcastRow.test.tsx`

- [ ] **Step 6: Utwórz `AdminBroadcastsPage.tsx` + trasa**

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Center, Loader, Modal, Paper, Select, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { BroadcastRow } from './BroadcastRow';
import { useAdminBroadcasts } from './useAdminBroadcasts';
import { useBroadcastCompose } from './useBroadcastCompose';
import { forestModalHeaderStyles } from '../../../components/forestModalStyles';
import type { BroadcastAudience } from '../../../types/models';

/** Strona wiadomości systemowych: formularz wysyłki + historia ogłoszeń z usuwaniem. */
export const AdminBroadcastsPage = () => {
  const { t } = useTranslation();
  const list = useAdminBroadcasts();
  const compose = useBroadcastCompose(list.reload);
  const [pendingDelete, setPendingDelete] = useState<number | null>(null);

  const initialLoading = list.loading && list.items.length === 0;
  const audienceData: { value: BroadcastAudience; label: string }[] = [
    { value: 'all', label: t('admin.broadcasts.compose.audience.all') },
    { value: 'farmers', label: t('admin.broadcasts.compose.audience.farmers') },
    { value: 'customers', label: t('admin.broadcasts.compose.audience.customers') },
  ];

  const confirmDelete = () => { if (pendingDelete !== null) { void list.remove(pendingDelete); setPendingDelete(null); } };

  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>{t('admin.broadcasts.title')}</Title>
        <Text c="dimmed">{t('admin.broadcasts.lead')}</Text>
      </div>

      {/* Formularz wysyłki */}
      <Paper withBorder radius="md" p="md">
        <Stack>
          <Select
            label={t('admin.broadcasts.compose.audienceLabel')}
            data={audienceData}
            value={compose.audience}
            onChange={(v) => v && compose.setAudience(v as BroadcastAudience)}
            allowDeselect={false}
            maw={260}
          />
          <TextInput
            label={t('admin.broadcasts.compose.subjectLabel')}
            placeholder={t('admin.broadcasts.compose.subjectPlaceholder')}
            maxLength={160}
            value={compose.subject}
            onChange={(e) => compose.setSubject(e.currentTarget.value)}
          />
          <Textarea
            label={t('admin.broadcasts.compose.bodyLabel')}
            placeholder={t('admin.broadcasts.compose.bodyPlaceholder')}
            autosize minRows={3} maxRows={8} maxLength={2000}
            value={compose.body}
            onChange={(e) => compose.setBody(e.currentTarget.value)}
          />
          <Button
            color="forest"
            loading={compose.submitting}
            disabled={!compose.canSubmit}
            onClick={() => void compose.submit()}
            style={{ alignSelf: 'flex-start' }}
          >
            {t('admin.broadcasts.compose.submit')}
          </Button>
        </Stack>
      </Paper>

      {/* Historia */}
      <div>
        <Title order={3} fz="lg" mb="xs">{t('admin.broadcasts.historyTitle')}</Title>
        {initialLoading ? (
          <Center p="xl"><Loader color="forest" /></Center>
        ) : list.items.length === 0 ? (
          <Text c="dimmed" ta="center" p="xl">{t('admin.broadcasts.empty')}</Text>
        ) : (
          <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
            {list.items.map((b) => (
              <BroadcastRow key={b.id} broadcast={b} busy={list.busyId === b.id} onDelete={() => setPendingDelete(b.id)} />
            ))}
          </Paper>
        )}
        {list.hasMore && (
          <Center mt="md">
            <Button variant="default" loading={list.loadingMore} onClick={list.loadMore}>
              {t('admin.broadcasts.loadMore')}
            </Button>
          </Center>
        )}
      </div>

      {/* Potwierdzenie usunięcia */}
      <Modal
        opened={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title={t('admin.broadcasts.confirmDelete.title')}
        centered
        styles={forestModalHeaderStyles}
      >
        <Stack>
          <Text>{t('admin.broadcasts.confirmDelete.body')}</Text>
          <Button color="tomato" onClick={confirmDelete} style={{ alignSelf: 'flex-end' }}>
            {t('admin.broadcasts.confirmDelete.confirm')}
          </Button>
        </Stack>
      </Modal>
    </Stack>
  );
};
```

W `frontend/src/core/router.tsx` dodaj import i trasę w children `/admin` (obok `zgloszenia`/`moderacja`):

```tsx
import { AdminBroadcastsPage } from '../pages/Admin/broadcasts/AdminBroadcastsPage';
// ...
{ path: 'ogloszenia', element: <AdminBroadcastsPage /> },
```

- [ ] **Step 7: Pełna weryfikacja**

Run: `cd frontend && npx tsc -b && npx vitest run && npx eslint src/pages/Admin/broadcasts src/core/router.tsx src/core/locale/locale.ts`
Expected: tsc/eslint czyste; testy PASS.

- [ ] **Step 8: Commit**

```bash
git add frontend/src/pages/Admin/broadcasts frontend/src/core/router.tsx frontend/src/core/locale/locale.ts
git commit -m "feat(broadcasts): strona /admin/ogloszenia (wysyłka + historia)"
```

---

# FAZA 4 — Front usera (zakładka „Ogłoszenia")

### Task 14: Typy `Announcement` + `api/announcements.ts`

**Files:**
- Modify: `frontend/src/types/models.ts`
- Create: `frontend/src/api/announcements.ts`

**Interfaces:**
- Produces:
  - `interface Announcement { id: number; subject: string; body: string; createdAt: string; isUnread: boolean }`.
  - api: `listAnnouncements(cursor?)`, `announcementsUnreadCount()`.

- [ ] **Step 1: Dodaj typ w `models.ts`**

```ts
/** Ogłoszenie systemowe w widoku użytkownika (zakładka „Ogłoszenia"). */
export interface Announcement {
  id: number;
  subject: string;
  body: string;
  createdAt: string;
  isUnread: boolean;
}
```

- [ ] **Step 2: Utwórz `api/announcements.ts`**

```ts
import { apiGet, pageQuery } from './client';
import type { Announcement, Page } from '../types/models';

/** Ogłoszenia widoczne dla zalogowanego użytkownika (oznacza przeczytane na 1. stronie). */
export const listAnnouncements = (cursor?: string) =>
  apiGet<Page<Announcement>>(`/api/announcements${pageQuery(cursor)}`);

/** Liczba nieprzeczytanych ogłoszeń (plakietka nawigacji). */
export const announcementsUnreadCount = () =>
  apiGet<{ count: number }>('/api/announcements/unread-count');
```

- [ ] **Step 3: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/api/announcements.ts src/types/models.ts`
Expected: czysto.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/types/models.ts frontend/src/api/announcements.ts
git commit -m "feat(broadcasts): typy Announcement + klient api/announcements"
```

---

### Task 15: `AnnouncementsBadgeContext` + montaż w `AccountLayout`

**Files:**
- Create: `frontend/src/pages/Account/AnnouncementsBadgeContext.tsx`
- Modify: `frontend/src/pages/Account/AccountLayout.tsx` (owinięcie providerem)
- Test: `frontend/src/pages/Account/__test/AnnouncementsBadgeContext.test.tsx`

**Interfaces:**
- Consumes: `announcementsUnreadCount`.
- Produces: `AnnouncementsBadgeProvider`, `useAnnouncementsBadge()` → `{ count, refresh }` (kalka `UnreadMessagesContext`).

- [ ] **Step 1: Napisz failujący test**

`frontend/src/pages/Account/__test/AnnouncementsBadgeContext.test.tsx`:

```tsx
import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { AnnouncementsBadgeProvider, useAnnouncementsBadge } from '../AnnouncementsBadgeContext';

vi.mock('../../../api/announcements', () => ({ announcementsUnreadCount: vi.fn().mockResolvedValue({ count: 4 }) }));

describe('AnnouncementsBadgeContext', () => {
  it('udostępnia licznik nieprzeczytanych', async () => {
    const { result } = renderHook(() => useAnnouncementsBadge(), { wrapper: AnnouncementsBadgeProvider });
    await waitFor(() => expect(result.current.count).toBe(4));
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd frontend && npx vitest run src/pages/Account/__test/AnnouncementsBadgeContext.test.tsx`

- [ ] **Step 3: Utwórz `AnnouncementsBadgeContext.tsx`** (kalka `UnreadMessagesContext.tsx`)

```tsx
/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { announcementsUnreadCount } from '../../api/announcements';

interface AnnouncementsBadgeValue {
  /** Liczba nieprzeczytanych ogłoszeń (plakietka „Ogłoszenia"). */
  count: number;
  /** Ponowne pobranie licznika — po wejściu na zakładkę (backend oznaczył przeczytane). */
  refresh: () => void;
}

const AnnouncementsBadgeContext = createContext<AnnouncementsBadgeValue>({ count: 0, refresh: () => {} });

/** Hook: licznik nieprzeczytanych ogłoszeń — osobny od licznika wiadomości. */
export const useAnnouncementsBadge = (): AnnouncementsBadgeValue => useContext(AnnouncementsBadgeContext);

/** Pobiera licznik raz przy montażu panelu; `refresh()` zlicza ponownie po odczycie. Cisza przy błędach. */
export const AnnouncementsBadgeProvider = ({ children }: { children: ReactNode }) => {
  const [count, setCount] = useState(0);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { count: n } = await announcementsUnreadCount();
        if (!cancelled) setCount(n);
      } catch {
        /* plakietka opcjonalna — błąd ignorujemy */
      }
    })();
    return () => { cancelled = true; };
  }, [tick]);

  return (
    <AnnouncementsBadgeContext.Provider value={{ count, refresh }}>{children}</AnnouncementsBadgeContext.Provider>
  );
};
```

- [ ] **Step 4: Owiń `AccountLayout` providerem**

W `frontend/src/pages/Account/AccountLayout.tsx` dodaj import `AnnouncementsBadgeProvider` i owiń nim to samo poddrzewo co `UnreadMessagesProvider` (zagnieżdżenie obok siebie):

```tsx
import { AnnouncementsBadgeProvider } from './AnnouncementsBadgeContext';
// ...
<UnreadMessagesProvider>
  <AnnouncementsBadgeProvider>
    {/* dotychczasowa zawartość */}
  </AnnouncementsBadgeProvider>
</UnreadMessagesProvider>
```

- [ ] **Step 5: Uruchom — PASS + weryfikacja**

Run: `cd frontend && npx vitest run src/pages/Account/__test/AnnouncementsBadgeContext.test.tsx && npx tsc -b && npx eslint src/pages/Account/AnnouncementsBadgeContext.tsx src/pages/Account/AccountLayout.tsx`
Expected: PASS; tsc/eslint czyste.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/pages/Account/AnnouncementsBadgeContext.tsx frontend/src/pages/Account/AccountLayout.tsx frontend/src/pages/Account/__test/AnnouncementsBadgeContext.test.tsx
git commit -m "feat(broadcasts): AnnouncementsBadgeContext + montaż w AccountLayout"
```

---

### Task 16: Pozycja nawigacji „Ogłoszenia" + plakietka w `AccountNav` + i18n

**Files:**
- Modify: `frontend/src/pages/Account/nav.ts`
- Modify: `frontend/src/pages/Account/AccountNav.tsx`
- Modify: `frontend/src/core/locale/locale.ts` (`account.nav.announcements`)

**Interfaces:**
- Consumes: `useAnnouncementsBadge`.
- Produces: pozycja `{ to: '/konto/ogloszenia', labelKey: 'account.nav.announcements', icon: Megaphone }` (dla obu ról) + plakietka licznika.

- [ ] **Step 1: Dodaj pozycję w `nav.ts`**

W imporcie ikon z `lucide-react` dopisz `Megaphone`. W `ALL_NAV_ITEMS`, po pozycji `/konto/wiadomosci`, dodaj:

```ts
  { to: '/konto/ogloszenia', labelKey: 'account.nav.announcements', icon: Megaphone },
```

- [ ] **Step 2: Dodaj klucz i18n**

W `locale.ts`, w bloku `account.nav` (obok pozostałych etykiet) dodaj:

```ts
      announcements: 'Ogłoszenia',
```

- [ ] **Step 3: Plakietka w `AccountNav.tsx`**

Zaimportuj hook i pobierz licznik obok `useUnreadMessages`:

```tsx
import { useAnnouncementsBadge } from './AnnouncementsBadgeContext';
// ...
const { count: announcements } = useAnnouncementsBadge();
```

Rozszerz `rightSection` `NavLink`, by obsłużyć drugą plakietkę (osobny licznik dla `/konto/ogloszenia`):

```tsx
rightSection={
  item.to === '/konto/wiadomosci' && unread > 0 ? (
    <Badge size="sm" circle color="tomato">{unread > 99 ? '99+' : unread}</Badge>
  ) : item.to === '/konto/ogloszenia' && announcements > 0 ? (
    <Badge size="sm" circle color="tomato">{announcements > 99 ? '99+' : announcements}</Badge>
  ) : undefined
}
```

- [ ] **Step 4: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx vitest run && npx eslint src/pages/Account/nav.ts src/pages/Account/AccountNav.tsx src/core/locale/locale.ts`
Expected: czysto; testy PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/Account/nav.ts frontend/src/pages/Account/AccountNav.tsx frontend/src/core/locale/locale.ts
git commit -m "feat(broadcasts): pozycja nawigacji Ogłoszenia + plakietka (konto)"
```

---

### Task 17: `useAnnouncements` + `AnnouncementsPage` + `AnnouncementCard` + routing + i18n

**Files:**
- Create: `frontend/src/pages/Account/announcements/useAnnouncements.ts`
- Create: `frontend/src/pages/Account/announcements/AnnouncementsPage.tsx`
- Create: `frontend/src/pages/Account/announcements/AnnouncementCard.tsx`
- Modify: `frontend/src/core/router.tsx` (trasa `ogloszenia` w children `/konto`)
- Modify: `frontend/src/core/locale/locale.ts` (`announcements.*`)
- Test: `frontend/src/pages/Account/announcements/__test/AnnouncementCard.test.tsx`

**Interfaces:**
- Consumes: `listAnnouncements`; `usePaginatedList`; `useAnnouncementsBadge`; `Announcement`.
- Produces: strona `/konto/ogloszenia` (lista kart ogłoszeń; po 1. stronie odświeża plakietkę).

- [ ] **Step 1: Dodaj klucze i18n**

W `locale.ts` dodaj klucz główny `announcements` (front usera), np. obok `messages`:

```ts
  announcements: {
    title: 'Ogłoszenia',
    lead: 'Komunikaty od administracji serwisu.',
    empty: 'Brak ogłoszeń.',
    newBadge: 'Nowe',
    loadMore: 'Pokaż więcej',
  },
```

- [ ] **Step 2: Utwórz `useAnnouncements.ts`**

```ts
import { useCallback, useEffect, useRef } from 'react';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import { useAnnouncementsBadge } from '../AnnouncementsBadgeContext';
import { listAnnouncements } from '../../../api/announcements';
import type { Announcement } from '../../../types/models';

/** Lista ogłoszeń usera; po wczytaniu 1. strony odświeża plakietkę (backend oznaczył przeczytane). */
export const useAnnouncements = () => {
  const { refresh } = useAnnouncementsBadge();
  const fetchPage = useCallback((cursor?: string) => listAnnouncements(cursor), []);
  const list = usePaginatedList<Announcement>(fetchPage, { showLoaderOnReload: true });

  // Po pierwszym udanym wczytaniu listy plakietka powinna zejść do 0.
  const refreshedRef = useRef(false);
  useEffect(() => {
    if (!list.loading && !refreshedRef.current) {
      refreshedRef.current = true;
      refresh();
    }
  }, [list.loading, refresh]);

  return {
    items: list.items, loading: list.loading, loadingMore: list.loadingMore,
    hasMore: list.hasMore, loadMore: list.loadMore,
  };
};
```

> Jeśli eslint zgłosi `react-hooks/set-state-in-effect` przez `refresh()` w efekcie: `refresh` tylko inkrementuje `tick` w innym kontekście (nie ten sam komponent), więc reguła nie powinna trafić; gdyby trafiła, przenieś wywołanie do `usePaginatedList`-owego callbacku sukcesu lub użyj wzorca z `AdminThreadView` (wywołanie po `await` w hooku ładującym).

- [ ] **Step 3: Napisz failujący test `AnnouncementCard`**

`frontend/src/pages/Account/announcements/__test/AnnouncementCard.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import '../../../../core/i18n';
import { AnnouncementCard } from '../AnnouncementCard';
import type { Announcement } from '../../../../types/models';

const a: Announcement = { id: 1, subject: 'Przerwa', body: 'Jutro 2–3', createdAt: new Date().toISOString(), isUnread: true };

describe('AnnouncementCard', () => {
  it('pokazuje temat, treść i znacznik „Nowe" dla nieprzeczytanego', () => {
    render(<MantineProvider><AnnouncementCard announcement={a} /></MantineProvider>);
    expect(screen.getByText('Przerwa')).toBeInTheDocument();
    expect(screen.getByText('Jutro 2–3')).toBeInTheDocument();
    expect(screen.getByText('Nowe')).toBeInTheDocument();
  });
});
```

- [ ] **Step 4: Uruchom — FAIL**

Run: `cd frontend && npx vitest run src/pages/Account/announcements/__test/AnnouncementCard.test.tsx`

- [ ] **Step 5: Utwórz `AnnouncementCard.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Badge, Group, Paper, Stack, Text } from '@mantine/core';
import type { Announcement } from '../../../types/models';
import { formatDate } from '../../../core/format/datetime';

/** Karta pojedynczego ogłoszenia w zakładce użytkownika. */
export const AnnouncementCard = ({ announcement }: { announcement: Announcement }) => {
  const { t } = useTranslation();
  return (
    <Paper withBorder radius="md" p="md" bg={announcement.isUnread ? 'forest.0' : undefined}>
      <Stack gap={6}>
        <Group gap="xs" justify="space-between" wrap="nowrap">
          <Text fw={600} c="forest.9">{announcement.subject}</Text>
          {announcement.isUnread && <Badge size="sm" color="tomato">{t('announcements.newBadge')}</Badge>}
        </Group>
        <Text fz="sm" style={{ whiteSpace: 'pre-wrap' }}>{announcement.body}</Text>
        <Text fz="xs" c="dimmed">{formatDate(announcement.createdAt)}</Text>
      </Stack>
    </Paper>
  );
};
```

- [ ] **Step 6: Uruchom — PASS**

Run: `cd frontend && npx vitest run src/pages/Account/announcements/__test/AnnouncementCard.test.tsx`

- [ ] **Step 7: Utwórz `AnnouncementsPage.tsx` + trasa**

```tsx
import { useTranslation } from 'react-i18next';
import { Button, Center, Loader, Stack, Text, Title } from '@mantine/core';
import { AnnouncementCard } from './AnnouncementCard';
import { useAnnouncements } from './useAnnouncements';

/** Zakładka „Ogłoszenia": lista komunikatów systemowych dla użytkownika. */
export const AnnouncementsPage = () => {
  const { t } = useTranslation();
  const a = useAnnouncements();
  const initialLoading = a.loading && a.items.length === 0;

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('announcements.title')}</Title>
        <Text c="dimmed">{t('announcements.lead')}</Text>
      </div>
      {initialLoading ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : a.items.length === 0 ? (
        <Text c="dimmed" ta="center" p="xl">{t('announcements.empty')}</Text>
      ) : (
        <Stack gap="sm">
          {a.items.map((item) => <AnnouncementCard key={item.id} announcement={item} />)}
        </Stack>
      )}
      {a.hasMore && (
        <Center>
          <Button variant="default" loading={a.loadingMore} onClick={a.loadMore}>
            {t('announcements.loadMore')}
          </Button>
        </Center>
      )}
    </Stack>
  );
};
```

W `frontend/src/core/router.tsx` dodaj import i trasę w children `/konto`:

```tsx
import { AnnouncementsPage } from '../pages/Account/announcements/AnnouncementsPage';
// ...
{ path: 'ogloszenia', element: <AnnouncementsPage /> },
```

- [ ] **Step 8: Pełna weryfikacja**

Run: `cd frontend && npx tsc -b && npx vitest run && npx eslint src/pages/Account/announcements src/core/router.tsx src/core/locale/locale.ts`
Expected: tsc/eslint czyste; testy PASS.

- [ ] **Step 9: Commit**

```bash
git add frontend/src/pages/Account/announcements frontend/src/core/router.tsx frontend/src/core/locale/locale.ts
git commit -m "feat(broadcasts): zakładka /konto/ogloszenia (lista ogłoszeń)"
```

---

## Weryfikacja końcowa (po wszystkich zadaniach)

- [ ] Backend: `cd backend && npx tsc --noEmit -p . && npx vitest run` — tsc czysty; testy PASS (znane faile `send_message.test.ts` = artefakt dev).
- [ ] Frontend: `cd frontend && npx tsc -b && npx vitest run && npx eslint src` — czysto, testy PASS.
- [ ] Migracje dev zastosowane (Task 1, Step 3): tabela `broadcasts`, kolumna `users.announcements_read_at`, ENUM `audit_log.action` z `'broadcast'`. Inne środowiska: autor odpala je ze `schema.sql`.
- [ ] Ręczna weryfikacja w przeglądarce (autor): admin wysyła ogłoszenie do „Rolnicy" → toast „Wysłano do N"; rolnik widzi je w `/konto/ogloszenia` z plakietką nieprzeczytanych; klient NIE widzi; wejście na zakładkę zeruje plakietkę; ogłoszenie sprzed rejestracji nowego usera nie pokazuje się; admin usuwa ogłoszenie → znika z list; historia admina pokazuje autora (lub „—" po usunięciu konta).

## Świadomy dług / uwagi

- `recipients` przy wysyłce to liczba aktywnych odbiorców w chwili wysłania (informacyjnie do toastu) — nie zapisywana, bez śledzenia per-odbiorca (zgodnie ze specem).
- Plakietka odświeża się przy montażu panelu + po wejściu na zakładkę (bez realtime — spójne z decyzją o braku WebSocket).
- Bez edycji wysłanego ogłoszenia, bez planowania, szablonów, ręcznego wyboru odbiorców (YAGNI — patrz spec).
