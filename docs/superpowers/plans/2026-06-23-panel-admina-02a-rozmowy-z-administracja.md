# Moduł 2A: Rozmowy z administracją — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dwukierunkowy kanał rozmów administracja ↔ użytkownik: admin inicjuje wątek z dowolnym użytkownikiem, użytkownik odpisuje; w skrzynce „Wiadomości" wątek administracji jest wyróżniony, w panelu admina jest zakładka „Wiadomości".

**Architecture:** Osobne tabele `admin_conversations` / `admin_messages` (izolacja od działającego modelu par klient↔rolnik). Backend: surowy SQL przez pulę `mysql2`, query-per-file, cienkie trasy w `admin_api` (strona admina) i `messages_api` (strona użytkownika). Frontend: nowa zakładka `/admin/wiadomosci` + rozszerzenie istniejącej skrzynki użytkownika o wyróżniony wątek administracji.

**Tech Stack:** Express + mysql2 (raw SQL) + TypeScript; React + Vite + Mantine + TypeScript; Vitest. Spec: `docs/superpowers/specs/2026-06-23-panel-admina-02a-rozmowy-z-administracja-design.md`.

## Global Constraints

- **Commity robi AUTOR ręcznie po review (CLAUDE.md).** Krok „Punkt kontrolny" kończący każde zadanie to moment na przegląd autora — wykonawca (także subagent) **NIE uruchamia `git commit` ani `git push`**. Pracujemy na gałęzi `main` bez commitów.
- Arrow functions wszędzie (backend i frontend).
- Testy w katalogach `__test/` współlokowanych obok kodu; nazwy `*.test.ts`.
- i18n: panel admina pod kluczem głównym `admin.*`; teksty skrzynki użytkownika pod istniejącym kluczem `messages.*`. Żadnych tekstów na sztywno w JSX.
- Modale (Mantine) w `forestModalHeaderStyles`.
- Logika w hookach (`useCosTam`), widok w komponentach.
- Surowy SQL przez pulę `mysql2` (bez ORM).
- Długość treści wiadomości: **max 500 znaków** (spójnie z istniejącym `sendMessageSchema`), klucze błędów `api.validation.message.required` / `api.validation.message.max`.
- Koperta odpowiedzi: `ApiEnvelope<T> = { message: string; error: boolean; data: T | null }`; budowana przez `ok(message, data?)` / `fail(message, data?)` z `backend/src/lib/response.ts`.
- Strona admina: trasy z `...adminOnly` (`[requireAuth, requireAdmin]`, prefiks `/api/admin`). Strona użytkownika: `requireAuth` + `forbidAdmin` (prefiks `/api/messages`).
- Backend testy query = **integracyjne na bazie dev** (`prosto_z_pola_dev`) z kontami testowymi (`tester@prostozpola.local`, `klient@prostozpola.local`) — wzór: `backend/src/query/messages/__test/send_message.test.ts`. Czyste funkcje (schematy, maper­y) testujemy jednostkowo.
- Frontend testy hooków: `renderHook` + `vi.mock` warstwy `api` — wzór: `frontend/src/pages/Admin/users/__test/useAdminUsers.test.ts`.

---

## Struktura plików

**Backend (nowe):**
- `backend/src/query/admin_messages/send_admin_message.ts` — wysyłka admina (find-or-create wątku).
- `backend/src/query/admin_messages/reply_to_admin.ts` — odpowiedź użytkownika w wątku administracji.
- `backend/src/query/admin_messages/admin_thread_select.ts` — typy + czyste maper­y wiadomości.
- `backend/src/query/admin_messages/get_admin_thread.ts` — historia wątku (strona admina i użytkownika) + read-mark.
- `backend/src/query/admin_messages/list_admin_conversations.ts` — lista wątków (strona admina).
- `backend/src/query/admin_messages/get_user_admin_thread_id.ts` — pomocnik: id/istnienie wątku administracji danego użytkownika.
- `backend/src/query/admin_messages/__test/*.test.ts` — testy.

**Backend (modyfikacje):**
- `backend/db/schema.sql` — dwie nowe tabele + rozszerzenie ENUM `audit_log.action`.
- `backend/src/lib/audit.ts` — nowa wartość `admin_message` w `AuditAction`.
- `backend/src/config/schemas.ts` — `adminMessageBodySchema` + typ.
- `backend/src/query/messages/list_conversations.ts` — dołączenie wątku administracji + pole `kind`.
- `backend/src/query/messages/unread_count.ts` — doliczenie nieprzeczytanych z wątku administracji.
- `backend/src/routes/admin_api.ts` — trasy strony admina.
- `backend/src/routes/messages_api.ts` — trasy strony użytkownika.

**Frontend (nowe):**
- `frontend/src/api/adminMessages.ts` — klient API (strona admina + user-side admin-thread).
- `frontend/src/pages/Admin/messages/useAdminConversations.ts` — hook listy wątków.
- `frontend/src/pages/Admin/messages/useAdminThread.ts` — hook wątku (historia + wysyłka).
- `frontend/src/pages/Admin/messages/AdminMessagesPage.tsx` — widok zakładki.
- `frontend/src/pages/Admin/messages/AdminConversationList.tsx`, `AdminThreadView.tsx` — komponenty.
- `frontend/src/pages/Account/messages/useAdminThread.ts` — hook wątku administracji (strona użytkownika).
- `frontend/src/pages/Account/messages/AdminThreadView.tsx` — widok wątku administracji.

**Frontend (modyfikacje):**
- `frontend/src/types/models.ts` — `kind` w `ConversationSummary`, typy wiadomości admina.
- `frontend/src/core/router.tsx` — trasy `/admin/wiadomosci` i `/konto/wiadomosci/administracja`.
- `frontend/src/pages/Admin/nav.ts` — zdjęcie `soon` z pozycji „Wiadomości".
- `frontend/src/pages/Account/messages/ConversationListItem.tsx` — wyróżnienie wątku administracji.
- `frontend/src/pages/Admin/users/AdminUserRow.tsx` — akcja „Napisz" w menu wiersza.
- `frontend/src/core/locale/locale.ts` — teksty `admin.messages.*` + `messages.admin.*`.

---

## FAZA 1 — Backend: dane i zapytania

### Task 1: Schemat bazy i akcja audytu

**Files:**
- Modify: `backend/db/schema.sql` (dopisać 2 tabele po bloku `messages`; rozszerzyć ENUM `audit_log.action`)
- Modify: `backend/src/lib/audit.ts:5-24` (dodać `'admin_message'` do `AuditAction`)

**Interfaces:**
- Produces: tabele `admin_conversations`, `admin_messages`; wartość ENUM `admin_message`; typ `AuditAction` rozszerzony o `'admin_message'`.

- [ ] **Step 1: Dopisać tabele do `schema.sql`** (po definicji tabeli `messages`):

```sql
-- ------------------------------------------------------------
--  ADMIN CONVERSATIONS (Rozmowy z administracją — moduł 2A)
--  Druga strona = administracja (instytucja, bez kolumny). Jeden wątek na użytkownika.
-- ------------------------------------------------------------
CREATE TABLE admin_conversations (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id            BIGINT UNSIGNED NOT NULL,
  last_message_at    DATETIME        NULL,
  user_last_read_at  DATETIME        NULL,        -- nieprzeczytane u użytkownika
  admin_last_read_at DATETIME        NULL,        -- nieprzeczytane po stronie administracji (WSPÓLNE dla adminów)
  created_at         TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  -- CASCADE: usunięcie konta kasuje wątek z administracją (instytucja nie „przechowuje" rozmowy).
  CONSTRAINT fk_admin_conv_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE CASCADE,
  UNIQUE KEY uq_admin_conv_user (user_id),
  KEY idx_admin_conv_last (last_message_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE admin_messages (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_conversation_id BIGINT UNSIGNED NOT NULL,
  from_admin            TINYINT(1)      NOT NULL,   -- 1 = od administracji, 0 = od użytkownika
  sender_admin_id       BIGINT UNSIGNED NULL,       -- który admin pisał (NULL: wiadomość usera / usunięty admin)
  body                  VARCHAR(2100)   NOT NULL,
  created_at            TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_admin_msg_conv FOREIGN KEY (admin_conversation_id)
      REFERENCES admin_conversations (id) ON DELETE CASCADE,
  CONSTRAINT fk_admin_msg_sender FOREIGN KEY (sender_admin_id)
      REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_admin_msg_conv_created (admin_conversation_id, created_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

- [ ] **Step 2: Rozszerzyć ENUM `audit_log.action`** — w definicji kolumny `action` dopisać `'admin_message'` na końcu listy wartości (zachować pozostałe).

- [ ] **Step 3: Rozszerzyć `AuditAction`** w `backend/src/lib/audit.ts` — dodać `| 'admin_message'` na końcu unii typów.

- [ ] **Step 4: Zastosować na bazie dev** (DDL — bez TDD):

```bash
PW=$(grep -E "MYSQL_PASSWORD" backend/.env | cut -d= -f2-)
mysql -h localhost -P 3306 -u root -p"$PW" prosto_z_pola_dev <<'SQL'
CREATE TABLE admin_conversations ( /* … jak w Step 1 … */ );
CREATE TABLE admin_messages ( /* … jak w Step 1 … */ );
ALTER TABLE audit_log MODIFY COLUMN action ENUM(
  'create','update','archive','restore','publish','hard_delete','login','logout','register',
  'email_verify_sent','email_verified','email_verify_resent',
  'password_reset_requested','password_reset','password_change','account_delete',
  'block_user','unblock_user','promote_to_admin','demote_from_admin','admin_message'
) NOT NULL;
SQL
```

- [ ] **Step 5: Weryfikacja** — tabele i ENUM istnieją:

Run:
```bash
PW=$(grep -E "MYSQL_PASSWORD" backend/.env | cut -d= -f2-)
mysql -h localhost -P 3306 -u root -p"$PW" prosto_z_pola_dev -N -e \
  "SHOW TABLES LIKE 'admin_%'; SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_NAME='audit_log' AND COLUMN_NAME='action';"
```
Expected: `admin_conversations`, `admin_messages` na liście; w `COLUMN_TYPE` widoczne `'admin_message'`. Oraz `cd backend && npx tsc --noEmit` przechodzi.

- [ ] **Step 6: Punkt kontrolny** (review autora — bez `git commit`). Pliki: `backend/db/schema.sql`, `backend/src/lib/audit.ts`.

---

### Task 2: Schemat walidacji treści wiadomości

**Files:**
- Modify: `backend/src/config/schemas.ts` (dopisać po `sendMessageSchema`, ~linia 235)
- Test: `backend/src/config/__test/admin-message-schema.test.ts`

**Interfaces:**
- Produces: `adminMessageBodySchema` (zod), `type AdminMessageBodyInput = { body: string }`.

- [ ] **Step 1: Napisać failing test** `backend/src/config/__test/admin-message-schema.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { adminMessageBodySchema } from '../schemas';

describe('adminMessageBodySchema', () => {
  it('przyjmuje poprawną treść', () => {
    const r = adminMessageBodySchema.safeParse({ body: 'Dzień dobry' });
    expect(r.success).toBe(true);
  });
  it('odrzuca pustą treść po trim', () => {
    const r = adminMessageBodySchema.safeParse({ body: '   ' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe('api.validation.message.required');
  });
  it('odrzuca treść > 500 znaków', () => {
    const r = adminMessageBodySchema.safeParse({ body: 'x'.repeat(501) });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toBe('api.validation.message.max');
  });
});
```

- [ ] **Step 2: Uruchomić — ma FAIL** (brak eksportu):
Run: `cd backend && npx vitest run src/config/__test/admin-message-schema.test.ts`
Expected: FAIL — `adminMessageBodySchema is not exported` / undefined.

- [ ] **Step 3: Implementacja** w `backend/src/config/schemas.ts`:

```typescript
export const adminMessageBodySchema = z.object({
  body: z.string().trim().min(1, 'api.validation.message.required').max(500, 'api.validation.message.max'),
});
export type AdminMessageBodyInput = z.infer<typeof adminMessageBodySchema>;
```

- [ ] **Step 4: Uruchomić — ma PASS**:
Run: `cd backend && npx vitest run src/config/__test/admin-message-schema.test.ts`
Expected: PASS (3 testy).

- [ ] **Step 5: Punkt kontrolny** (review autora). Pliki: `schemas.ts`, nowy test.

---

### Task 3: `send_admin_message` — wysyłka admina (find-or-create)

**Files:**
- Create: `backend/src/query/admin_messages/send_admin_message.ts`
- Test: `backend/src/query/admin_messages/__test/send_admin_message.test.ts`

**Interfaces:**
- Consumes: `ok`/`fail` z `lib/response`, `writeAudit` z `lib/audit`, `pool` z `db/pool`.
- Produces:
  ```typescript
  interface SendAdminMessageCtx { adminId: number; userEmail: string | null; ip?: string | null; userAgent?: string | null }
  const send_admin_message = (userId: number, body: string, ctx: SendAdminMessageCtx)
    => Promise<ApiEnvelope<{ conversationId: number; messageId: number }>>
  ```
  Błędy: `api.admin.userNotFound` (brak usera), `api.admin.cannotMessageAdmin` (odbiorca to admin).

- [ ] **Step 1: Failing test** `__test/send_admin_message.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { send_admin_message } from '../send_admin_message';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id }; // funkcja nie sprawdza roli nadawcy (to robi middleware)
};

describe('send_admin_message', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]); // czysty start (CASCADE czyści wiadomości)
  });

  it('tworzy wątek i wiadomość od administracji', async () => {
    const { adminId, userId } = await ids();
    const env = await send_admin_message(userId, 'Witaj', { adminId, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.conversationId).toBeGreaterThan(0);
    const [[m]] = (await pool.query(`SELECT from_admin, sender_admin_id, body FROM admin_messages WHERE id=?`, [env.data!.messageId])) as [{ from_admin: number; sender_admin_id: number; body: string }[], unknown];
    expect(m.from_admin).toBe(1);
    expect(m.sender_admin_id).toBe(adminId);
    expect(m.body).toBe('Witaj');
  });

  it('druga wysyłka NIE tworzy drugiego wątku (find-or-create)', async () => {
    const { adminId, userId } = await ids();
    const a = await send_admin_message(userId, 'pierwsza', { adminId, userEmail: null });
    const b = await send_admin_message(userId, 'druga', { adminId, userEmail: null });
    expect(b.data?.conversationId).toBe(a.data?.conversationId);
  });

  it('odmawia wysyłki do nieistniejącego usera', async () => {
    const { adminId } = await ids();
    const env = await send_admin_message(999999999, 'x', { adminId, userEmail: null });
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.admin.userNotFound');
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL** (brak pliku):
Run: `cd backend && npx vitest run src/query/admin_messages/__test/send_admin_message.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja** `send_admin_message.ts`:

```typescript
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';

export interface SendAdminMessageCtx {
  adminId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Wysyła wiadomość od administracji do użytkownika. Find-or-create wątku po user_id
 * (UNIQUE). Odbiorca musi istnieć i NIE być adminem (administracja nie pisze do administracji).
 * Każda wysyłka → audit_log (admin_message). Całość w transakcji.
 */
export const send_admin_message = async (
  userId: number,
  body: string,
  ctx: SendAdminMessageCtx,
): Promise<ApiEnvelope<{ conversationId: number; messageId: number }>> => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [users] = await conn.execute<RowDataPacket[]>(
      `SELECT role FROM users WHERE id = :userId LIMIT 1`,
      { userId },
    );
    const target = users[0];
    if (!target) { await conn.rollback(); return fail('api.admin.userNotFound'); }
    if (target.role === 'admin') { await conn.rollback(); return fail('api.admin.cannotMessageAdmin'); }

    await conn.execute<ResultSetHeader>(
      `INSERT INTO admin_conversations (user_id) VALUES (:userId)
         ON DUPLICATE KEY UPDATE id = id`,
      { userId },
    );
    const [convs] = await conn.execute<RowDataPacket[]>(
      `SELECT id FROM admin_conversations WHERE user_id = :userId LIMIT 1`,
      { userId },
    );
    const conversationId = convs[0]!.id as number;

    const [ins] = await conn.execute<ResultSetHeader>(
      `INSERT INTO admin_messages (admin_conversation_id, from_admin, sender_admin_id, body)
         VALUES (:conversationId, 1, :adminId, :body)`,
      { conversationId, adminId: ctx.adminId, body },
    );
    await conn.execute(
      `UPDATE admin_conversations SET last_message_at = NOW() WHERE id = :conversationId`,
      { conversationId },
    );
    await conn.commit();

    await writeAudit({
      userId: ctx.adminId, userEmail: ctx.userEmail, action: 'admin_message',
      entityType: 'user', entityId: userId, ip: ctx.ip, userAgent: ctx.userAgent,
    });
    return ok('api.admin.messageSent', { conversationId, messageId: ins.insertId });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
```

- [ ] **Step 4: Uruchomić — PASS**:
Run: `cd backend && npx vitest run src/query/admin_messages/__test/send_admin_message.test.ts`
Expected: PASS (3 testy).

- [ ] **Step 5: Punkt kontrolny** (review autora).

---

### Task 4: `reply_to_admin` — odpowiedź użytkownika

**Files:**
- Create: `backend/src/query/admin_messages/reply_to_admin.ts`
- Test: `backend/src/query/admin_messages/__test/reply_to_admin.test.ts`

**Interfaces:**
- Produces: `const reply_to_admin = (userId: number, body: string) => Promise<ApiEnvelope<{ conversationId: number; messageId: number }>>`. Błąd `api.messages.conversationNotFound`, gdy użytkownik nie ma wątku z administracją (użytkownik nie inicjuje rozmowy).

- [ ] **Step 1: Failing test** `__test/reply_to_admin.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { reply_to_admin } from '../reply_to_admin';
import { send_admin_message } from '../send_admin_message';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id };
};

describe('reply_to_admin', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]);
  });

  it('odmawia, gdy użytkownik nie ma wątku z administracją', async () => {
    const { userId } = await ids();
    const env = await reply_to_admin(userId, 'cześć');
    expect(env.error).toBe(true);
    expect(env.message).toBe('api.messages.conversationNotFound');
  });

  it('dodaje odpowiedź użytkownika (from_admin=0) w istniejącym wątku', async () => {
    const { adminId, userId } = await ids();
    await send_admin_message(userId, 'pytanie', { adminId, userEmail: null });
    const env = await reply_to_admin(userId, 'odpowiedź');
    expect(env.error).toBe(false);
    const [[m]] = (await pool.query(`SELECT from_admin, sender_admin_id FROM admin_messages WHERE id=?`, [env.data!.messageId])) as [{ from_admin: number; sender_admin_id: number | null }[], unknown];
    expect(m.from_admin).toBe(0);
    expect(m.sender_admin_id).toBe(null);
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd backend && npx vitest run src/query/admin_messages/__test/reply_to_admin.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja** `reply_to_admin.ts`:

```typescript
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';

/**
 * Odpowiedź użytkownika w wątku administracji. Wątek MUSI już istnieć (użytkownik nie
 * inicjuje rozmowy z administracją). Wiadomość: from_admin=0, sender_admin_id=NULL.
 */
export const reply_to_admin = async (
  userId: number,
  body: string,
): Promise<ApiEnvelope<{ conversationId: number; messageId: number }>> => {
  const [convs] = await pool.execute<RowDataPacket[]>(
    `SELECT id FROM admin_conversations WHERE user_id = :userId LIMIT 1`,
    { userId },
  );
  const conv = convs[0];
  if (!conv) return fail('api.messages.conversationNotFound');
  const conversationId = conv.id as number;

  const [ins] = await pool.execute<ResultSetHeader>(
    `INSERT INTO admin_messages (admin_conversation_id, from_admin, sender_admin_id, body)
       VALUES (:conversationId, 0, NULL, :body)`,
    { conversationId, body },
  );
  await pool.execute(
    `UPDATE admin_conversations SET last_message_at = NOW() WHERE id = :conversationId`,
    { conversationId },
  );
  return ok('api.messages.sent', { conversationId, messageId: ins.insertId });
};
```

- [ ] **Step 4: Uruchomić — PASS**:
Run: `cd backend && npx vitest run src/query/admin_messages/__test/reply_to_admin.test.ts`
Expected: PASS (2 testy).

- [ ] **Step 5: Punkt kontrolny** (review autora).

---

### Task 5: Typy + maper + `get_admin_thread` (historia + read-mark)

**Files:**
- Create: `backend/src/query/admin_messages/admin_thread_select.ts` (typy + czysty maper)
- Create: `backend/src/query/admin_messages/get_admin_thread.ts`
- Test: `backend/src/query/admin_messages/__test/admin_thread_select.test.ts` (czysty maper)
- Test: `backend/src/query/admin_messages/__test/get_admin_thread.test.ts` (integracyjny)

**Interfaces:**
- Produces:
  ```typescript
  // admin_thread_select.ts
  interface AdminMessageDbRow extends RowDataPacket {
    id: number; fromAdmin: number; senderAdminId: number | null;
    senderAdminName: string | null; body: string; createdAt: string | Date;
  }
  interface AdminThreadMessage {
    id: number; fromAdmin: boolean; senderAdminName: string | null; body: string; createdAt: string;
  }
  const mapAdminMessageRows = (rows: AdminMessageDbRow[], includeSenderName: boolean) => AdminThreadMessage[]
  // get_admin_thread.ts
  type ThreadSide = 'admin' | 'user'
  const get_admin_thread = (userId: number, side: ThreadSide, cursor: Cursor | null, limit?: number)
    => Promise<Page<AdminThreadMessage> | null>   // null, gdy wątek nie istnieje
  ```
  `includeSenderName=true` tylko po stronie admina (użytkownik nigdy nie widzi nicku admina). Read-mark przy `cursor === null`: strona `admin` → `admin_last_read_at`, strona `user` → `user_last_read_at`.

- [ ] **Step 1: Failing test maper­a** `__test/admin_thread_select.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { mapAdminMessageRows, type AdminMessageDbRow } from '../admin_thread_select';

const row = (over: Partial<AdminMessageDbRow>): AdminMessageDbRow => ({
  id: 1, fromAdmin: 1, senderAdminId: 7, senderAdminName: 'Admin Ola',
  body: 'hej', createdAt: '2026-06-23T10:00:00Z', ...over,
} as AdminMessageDbRow);

describe('mapAdminMessageRows', () => {
  it('mapuje fromAdmin na boolean i ISO datę', () => {
    const [m] = mapAdminMessageRows([row({})], true);
    expect(m.fromAdmin).toBe(true);
    expect(m.createdAt).toBe(new Date('2026-06-23T10:00:00Z').toISOString());
  });
  it('strona admina: dołącza senderAdminName', () => {
    const [m] = mapAdminMessageRows([row({})], true);
    expect(m.senderAdminName).toBe('Admin Ola');
  });
  it('strona użytkownika: NIE ujawnia nicku admina', () => {
    const [m] = mapAdminMessageRows([row({})], false);
    expect(m.senderAdminName).toBe(null);
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd backend && npx vitest run src/query/admin_messages/__test/admin_thread_select.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja `admin_thread_select.ts`**:

```typescript
import type { RowDataPacket } from 'mysql2';

export interface AdminMessageDbRow extends RowDataPacket {
  id: number;
  fromAdmin: number;
  senderAdminId: number | null;
  senderAdminName: string | null;
  body: string;
  createdAt: string | Date;
}

export interface AdminThreadMessage {
  id: number;
  fromAdmin: boolean;
  senderAdminName: string | null; // tylko strona admina; user zawsze null
  body: string;
  createdAt: string;
}

/** Maper wierszy wiadomości wątku administracji. includeSenderName=false → ukrywa nick admina. */
export const mapAdminMessageRows = (
  rows: AdminMessageDbRow[],
  includeSenderName: boolean,
): AdminThreadMessage[] =>
  rows.map((r) => ({
    id: r.id,
    fromAdmin: r.fromAdmin === 1,
    senderAdminName: includeSenderName ? r.senderAdminName : null,
    body: r.body,
    createdAt: new Date(r.createdAt).toISOString(),
  }));
```

- [ ] **Step 4: Uruchomić — PASS**:
Run: `cd backend && npx vitest run src/query/admin_messages/__test/admin_thread_select.test.ts`
Expected: PASS (3 testy).

- [ ] **Step 5: Failing test `get_admin_thread`** `__test/get_admin_thread.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { get_admin_thread } from '../get_admin_thread';
import { send_admin_message } from '../send_admin_message';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id };
};

describe('get_admin_thread', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]);
  });

  it('zwraca null, gdy wątek nie istnieje', async () => {
    const { userId } = await ids();
    expect(await get_admin_thread(userId, 'user', null)).toBe(null);
  });

  it('zwraca wiadomości najnowsze-pierwsze i oznacza przeczytanie po stronie admina', async () => {
    const { adminId, userId } = await ids();
    await send_admin_message(userId, 'pierwsza', { adminId, userEmail: null });
    const page = await get_admin_thread(userId, 'admin', null);
    expect(page?.items.length).toBe(1);
    expect(page?.items[0].fromAdmin).toBe(true);
    const [[c]] = (await pool.query(`SELECT admin_last_read_at FROM admin_conversations WHERE user_id=?`, [userId])) as [{ admin_last_read_at: string | null }[], unknown];
    expect(c.admin_last_read_at).not.toBe(null);
  });
});
```

- [ ] **Step 6: Uruchomić — FAIL**:
Run: `cd backend && npx vitest run src/query/admin_messages/__test/get_admin_thread.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 7: Implementacja `get_admin_thread.ts`**:

```typescript
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';
import { mapAdminMessageRows, type AdminMessageDbRow, type AdminThreadMessage } from './admin_thread_select.js';

export type ThreadSide = 'admin' | 'user';

/**
 * Historia wątku administracji danego użytkownika (najnowsze pierwsze, kursor po created_at,id).
 * Zwraca null, gdy wątek nie istnieje. Read-mark TYLKO przy najnowszej stronie (cursor === null):
 * strona 'admin' → admin_last_read_at, 'user' → user_last_read_at.
 */
export const get_admin_thread = async (
  userId: number,
  side: ThreadSide,
  cursor: Cursor | null = null,
  limit = 30,
): Promise<Page<AdminThreadMessage> | null> => {
  const [convs] = await pool.execute<RowDataPacket[]>(
    `SELECT id FROM admin_conversations WHERE user_id = :userId LIMIT 1`,
    { userId },
  );
  const conv = convs[0];
  if (!conv) return null;
  const conversationId = conv.id as number;

  const lim = clampLimit(limit);
  const cur = cursor
    ? { sql: ' AND (m.created_at < :cv OR (m.created_at = :cv AND m.id < :cid))', params: { cv: new Date(cursor.value), cid: cursor.id } }
    : { sql: '', params: {} as Record<string, unknown> };

  const [rows] = await pool.execute<AdminMessageDbRow[]>(
    `SELECT m.id AS id, m.from_admin AS fromAdmin, m.sender_admin_id AS senderAdminId,
            au.display_name AS senderAdminName, m.body AS body, m.created_at AS createdAt
       FROM admin_messages m
       LEFT JOIN users au ON au.id = m.sender_admin_id
      WHERE m.admin_conversation_id = :conversationId${cur.sql}
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ${lim + 1}`,
    { conversationId, ...cur.params },
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const items = mapAdminMessageRows(kept, side === 'admin');
  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), last.id) : null;

  if (cursor === null) {
    const column = side === 'admin' ? 'admin_last_read_at' : 'user_last_read_at';
    await pool.execute<ResultSetHeader>(
      `UPDATE admin_conversations SET ${column} = NOW() WHERE id = :conversationId`,
      { conversationId },
    );
  }
  return { items, nextCursor };
};
```

- [ ] **Step 8: Uruchomić — PASS**:
Run: `cd backend && npx vitest run src/query/admin_messages/__test/get_admin_thread.test.ts`
Expected: PASS (2 testy).

- [ ] **Step 9: Punkt kontrolny** (review autora).

---

### Task 6: `list_admin_conversations` — lista wątków (strona admina)

**Files:**
- Create: `backend/src/query/admin_messages/list_admin_conversations.ts`
- Test: `backend/src/query/admin_messages/__test/list_admin_conversations.test.ts`

**Interfaces:**
- Consumes: `encodeCursor`/`decodeCursor`/`Cursor`/`Page` z `lib/cursor`.
- Produces:
  ```typescript
  interface AdminConversationSummary {
    userId: number; userDisplayName: string | null; userRole: 'farmer' | 'customer' | null;
    lastBody: string | null; lastFromAdmin: boolean | null; lastSenderAdminName: string | null;
    lastMessageAt: string | null; unreadCount: number;
  }
  const list_admin_conversations = (cursor: Cursor | null, limit?: number) => Promise<Page<AdminConversationSummary>>
  ```
  `unreadCount` = wiadomości od użytkownika (`from_admin=0`) nowsze niż `admin_last_read_at`. Sort: nieprzeczytane najpierw, potem `last_message_at DESC`.

- [ ] **Step 1: Failing test** `__test/list_admin_conversations.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { list_admin_conversations } from '../list_admin_conversations';
import { send_admin_message } from '../send_admin_message';
import { reply_to_admin } from '../reply_to_admin';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id };
};

describe('list_admin_conversations', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]);
  });

  it('zwraca wątek z podglądem ostatniej wiadomości i nickiem nadawcy-admina', async () => {
    const { adminId, userId } = await ids();
    await send_admin_message(userId, 'ostatnia', { adminId, userEmail: null });
    const page = await list_admin_conversations(null);
    const item = page.items.find((c) => c.userId === userId);
    expect(item).toBeTruthy();
    expect(item!.lastBody).toBe('ostatnia');
    expect(item!.lastFromAdmin).toBe(true);
    expect(item!.lastSenderAdminName).toBeTruthy();
  });

  it('liczy nieprzeczytane od użytkownika (from_admin=0) ponad admin_last_read_at', async () => {
    const { adminId, userId } = await ids();
    await send_admin_message(userId, 'zagadnienie', { adminId, userEmail: null }); // admin pisze (nie liczy się)
    await reply_to_admin(userId, 'odpowiedź usera');                                // user pisze (liczy się)
    const page = await list_admin_conversations(null);
    const item = page.items.find((c) => c.userId === userId);
    expect(item!.unreadCount).toBe(1);
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd backend && npx vitest run src/query/admin_messages/__test/list_admin_conversations.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja `list_admin_conversations.ts`**:

```typescript
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';
import { clampLimit } from '../reservations/reservation_select.js';

export interface AdminConversationSummary {
  userId: number;
  userDisplayName: string | null;
  userRole: 'farmer' | 'customer' | null;
  lastBody: string | null;
  lastFromAdmin: boolean | null;
  lastSenderAdminName: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
}

interface Row extends RowDataPacket {
  userId: number;
  userDisplayName: string | null;
  userRole: 'farmer' | 'customer' | null;
  lastBody: string | null;
  lastFromAdmin: number | null;
  lastSenderAdminName: string | null;
  lastMessageAt: string | Date | null;
  unreadCount: number;
}

/**
 * Lista wątków administracji (panel admina), kursor po (last_message_at, id) malejąco.
 * unreadCount = wiadomości od użytkownika (from_admin=0) nowsze niż admin_last_read_at.
 */
export const list_admin_conversations = async (
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<AdminConversationSummary>> => {
  const lim = clampLimit(limit);
  const cur = cursor
    ? { sql: ' AND (c.last_message_at < :cv OR (c.last_message_at = :cv AND c.id < :cid))', params: { cv: new Date(cursor.value), cid: cursor.id } }
    : { sql: '', params: {} as Record<string, unknown> };

  const [rows] = await pool.execute<Row[]>(
    `SELECT c.id AS id, c.user_id AS userId, u.display_name AS userDisplayName, u.role AS userRole,
            lm.body AS lastBody, lm.from_admin AS lastFromAdmin, au.display_name AS lastSenderAdminName,
            c.last_message_at AS lastMessageAt,
            (SELECT COUNT(*) FROM admin_messages m
               WHERE m.admin_conversation_id = c.id AND m.from_admin = 0
                 AND (c.admin_last_read_at IS NULL OR m.created_at > c.admin_last_read_at)) AS unreadCount
       FROM admin_conversations c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN admin_messages lm ON lm.id = (
         SELECT m2.id FROM admin_messages m2 WHERE m2.admin_conversation_id = c.id
          ORDER BY m2.created_at DESC, m2.id DESC LIMIT 1
       )
       LEFT JOIN users au ON au.id = lm.sender_admin_id
      WHERE c.last_message_at IS NOT NULL${cur.sql}
      ORDER BY (unreadCount > 0) DESC, c.last_message_at DESC, c.id DESC
      LIMIT ${lim + 1}`,
    { ...cur.params },
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const last = kept[kept.length - 1] as (Row & { id: number }) | undefined;
  const items: AdminConversationSummary[] = kept.map((r) => ({
    userId: r.userId,
    userDisplayName: r.userDisplayName,
    userRole: r.userRole,
    lastBody: r.lastBody,
    lastFromAdmin: r.lastFromAdmin === null ? null : r.lastFromAdmin === 1,
    lastSenderAdminName: r.lastSenderAdminName,
    lastMessageAt: r.lastMessageAt ? new Date(r.lastMessageAt).toISOString() : null,
    unreadCount: Number(r.unreadCount),
  }));
  const nextCursor =
    hasMore && last?.lastMessageAt ? encodeCursor(new Date(last.lastMessageAt).toISOString(), last.id) : null;
  return { items, nextCursor };
};
```

- [ ] **Step 4: Uruchomić — PASS**:
Run: `cd backend && npx vitest run src/query/admin_messages/__test/list_admin_conversations.test.ts`
Expected: PASS (2 testy).

- [ ] **Step 5: Punkt kontrolny** (review autora).

---

### Task 7: Scalenie skrzynki użytkownika (wątek administracji + unread)

**Files:**
- Modify: `backend/src/query/messages/conversation_select.ts` (dodać `kind` do `ConversationSummary`)
- Modify: `backend/src/query/messages/list_conversations.ts` (dołączyć wątek administracji)
- Modify: `backend/src/query/messages/unread_count.ts` (doliczyć wątek administracji)
- Test: `backend/src/query/messages/__test/list_conversations_admin.test.ts`

**Interfaces:**
- Produces: `ConversationSummary.kind: 'peer' | 'admin'`. Dla wątku administracji: `id` = `admin_conversations.id`, `otherId = null`, `otherDisplayName = null`, `otherRole = 'admin'`, `kind = 'admin'`. Peer-wątki: `kind = 'peer'`.

- [ ] **Step 1: Rozszerzyć typ** `conversation_select.ts` — w interfejsie `ConversationSummary` dodać pole:

```typescript
  kind: 'peer' | 'admin';
```

- [ ] **Step 2: Failing test** `__test/list_conversations_admin.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { list_conversations } from '../list_conversations';
import { unread_count } from '../unread_count';
import { send_admin_message } from '../../admin_messages/send_admin_message';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id };
};

describe('list_conversations + wątek administracji', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]);
  });

  it('dołącza wątek administracji z kind=admin i wlicza go do unread', async () => {
    const { adminId, userId } = await ids();
    await send_admin_message(userId, 'witaj', { adminId, userEmail: null });
    const list = await list_conversations(userId);
    const admin = list.find((c) => c.kind === 'admin');
    expect(admin).toBeTruthy();
    expect(admin!.otherRole).toBe('admin');
    expect(admin!.otherDisplayName).toBe(null);
    expect(admin!.unreadCount).toBe(1);
    expect(await unread_count(userId)).toBeGreaterThanOrEqual(1);
  });
});
```

- [ ] **Step 3: Uruchomić — FAIL**:
Run: `cd backend && npx vitest run src/query/messages/__test/list_conversations_admin.test.ts`
Expected: FAIL — brak pola `kind` / brak wątku administracji w wyniku.

- [ ] **Step 4: Implementacja — `list_conversations.ts`.** W `SELECT` peer-wątków dodać `'peer' AS kind` do listy kolumn i do mapowania (`kind: 'peer'`). Następnie po pobraniu peer-wątków dokleić wątek administracji:

```typescript
// Po zbudowaniu tablicy peer-wątków `peers` (każdy z kind:'peer'), dolicz wątek administracji.
const [adminRows] = await pool.execute<RowDataPacket[]>(
  `SELECT c.id AS id, c.last_message_at AS lastMessageAt, lm.body AS lastBody, lm.from_admin AS lastFromAdmin,
          (SELECT COUNT(*) FROM admin_messages m
             WHERE m.admin_conversation_id = c.id AND m.from_admin = 1
               AND (c.user_last_read_at IS NULL OR m.created_at > c.user_last_read_at)) AS unreadCount
     FROM admin_conversations c
     LEFT JOIN admin_messages lm ON lm.id = (
       SELECT m2.id FROM admin_messages m2 WHERE m2.admin_conversation_id = c.id
        ORDER BY m2.created_at DESC, m2.id DESC LIMIT 1)
    WHERE c.user_id = :me AND c.last_message_at IS NOT NULL
    LIMIT 1`,
  { me },
);
const adminThread: ConversationSummary[] = adminRows.map((r) => ({
  id: r.id as number,
  otherId: null,
  otherDisplayName: null,
  otherFarmName: null,
  otherAvatarUrl: null,
  otherRole: 'admin',
  lastBody: (r.lastBody as string | null),
  lastSenderId: null,
  lastMessageAt: r.lastMessageAt ? new Date(r.lastMessageAt as string).toISOString() : null,
  unreadCount: Number(r.unreadCount),
  kind: 'admin',
}));
// Scal: nieprzeczytane najpierw, potem po dacie malejąco.
return [...peers, ...adminThread].sort((a, b) => {
  if ((b.unreadCount > 0 ? 1 : 0) !== (a.unreadCount > 0 ? 1 : 0)) return (b.unreadCount > 0 ? 1 : 0) - (a.unreadCount > 0 ? 1 : 0);
  return (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? '');
});
```

(Uwaga: w mapowaniu peer-wątków dodać `kind: 'peer'`. Zmienną `me` to istniejący parametr funkcji.)

- [ ] **Step 5: Implementacja — `unread_count.ts`.** Po obliczeniu `n` dla peer-wątków doliczyć wątek administracji:

```typescript
const [adminRows] = await pool.execute<RowDataPacket[]>(
  `SELECT COUNT(*) AS n
     FROM admin_messages m
     JOIN admin_conversations c ON c.id = m.admin_conversation_id
    WHERE c.user_id = :me AND m.from_admin = 1
      AND (c.user_last_read_at IS NULL OR m.created_at > c.user_last_read_at)`,
  { me },
);
return Number(rows[0]?.n ?? 0) + Number(adminRows[0]?.n ?? 0);
```

- [ ] **Step 6: Uruchomić — PASS** (oraz nie psuć istniejących testów wiadomości):
Run: `cd backend && npx vitest run src/query/messages/`
Expected: PASS — nowy test + dotychczasowe.

- [ ] **Step 7: Punkt kontrolny** (review autora).

---

### Task 8: Trasy backendu (admin_api + messages_api) + pomocnik wątku

**Files:**
- Create: `backend/src/query/admin_messages/get_user_admin_thread_id.ts`
- Modify: `backend/src/routes/admin_api.ts` (3 trasy)
- Modify: `backend/src/routes/messages_api.ts` (3 trasy)
- Test: `backend/src/query/admin_messages/__test/get_user_admin_thread_id.test.ts`

**Interfaces:**
- Produces:
  - `const has_admin_thread = (userId: number) => Promise<boolean>` (czy użytkownik ma wątek administracji — do user-side `GET`).
  - Trasy admin: `GET /api/admin/conversations`, `GET /api/admin/conversations/:userId/messages`, `POST /api/admin/conversations/:userId/messages`.
  - Trasy user: `GET /api/messages/admin-thread/messages`, `POST /api/messages/admin-thread`, `GET /api/messages/admin-thread` (czy istnieje).

- [ ] **Step 1: Failing test** `__test/get_user_admin_thread_id.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { has_admin_thread } from '../get_user_admin_thread_id';
import { send_admin_message } from '../send_admin_message';
import { pool } from '../../../db/pool';

const ids = async () => {
  const [[farmer]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
  const [[customer]] = (await pool.query(`SELECT id FROM users WHERE email='klient@prostozpola.local'`)) as [{ id: number }[], unknown];
  return { adminId: farmer.id, userId: customer.id };
};

describe('has_admin_thread', () => {
  beforeEach(async () => {
    const { userId } = await ids();
    await pool.execute(`DELETE FROM admin_conversations WHERE user_id = ?`, [userId]);
  });
  it('false bez wątku, true po wysłaniu', async () => {
    const { adminId, userId } = await ids();
    expect(await has_admin_thread(userId)).toBe(false);
    await send_admin_message(userId, 'x', { adminId, userEmail: null });
    expect(await has_admin_thread(userId)).toBe(true);
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd backend && npx vitest run src/query/admin_messages/__test/get_user_admin_thread_id.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja `get_user_admin_thread_id.ts`**:

```typescript
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Czy użytkownik ma wątek z administracją (z choć jedną wiadomością). */
export const has_admin_thread = async (userId: number): Promise<boolean> => {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT 1 FROM admin_conversations WHERE user_id = :userId AND last_message_at IS NOT NULL LIMIT 1`,
    { userId },
  );
  return rows.length > 0;
};
```

- [ ] **Step 4: Uruchomić — PASS**:
Run: `cd backend && npx vitest run src/query/admin_messages/__test/get_user_admin_thread_id.test.ts`
Expected: PASS.

- [ ] **Step 5: Trasy admina** w `backend/src/routes/admin_api.ts` (dodać importy i trasy; wzór: istniejące `...adminOnly`):

```typescript
import { decodeCursor } from '../lib/cursor.js'; // jeśli jeszcze nie zaimportowane
import { adminMessageBodySchema } from '../config/schemas.js';
import { validationFields } from '../lib/validation.js';
import { list_admin_conversations } from '../query/admin_messages/list_admin_conversations.js';
import { get_admin_thread } from '../query/admin_messages/get_admin_thread.js';
import { send_admin_message } from '../query/admin_messages/send_admin_message.js';

adminApi.get('/conversations', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const limit = Number(req.query.limit) || 20;
    return res.json(ok('', await list_admin_conversations(cursor, limit)));
  } catch (error) {
    logger.error('Błąd GET /admin/conversations', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.get('/conversations/:userId/messages', ...adminOnly, async (req, res) => {
  try {
    const userId = parseId(req.params.userId);
    if (userId === null) return res.status(400).json(fail('api.validation.failed'));
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await get_admin_thread(userId, 'admin', cursor, Number(req.query.limit) || 30);
    if (!page) return res.status(404).json(fail('api.messages.conversationNotFound'));
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/conversations/:userId/messages', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

adminApi.post('/conversations/:userId/messages', ...adminOnly, async (req, res) => {
  try {
    const userId = parseId(req.params.userId);
    if (userId === null) return res.status(400).json(fail('api.validation.failed'));
    const parsed = adminMessageBodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const envelope = await send_admin_message(userId, parsed.data.body, {
      adminId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent'),
    });
    return res.status(envelope.error ? 400 : 201).json(envelope);
  } catch (error) {
    logger.error('Błąd POST /admin/conversations/:userId/messages', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 6: Trasy użytkownika** w `backend/src/routes/messages_api.ts` (importy + trasy; `requireAuth, forbidAdmin` jak istniejące):

```typescript
import { adminMessageBodySchema } from '../config/schemas.js';
import { get_admin_thread } from '../query/admin_messages/get_admin_thread.js';
import { reply_to_admin } from '../query/admin_messages/reply_to_admin.js';
import { has_admin_thread } from '../query/admin_messages/get_user_admin_thread_id.js';

messagesApi.get('/admin-thread', requireAuth, forbidAdmin, async (req, res) => {
  try {
    return res.json(ok('', { exists: await has_admin_thread(req.user!.id) }));
  } catch (error) {
    logger.error('Błąd GET /messages/admin-thread', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

messagesApi.get('/admin-thread/messages', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const page = await get_admin_thread(req.user!.id, 'user', cursor, Number(req.query.limit) || 30);
    if (!page) return res.status(404).json(fail('api.messages.conversationNotFound'));
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /messages/admin-thread/messages', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});

messagesApi.post('/admin-thread', requireAuth, forbidAdmin, async (req, res) => {
  try {
    const parsed = adminMessageBodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    const envelope = await reply_to_admin(req.user!.id, parsed.data.body);
    return res.status(envelope.error ? 400 : 201).json(envelope);
  } catch (error) {
    logger.error('Błąd POST /messages/admin-thread', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 7: Weryfikacja kompilacji i całości testów backendu**:
Run: `cd backend && npx tsc --noEmit && npx vitest run`
Expected: PASS (kompilacja czysta; wszystkie testy zielone).

- [ ] **Step 8: Test CASCADE przy usunięciu konta** — dopisać do `backend/src/query/users/__test/` (jeśli istnieje plik testu `delete_account`, dodać przypadek; inaczej nowy `delete_account_admin_thread.test.ts`):

```typescript
import { describe, it, expect } from 'vitest';
import { pool } from '../../../db/pool';
import { send_admin_message } from '../../admin_messages/send_admin_message';
import { delete_account } from '../delete_account';

describe('delete_account — wątek administracji (CASCADE)', () => {
  it('usuwa admin_conversations i admin_messages skasowanego użytkownika', async () => {
    // utwórz jednorazowego usera-klienta
    const [r] = await pool.execute(
      `INSERT INTO users (email, password_hash, role, display_name, display_name_normalized, email_verified_at)
       VALUES ('tmp-del@prostozpola.local','x','customer','TmpDel','tmpdel', NOW())`,
    );
    const userId = (r as { insertId: number }).insertId;
    const [[admin]] = (await pool.query(`SELECT id FROM users WHERE email='tester@prostozpola.local'`)) as [{ id: number }[], unknown];
    await send_admin_message(userId, 'hej', { adminId: admin.id, userEmail: null });

    await delete_account(userId);

    const [conv] = (await pool.query(`SELECT id FROM admin_conversations WHERE user_id=?`, [userId])) as [unknown[], unknown];
    expect(conv.length).toBe(0);
  });
});
```

Run: `cd backend && npx vitest run src/query/users/__test/`
Expected: PASS.

- [ ] **Step 9: Punkt kontrolny** (review autora). Faza 1 (backend) gotowa.

---

## FAZA 2 — Frontend: panel admina

### Task 9: Klient API i typy (panel admina)

**Files:**
- Create: `frontend/src/api/adminMessages.ts`
- Modify: `frontend/src/types/models.ts` (dodać typy)

**Interfaces:**
- Produces (typy w `models.ts`):
  ```typescript
  export interface AdminConversationSummary {
    userId: number; userDisplayName: string | null; userRole: 'farmer' | 'customer' | null;
    lastBody: string | null; lastFromAdmin: boolean | null; lastSenderAdminName: string | null;
    lastMessageAt: string | null; unreadCount: number;
  }
  export interface AdminThreadMessage {
    id: number; fromAdmin: boolean; senderAdminName: string | null; body: string; createdAt: string;
  }
  ```
- Produces (funkcje `adminMessages.ts`): `listAdminConversations(cursor?)`, `listAdminThreadMessages(userId, cursor?, limit?)`, `sendAdminMessage(userId, body)`.

- [ ] **Step 1: Dodać typy** do `frontend/src/types/models.ts` (jak w bloku Interfaces powyżej).

- [ ] **Step 2: Implementacja `frontend/src/api/adminMessages.ts`**:

```typescript
import { apiGet, apiPost, pageQuery } from './client';
import type { AdminConversationSummary, AdminThreadMessage, Page } from '../types/models';

/** Lista wątków administracji (panel admina), paginacja kursorowa. */
export const listAdminConversations = (cursor?: string) =>
  apiGet<Page<AdminConversationSummary>>(`/api/admin/conversations${pageQuery(cursor)}`);

/** Historia wątku z konkretnym użytkownikiem. */
export const listAdminThreadMessages = (userId: number, cursor?: string, limit?: number) =>
  apiGet<Page<AdminThreadMessage>>(`/api/admin/conversations/${userId}/messages${pageQuery(cursor, limit)}`);

/** Wyślij wiadomość od administracji (find-or-create wątku). */
export const sendAdminMessage = (userId: number, body: string) =>
  apiPost<{ conversationId: number; messageId: number }>(`/api/admin/conversations/${userId}/messages`, { body });
```

- [ ] **Step 3: Weryfikacja typów**:
Run: `cd frontend && npx tsc -b`
Expected: PASS.

- [ ] **Step 4: Punkt kontrolny** (review autora).

---

### Task 10: Hook `useAdminConversations`

**Files:**
- Create: `frontend/src/pages/Admin/messages/useAdminConversations.ts`
- Test: `frontend/src/pages/Admin/messages/__test/useAdminConversations.test.ts`

**Interfaces:**
- Consumes: `listAdminConversations`, `usePaginatedList` (`frontend/src/hooks/usePaginatedList`).
- Produces: `useAdminConversations()` → `{ items: AdminConversationSummary[], loading, loadingMore, hasMore, loadMore, reload }`.

- [ ] **Step 1: Failing test** `__test/useAdminConversations.test.ts`:

```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { listAdminConversations } = vi.hoisted(() => ({ listAdminConversations: vi.fn() }));
vi.mock('../../../../api/adminMessages', () => ({ listAdminConversations }));

import { useAdminConversations } from '../useAdminConversations';

describe('useAdminConversations', () => {
  beforeEach(() => {
    listAdminConversations.mockReset();
    listAdminConversations.mockResolvedValue({ items: [{ userId: 5, userDisplayName: 'Klient', userRole: 'customer', lastBody: 'hej', lastFromAdmin: true, lastSenderAdminName: 'Ola', lastMessageAt: '2026-06-23T10:00:00Z', unreadCount: 0 }], nextCursor: null });
  });
  it('ładuje wątki na starcie', async () => {
    const { result } = renderHook(() => useAdminConversations());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    expect(listAdminConversations).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd frontend && npx vitest run src/pages/Admin/messages/__test/useAdminConversations.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja `useAdminConversations.ts`** (wzór: `useAdminUsers` — `usePaginatedList` + `reloadKey`):

```typescript
import { useCallback, useState } from 'react';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import type { AdminConversationSummary } from '../../../types/models';
import { listAdminConversations } from '../../../api/adminMessages';

export const useAdminConversations = () => {
  const [reloadKey, setReloadKey] = useState(0);
  const fetchPage = useCallback(
    (cursor?: string) => listAdminConversations(cursor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reloadKey],
  );
  const list = usePaginatedList<AdminConversationSummary>(fetchPage, { showLoaderOnReload: true });
  return {
    items: list.items,
    loading: list.loading,
    loadingMore: list.loadingMore,
    hasMore: list.hasMore,
    loadMore: list.loadMore,
    reload: () => setReloadKey((k) => k + 1),
  };
};
```

- [ ] **Step 4: Uruchomić — PASS**:
Run: `cd frontend && npx vitest run src/pages/Admin/messages/__test/useAdminConversations.test.ts`
Expected: PASS.

- [ ] **Step 5: Punkt kontrolny** (review autora).

---

### Task 11: Hook `useAdminThread` (historia + wysyłka)

**Files:**
- Create: `frontend/src/pages/Admin/messages/useAdminThread.ts`
- Test: `frontend/src/pages/Admin/messages/__test/useAdminThread.test.ts`

**Interfaces:**
- Consumes: `listAdminThreadMessages`, `sendAdminMessage`.
- Produces: `useAdminThread(userId: number)` → `{ messages: AdminThreadMessage[], loading, send(body): Promise<boolean>, sending, reload }`. `send` po sukcesie przeładowuje wątek i zwraca `true`; po błędzie pokazuje notyfikację i zwraca `false`.

- [ ] **Step 1: Failing test** `__test/useAdminThread.test.ts`:

```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { listAdminThreadMessages, sendAdminMessage } = vi.hoisted(() => ({
  listAdminThreadMessages: vi.fn(), sendAdminMessage: vi.fn(),
}));
vi.mock('../../../../api/adminMessages', () => ({ listAdminThreadMessages, sendAdminMessage }));

import { useAdminThread } from '../useAdminThread';

describe('useAdminThread', () => {
  beforeEach(() => {
    listAdminThreadMessages.mockReset(); sendAdminMessage.mockReset();
    listAdminThreadMessages.mockResolvedValue({ items: [{ id: 1, fromAdmin: true, senderAdminName: 'Ola', body: 'hej', createdAt: '2026-06-23T10:00:00Z' }], nextCursor: null });
    sendAdminMessage.mockResolvedValue({ conversationId: 1, messageId: 2 });
  });
  it('ładuje wiadomości i wysyła', async () => {
    const { result } = renderHook(() => useAdminThread(5));
    await waitFor(() => expect(result.current.messages.length).toBe(1));
    await act(async () => { await result.current.send('nowa'); });
    expect(sendAdminMessage).toHaveBeenCalledWith(5, 'nowa');
  });
});
```

- [ ] **Step 2: Uruchomić — FAIL**:
Run: `cd frontend && npx vitest run src/pages/Admin/messages/__test/useAdminThread.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 3: Implementacja `useAdminThread.ts`**:

```typescript
import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import type { AdminThreadMessage } from '../../../types/models';
import { listAdminThreadMessages, sendAdminMessage } from '../../../api/adminMessages';

export const useAdminThread = (userId: number) => {
  const { tk } = useTk();
  const [messages, setMessages] = useState<AdminThreadMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const page = await listAdminThreadMessages(userId);
      setMessages(page.items);
    } catch {
      notifications.show({ color: 'red', message: tk('api.server.error') });
    } finally {
      setLoading(false);
    }
  }, [userId, tk]);

  useEffect(() => { void reload(); }, [reload]);

  const send = useCallback(async (body: string): Promise<boolean> => {
    setSending(true);
    try {
      await sendAdminMessage(userId, body);
      await reload();
      return true;
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      return false;
    } finally {
      setSending(false);
    }
  }, [userId, reload, tk]);

  return { messages, loading, send, sending, reload };
};
```

- [ ] **Step 4: Uruchomić — PASS**:
Run: `cd frontend && npx vitest run src/pages/Admin/messages/__test/useAdminThread.test.ts`
Expected: PASS.

- [ ] **Step 5: Punkt kontrolny** (review autora).

---

### Task 12: Widok zakładki `/admin/wiadomosci` + nawigacja + i18n

**Files:**
- Create: `frontend/src/pages/Admin/messages/AdminMessagesPage.tsx`
- Create: `frontend/src/pages/Admin/messages/AdminConversationList.tsx`
- Create: `frontend/src/pages/Admin/messages/AdminThreadView.tsx`
- Modify: `frontend/src/pages/Admin/nav.ts` (zdjąć `soon` z pozycji wiadomości)
- Modify: `frontend/src/core/router.tsx` (dodać trasę)
- Modify: `frontend/src/core/locale/locale.ts` (klucze `admin.messages.*`)

**Interfaces:**
- Consumes: `useAdminConversations`, `useAdminThread`.
- Produces: trasa `/admin/wiadomosci` renderująca `AdminMessagesPage`.

- [ ] **Step 1: Zdjąć `soon`** w `nav.ts` — z pozycji `{ to: '/admin/wiadomosci', labelKey: 'admin.nav.messages', icon: Mail, soon: true }` usunąć `soon: true`.

- [ ] **Step 2: Dodać trasę** w `frontend/src/core/router.tsx` — w `children` panelu `/admin` (po `uzytkownicy`):

```typescript
{ path: 'wiadomosci', element: <AdminMessagesPage /> },
```

oraz import `import { AdminMessagesPage } from '../pages/Admin/messages/AdminMessagesPage';`.

- [ ] **Step 3: Dodać klucze i18n** w `locale.ts` pod `admin`:

```typescript
    messages: {
      title: 'Wiadomości',
      lead: 'Rozmowy administracji z użytkownikami.',
      empty: 'Brak rozmów.',
      pickConversation: 'Wybierz rozmowę z listy.',
      loadMore: 'Pokaż więcej',
      composer: { placeholder: 'Napisz wiadomość…', send: 'Wyślij' },
      youAs: 'Administracja ({{name}})', // podpis nadawcy-admina po stronie panelu
      from: { admin: 'Administracja', user: 'Użytkownik' },
    },
```

- [ ] **Step 4: Komponent `AdminConversationList.tsx`** (lista wątków):

```tsx
import { useTranslation } from 'react-i18next';
import { Stack, Text, UnstyledButton, Group, Badge, Avatar } from '@mantine/core';
import type { AdminConversationSummary } from '../../../types/models';

interface Props {
  items: AdminConversationSummary[];
  activeUserId: number | null;
  onSelect: (userId: number) => void;
}

export const AdminConversationList = ({ items, activeUserId, onSelect }: Props) => {
  const { t } = useTranslation();
  if (items.length === 0) return <Text c="dimmed" p="md">{t('admin.messages.empty')}</Text>;
  return (
    <Stack gap={0}>
      {items.map((c) => (
        <UnstyledButton
          key={c.userId}
          p="sm"
          onClick={() => onSelect(c.userId)}
          style={{
            borderBottom: '1px solid var(--mantine-color-gray-2)',
            background: c.userId === activeUserId ? 'var(--mantine-color-gray-0)' : undefined,
          }}
        >
          <Group justify="space-between" wrap="nowrap">
            <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
              <Avatar name={c.userDisplayName ?? '?'} radius="xl" color="forest" />
              <div style={{ minWidth: 0 }}>
                <Text fw={600} truncate>{c.userDisplayName ?? '—'}</Text>
                <Text size="sm" c="dimmed" truncate>{c.lastBody ?? ''}</Text>
              </div>
            </Group>
            {c.unreadCount > 0 && <Badge color="tomato" variant="filled">{c.unreadCount}</Badge>}
          </Group>
        </UnstyledButton>
      ))}
    </Stack>
  );
};
```

- [ ] **Step 5: Komponent `AdminThreadView.tsx`** (historia + composer):

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Stack, Group, Paper, Text, Textarea, Button } from '@mantine/core';
import { useAdminThread } from './useAdminThread';

export const AdminThreadView = ({ userId }: { userId: number }) => {
  const { t } = useTranslation();
  const { messages, loading, send, sending } = useAdminThread(userId);
  const [body, setBody] = useState('');

  const onSend = async () => {
    const v = body.trim();
    if (!v) return;
    if (await send(v)) setBody('');
  };

  return (
    <Stack h="100%" justify="space-between">
      <Stack gap="xs">
        {!loading && messages.map((m) => (
          <Paper key={m.id} p="sm" radius="md" withBorder
            style={{ alignSelf: m.fromAdmin ? 'flex-end' : 'flex-start', maxWidth: '80%',
                     background: m.fromAdmin ? 'var(--mantine-color-forest-0)' : 'var(--mantine-color-gray-0)' }}>
            {m.fromAdmin && m.senderAdminName && (
              <Text size="xs" c="forest.7" fw={600}>{t('admin.messages.youAs', { name: m.senderAdminName })}</Text>
            )}
            <Text>{m.body}</Text>
          </Paper>
        ))}
      </Stack>
      <Group align="flex-end" gap="sm">
        <Textarea flex={1} autosize minRows={1} maxRows={4} value={body}
          maxLength={500} placeholder={t('admin.messages.composer.placeholder')}
          onChange={(e) => setBody(e.currentTarget.value)} />
        <Button color="forest" loading={sending} onClick={onSend}>{t('admin.messages.composer.send')}</Button>
      </Group>
    </Stack>
  );
};
```

- [ ] **Step 6: Widok `AdminMessagesPage.tsx`** (master-detail; logika listy w hooku):

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Title, Text, Stack, Grid, Center, Loader, Button } from '@mantine/core';
import { useAdminConversations } from './useAdminConversations';
import { AdminConversationList } from './AdminConversationList';
import { AdminThreadView } from './AdminThreadView';

export const AdminMessagesPage = () => {
  const { t } = useTranslation();
  const c = useAdminConversations();
  const [activeUserId, setActiveUserId] = useState<number | null>(null);

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('admin.messages.title')}</Title>
        <Text c="dimmed">{t('admin.messages.lead')}</Text>
      </div>
      <Grid>
        <Grid.Col span={{ base: 12, sm: 5 }}>
          {c.loading ? <Center p="xl"><Loader color="forest" /></Center> : (
            <>
              <AdminConversationList items={c.items} activeUserId={activeUserId} onSelect={setActiveUserId} />
              {c.hasMore && <Center mt="sm"><Button variant="default" loading={c.loadingMore} onClick={c.loadMore}>{t('admin.messages.loadMore')}</Button></Center>}
            </>
          )}
        </Grid.Col>
        <Grid.Col span={{ base: 12, sm: 7 }}>
          {activeUserId === null
            ? <Text c="dimmed" p="md">{t('admin.messages.pickConversation')}</Text>
            : <AdminThreadView key={activeUserId} userId={activeUserId} />}
        </Grid.Col>
      </Grid>
    </Stack>
  );
};
```

- [ ] **Step 7: Weryfikacja**:
Run: `cd frontend && npx tsc -b && npx eslint src/pages/Admin/messages/ && npx vitest run src/pages/Admin/messages/`
Expected: PASS (kompilacja, lint, testy hooków).

- [ ] **Step 8: Punkt kontrolny** (review autora — autor sprawdza zakładkę w przeglądarce, dev front :5175 / backend :4000).

---

### Task 13: Akcja „Napisz" w liście użytkowników (Punkt 1)

**Files:**
- Modify: `frontend/src/pages/Admin/users/AdminUserRow.tsx` (pozycja w menu „⋮")
- Modify: `frontend/src/pages/Admin/users/AdminUsersPage.tsx` (nawigacja)
- Modify: `frontend/src/core/locale/locale.ts` (`admin.users.actions.message`)

**Interfaces:**
- Consumes: `useNavigate` z react-router; trasa `/admin/wiadomosci`.
- Produces: w `AdminUserRow` nowy prop `onMessage?: () => void`; pozycja menu „Napisz" widoczna dla nie-admina.

- [ ] **Step 1: Dodać klucz i18n** w `locale.ts` w `admin.users.actions`: `message: 'Napisz wiadomość'`.

- [ ] **Step 2: Rozszerzyć `AdminUserRow`** — w `AdminUserRowProps` dodać `onMessage: () => void;`, a w `Menu.Dropdown` (przed pozycją „Usuń") dla nie-admina:

```tsx
{!isAdmin && (
  <Menu.Item leftSection={<Mail size={16} />} onClick={onMessage}>
    {t('admin.users.actions.message')}
  </Menu.Item>
)}
```

oraz dodać import ikony: `import { Mail } from 'lucide-react';` (dołączyć do istniejącego importu z `lucide-react`).

- [ ] **Step 3: Podłączyć nawigację** w `AdminUsersPage.tsx` — dodać `import { useNavigate } from 'react-router-dom';`, w komponencie `const navigate = useNavigate();`, a w renderze wiersza nowy prop:

```tsx
onMessage={() => navigate(`/admin/wiadomosci?user=${user.id}`)}
```

- [ ] **Step 4: Obsłużyć `?user=` w `AdminMessagesPage.tsx`** — odczytać parametr i ustawić aktywny wątek:

```tsx
import { useSearchParams } from 'react-router-dom';
// w komponencie, zamiast useState(null):
const [params] = useSearchParams();
const initial = params.get('user');
const [activeUserId, setActiveUserId] = useState<number | null>(initial ? Number(initial) : null);
```

(Uwaga: gdy `?user=ID` wskazuje użytkownika bez dotychczasowego wątku, `AdminThreadView` dostanie 404 z `listAdminThreadMessages` → hook pokaże pustą listę; pierwsza wysłana wiadomość utworzy wątek. To zgodne ze specem: admin inicjuje rozmowę.)

- [ ] **Step 5: Weryfikacja**:
Run: `cd frontend && npx tsc -b && npx eslint src/pages/Admin/users/ && npx vitest run src/pages/Admin/users/`
Expected: PASS — w tym istniejący test `useAdminUsers` (bez zmian w hooku) dalej zielony.

- [ ] **Step 6: Punkt kontrolny** (review autora).

---

## FAZA 3 — Frontend: skrzynka użytkownika

### Task 14: Klient API i typ `kind` (strona użytkownika)

**Files:**
- Modify: `frontend/src/types/models.ts` (`kind` w `ConversationSummary`)
- Modify: `frontend/src/api/messages.ts` (funkcje wątku administracji)

**Interfaces:**
- Produces: `ConversationSummary.kind: 'peer' | 'admin'`; funkcje `getAdminThreadExists()`, `listAdminThreadForUser(cursor?, limit?)`, `replyToAdmin(body)`.

- [ ] **Step 1: Dodać `kind`** do `ConversationSummary` w `frontend/src/types/models.ts`:

```typescript
  kind: 'peer' | 'admin';
```

- [ ] **Step 2: Dodać funkcje** do `frontend/src/api/messages.ts`:

```typescript
import type { AdminThreadMessage } from '../types/models'; // dołączyć do istniejącego importu typów

/** Czy zalogowany użytkownik ma wątek z administracją. */
export const getAdminThreadExists = () =>
  apiGet<{ exists: boolean }>('/api/messages/admin-thread');

/** Historia wątku administracji (strona użytkownika). */
export const listAdminThreadForUser = (cursor?: string, limit?: number) =>
  apiGet<Page<AdminThreadMessage>>(`/api/messages/admin-thread/messages${pageQuery(cursor, limit)}`);

/** Odpowiedź użytkownika w wątku administracji. */
export const replyToAdmin = (body: string) =>
  apiPost<{ conversationId: number; messageId: number }>('/api/messages/admin-thread', { body });
```

- [ ] **Step 3: Weryfikacja typów**:
Run: `cd frontend && npx tsc -b`
Expected: PASS.

- [ ] **Step 4: Punkt kontrolny** (review autora).

---

### Task 15: Wyróżnienie wątku administracji w skrzynce użytkownika

**Files:**
- Modify: `frontend/src/pages/Account/messages/ConversationListItem.tsx` (wyróżnienie + link)
- Create: `frontend/src/pages/Account/messages/useAdminThread.ts` (hook strony użytkownika)
- Create: `frontend/src/pages/Account/messages/AdminThreadView.tsx` (widok wątku administracji)
- Modify: `frontend/src/core/router.tsx` (trasa `/konto/wiadomosci/administracja`)
- Modify: `frontend/src/core/locale/locale.ts` (`messages.admin.*`)
- Test: `frontend/src/pages/Account/messages/__test/useAdminThread.test.ts`

**Interfaces:**
- Consumes: `listAdminThreadForUser`, `replyToAdmin`, `ConversationSummary.kind`.
- Produces: hook `useAdminThread()` → `{ messages, loading, send(body), sending }`; trasa wątku administracji; `ConversationListItem` renderuje pozycję `kind==='admin'` jako „Administracja".

- [ ] **Step 1: Dodać klucze i18n** w `locale.ts` pod `messages`:

```typescript
    admin: {
      label: 'Administracja',
      lead: 'Wiadomości od administracji serwisu.',
      composer: { placeholder: 'Napisz odpowiedź…', send: 'Wyślij' },
    },
```

- [ ] **Step 2: Wyróżnić wątek administracji** w `ConversationListItem.tsx` — gdy `item.kind === 'admin'`: tytuł `t('messages.admin.label')`, badge `forest` + ikona `ShieldCheck`, link do `/konto/wiadomosci/administracja` (zamiast `/konto/wiadomosci/:id`). Przykład warunku w komponencie:

```tsx
import { ShieldCheck } from 'lucide-react';
// ...
const isAdmin = item.kind === 'admin';
const to = isAdmin ? '/konto/wiadomosci/administracja' : `/konto/wiadomosci/${item.id}`;
const title = isAdmin ? t('messages.admin.label') : (item.otherDisplayName ?? '—');
// w JSX nagłówka pozycji, gdy isAdmin: pokaż <Badge color="forest" leftSection={<ShieldCheck size={12} />}>…</Badge>
```

(Zachować istniejącą strukturę komponentu; zmienić tylko `to`, `title` i dodać badge dla `isAdmin`.)

- [ ] **Step 3: Failing test hooka** `__test/useAdminThread.test.ts`:

```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { listAdminThreadForUser, replyToAdmin } = vi.hoisted(() => ({
  listAdminThreadForUser: vi.fn(), replyToAdmin: vi.fn(),
}));
vi.mock('../../../../api/messages', () => ({ listAdminThreadForUser, replyToAdmin }));

import { useAdminThread } from '../useAdminThread';

describe('useAdminThread (user)', () => {
  beforeEach(() => {
    listAdminThreadForUser.mockReset(); replyToAdmin.mockReset();
    listAdminThreadForUser.mockResolvedValue({ items: [{ id: 1, fromAdmin: true, senderAdminName: null, body: 'witaj', createdAt: '2026-06-23T10:00:00Z' }], nextCursor: null });
    replyToAdmin.mockResolvedValue({ conversationId: 1, messageId: 2 });
  });
  it('ładuje wiadomości i odpisuje', async () => {
    const { result } = renderHook(() => useAdminThread());
    await waitFor(() => expect(result.current.messages.length).toBe(1));
    await act(async () => { await result.current.send('odpowiedź'); });
    expect(replyToAdmin).toHaveBeenCalledWith('odpowiedź');
  });
});
```

- [ ] **Step 4: Uruchomić — FAIL**:
Run: `cd frontend && npx vitest run src/pages/Account/messages/__test/useAdminThread.test.ts`
Expected: FAIL — cannot find module.

- [ ] **Step 5: Implementacja `useAdminThread.ts`** (strona użytkownika) — analogiczna do hooka admina, ale używa `listAdminThreadForUser`/`replyToAdmin` (bez `userId`):

```typescript
import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTk } from '../../../core/i18n/useTk';
import { ApiError } from '../../../api/client';
import type { AdminThreadMessage } from '../../../types/models';
import { listAdminThreadForUser, replyToAdmin } from '../../../api/messages';

export const useAdminThread = () => {
  const { tk } = useTk();
  const [messages, setMessages] = useState<AdminThreadMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const page = await listAdminThreadForUser();
      setMessages(page.items);
    } catch {
      notifications.show({ color: 'red', message: tk('api.server.error') });
    } finally {
      setLoading(false);
    }
  }, [tk]);

  useEffect(() => { void reload(); }, [reload]);

  const send = useCallback(async (body: string): Promise<boolean> => {
    setSending(true);
    try {
      await replyToAdmin(body);
      await reload();
      return true;
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      return false;
    } finally {
      setSending(false);
    }
  }, [reload, tk]);

  return { messages, loading, send, sending, reload };
};
```

- [ ] **Step 6: Widok `AdminThreadView.tsx`** (strona użytkownika) — bańki wiadomości (nadawca administracji bez nicku — zawsze „Administracja") + composer:

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Stack, Paper, Text, Group, Textarea, Button, Title } from '@mantine/core';
import { useAdminThread } from './useAdminThread';

export const AdminThreadView = () => {
  const { t } = useTranslation();
  const { messages, loading, send, sending } = useAdminThread();
  const [body, setBody] = useState('');

  const onSend = async () => {
    const v = body.trim();
    if (!v) return;
    if (await send(v)) setBody('');
  };

  return (
    <Stack h="100%" justify="space-between">
      <div>
        <Title order={3} c="forest.9">{t('messages.admin.label')}</Title>
        <Text c="dimmed" size="sm">{t('messages.admin.lead')}</Text>
      </div>
      <Stack gap="xs" style={{ flex: 1 }}>
        {!loading && messages.map((m) => (
          <Paper key={m.id} p="sm" radius="md" withBorder
            style={{ alignSelf: m.fromAdmin ? 'flex-start' : 'flex-end', maxWidth: '80%',
                     background: m.fromAdmin ? 'var(--mantine-color-forest-0)' : 'var(--mantine-color-gray-0)' }}>
            {m.fromAdmin && <Text size="xs" c="forest.7" fw={600}>{t('messages.admin.label')}</Text>}
            <Text>{m.body}</Text>
          </Paper>
        ))}
      </Stack>
      <Group align="flex-end" gap="sm">
        <Textarea flex={1} autosize minRows={1} maxRows={4} value={body}
          maxLength={500} placeholder={t('messages.admin.composer.placeholder')}
          onChange={(e) => setBody(e.currentTarget.value)} />
        <Button color="forest" loading={sending} onClick={onSend}>{t('messages.admin.composer.send')}</Button>
      </Group>
    </Stack>
  );
};
```

- [ ] **Step 7: Dodać trasę** w `router.tsx` — w `children` trasy `/konto/wiadomosci` dodać przed trasą `:id` (żeby `administracja` nie złapało się jako `:id`):

```typescript
{ path: 'administracja', element: <AdminThreadView /> },
```

oraz import widoku z `../pages/Account/messages/AdminThreadView`. (Jeśli skrzynka używa zagnieżdżenia z `MessagesLayout` + `<Outlet/>`, trasa trafia do tych samych `children` co `:id`.)

- [ ] **Step 8: Uruchomić testy + weryfikacja**:
Run: `cd frontend && npx vitest run src/pages/Account/messages/ && npx tsc -b && npx eslint src/pages/Account/messages/`
Expected: PASS.

- [ ] **Step 9: Punkt kontrolny** (review autora — sprawdzenie skrzynki użytkownika w przeglądarce: wątek „Administracja" wyróżniony, odpowiadanie działa).

---

## Kolejność i zależności

```
Faza 1 (backend): T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8
Faza 2 (admin):   T9 → T10 → T11 → T12 → T13   (po T8)
Faza 3 (user):    T14 → T15                     (po T8; T15 korzysta z kind z T7/T14)
```

Po całości: pełna weryfikacja — `cd backend && npx tsc --noEmit && npx vitest run` oraz `cd frontend && npx tsc -b && npx eslint src && npx vitest run`. Weryfikację w przeglądarce wykonuje autor (front dev :5175, backend :4000).

## Otwarte (świadomie poza tym planem)
- Wskaźnik nieprzeczytanych w nawigacji panelu admina (globalny licznik) — można dołożyć po module.
- Anty-spam na odpowiedzi użytkownika — brak (poza limitem 500 znaków).
- Automatyczne powiadomienia po edycji ofert/wydarzeń — moduł C (użyje `send_admin_message`).
