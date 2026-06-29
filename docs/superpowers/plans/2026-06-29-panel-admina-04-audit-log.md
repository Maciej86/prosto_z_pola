# Punkt 4 — Podgląd audit logu — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dać adminowi przeglądarkę tabeli `audit_log` z filtrami (akcja, użytkownik, typ bytu, zakres czasu), paginacją kursorową i rozwijaną prezentacją JSON `data_before`/`data_after` + kontekstu (IP, user-agent).

**Architecture:** Moduł CZYSTO READ-ONLY na istniejącej tabeli `audit_log` — bez mutacji, bez migracji. Jedna kwerenda + jedna trasa `GET /api/admin/audit` + jedna strona z paskiem filtrów i rozwijaniem wierszy. Reużycie całej infrastruktury paginacji (`lib/cursor`, `clampLimit`, `usePaginatedList`) i wzorca `list_users`/`AdminUsersPage`.

**Tech Stack:** Express + mysql2 (surowy SQL) + TypeScript; React + Vite + Mantine (+@mantine/dates) + TypeScript; dayjs; i18next; Vitest.

**Spec:** `docs/superpowers/specs/2026-06-29-panel-admina-04-audit-log-design.md`

## Global Constraints

- Arrow functions wszędzie (`const fn = () => {}`), backend i frontend.
- Testy w katalogach `__test/` współlokowanych; pliki `*.test.ts(x)`.
- i18n: żadnych stringów w JSX; klucz główny modułu `admin.audit.*` (w tym słowniki `actions.*` i `entities.*`). Importy w testach front bez `.js`; importy src backend z `.js`.
- Surowy SQL przez pulę mysql2 (`namedPlaceholders: true`), BEZ ORM; named params `:x`.
- Trasa przez `...adminOnly` (`[requireAuth, requireAdmin]`).
- BEZ migracji (czytamy `audit_log` as-is), BEZ mutacji (log niemodyfikowalny).
- Filtr użytkownika = substring po `user_email` z escapowanym LIKE (`%`/`_`/`\`), wzór `buildUsersFilter`.
- Paginacja kursorowa po `(created_at, id)` DESC; `clampLimit` min 1 / max 50.
- Commity: autor robi je ręcznie (kroki „Commit" informacyjne).

**24 wartości ENUM `action`:** `create, update, archive, restore, publish, hard_delete, login, logout, register, email_verify_sent, email_verified, email_verify_resent, password_reset_requested, password_reset, password_change, account_delete, block_user, unblock_user, promote_to_admin, demote_from_admin, admin_message, moderate_hide, moderate_restore, admin_edit, broadcast`.

**Typy bytów (do selecta):** `offer, event, review, user, broadcast, message, reservation, photo`.

---

## Wzorzec testów backendu (OBOWIĄZUJE)

Testy integracyjne na bazie dev `prosto_z_pola_dev`, `fileParallelism: false`. Wpisy audytu wstawiane wprost; sprzątanie po tagu e-maila `%@audit.local`. Wspólny prolog (wklej na górę pliku testu):

```ts
import { pool } from '../../../db/pool';

let seq = 0;
/** Wstawia wpis audytu (user_id NULL); zwraca id. createdAt: 'YYYY-MM-DD HH:MM:SS'. */
const insertAudit = async (
  action: string,
  entityType: string,
  userEmail: string,
  createdAt: string,
  dataAfter: unknown = null,
): Promise<number> => {
  seq += 1;
  const [r] = await pool.execute(
    `INSERT INTO audit_log (user_id, user_email, action, entity_type, entity_id, data_after, ip, user_agent, created_at)
     VALUES (NULL, ?, ?, ?, 1, ?, '127.0.0.1', 'vitest', ?)`,
    [userEmail, action, entityType, dataAfter === null ? null : JSON.stringify(dataAfter), createdAt],
  );
  return (r as { insertId: number }).insertId;
};
const cleanup = async () => {
  await pool.execute(`DELETE FROM audit_log WHERE user_email LIKE '%@audit.local'`);
};
```

> Wszystkie wpisy testowe MUSZĄ mieć `user_email` kończący się na `@audit.local` (marker sprzątania). `action` musi być prawidłową wartością ENUM. `entity_type` dowolny string.

---

# FAZA 1 — Backend

### Task 1: `list_audit_log` (kwerenda + filtry + paginacja)

**Files:**
- Create: `backend/src/query/admin/list_audit_log.ts`
- Test: `backend/src/query/admin/__test/list_audit_log.test.ts`

**Interfaces:**
- Consumes: `encodeCursor`, `Cursor`, `Page` (`../../lib/cursor.js`).
- Produces:
  - `interface AuditRow { id: number; userId: number | null; userEmail: string | null; action: string; entityType: string; entityId: number | null; dataBefore: unknown; dataAfter: unknown; ip: string | null; userAgent: string | null; createdAt: string }`.
  - `interface AuditFilters { action?: string; entityType?: string; q?: string; from?: Date; to?: Date }`.
  - `list_audit_log(filters: AuditFilters, cursor: Cursor | null, limit?: number): Promise<Page<AuditRow>>` — najnowsze pierwsze, kursor `(created_at, id)`.

- [ ] **Step 1: Napisz failujący test** (wklej wspólny prolog)

`backend/src/query/admin/__test/list_audit_log.test.ts`:

```ts
import { describe, it, expect, afterEach } from 'vitest';
import { list_audit_log } from '../list_audit_log';
// + wspólny prolog (pool, insertAudit, cleanup)

describe('list_audit_log', () => {
  afterEach(cleanup);

  it('filtruje po akcji', async () => {
    await insertAudit('login', 'user', 'a@audit.local', '2026-06-01 10:00:00');
    await insertAudit('broadcast', 'broadcast', 'b@audit.local', '2026-06-01 11:00:00');
    const page = await list_audit_log({ action: 'broadcast' }, null, 50);
    const ours = page.items.filter((r) => r.userEmail?.endsWith('@audit.local'));
    expect(ours.every((r) => r.action === 'broadcast')).toBe(true);
    expect(ours.some((r) => r.userEmail === 'b@audit.local')).toBe(true);
    expect(ours.some((r) => r.userEmail === 'a@audit.local')).toBe(false);
  });

  it('filtruje po typie bytu', async () => {
    await insertAudit('update', 'offer', 'c@audit.local', '2026-06-02 10:00:00');
    await insertAudit('update', 'event', 'd@audit.local', '2026-06-02 11:00:00');
    const page = await list_audit_log({ entityType: 'offer' }, null, 50);
    const ours = page.items.filter((r) => r.userEmail?.endsWith('@audit.local'));
    expect(ours.every((r) => r.entityType === 'offer')).toBe(true);
  });

  it('szuka po substringu e-maila (escapowany LIKE)', async () => {
    await insertAudit('login', 'user', 'jan.kowalski@audit.local', '2026-06-03 10:00:00');
    const page = await list_audit_log({ q: 'kowalski' }, null, 50);
    expect(page.items.some((r) => r.userEmail === 'jan.kowalski@audit.local')).toBe(true);
  });

  it('filtruje po zakresie czasu', async () => {
    await insertAudit('login', 'user', 'e@audit.local', '2026-05-01 10:00:00'); // poza
    await insertAudit('login', 'user', 'f@audit.local', '2026-06-15 10:00:00'); // w zakresie
    const page = await list_audit_log(
      { from: new Date('2026-06-01T00:00:00Z'), to: new Date('2026-06-30T23:59:59Z') },
      null, 50,
    );
    const emails = page.items.map((r) => r.userEmail);
    expect(emails).toContain('f@audit.local');
    expect(emails).not.toContain('e@audit.local');
  });

  it('paginuje kursorowo (najnowsze pierwsze)', async () => {
    await insertAudit('login', 'user', 'g1@audit.local', '2026-06-20 10:00:00');
    await insertAudit('login', 'user', 'g2@audit.local', '2026-06-20 11:00:00');
    await insertAudit('login', 'user', 'g3@audit.local', '2026-06-20 12:00:00');
    const p1 = await list_audit_log({ q: '@audit.local' }, null, 2);
    expect(p1.items.length).toBe(2);
    expect(p1.nextCursor).not.toBeNull();
  });

  it('zwraca dataAfter jako sparsowany JSON', async () => {
    await insertAudit('broadcast', 'broadcast', 'h@audit.local', '2026-06-21 10:00:00', { audience: 'all', subject: 'X' });
    const page = await list_audit_log({ q: 'h@audit.local' }, null, 50);
    const row = page.items.find((r) => r.userEmail === 'h@audit.local');
    expect((row?.dataAfter as { audience: string }).audience).toBe('all');
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/query/admin/__test/list_audit_log.test.ts`
Expected: FAIL (moduł nie istnieje).

- [ ] **Step 3: Utwórz `list_audit_log.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { encodeCursor, type Cursor, type Page } from '../../lib/cursor.js';

export interface AuditRow {
  id: number;
  userId: number | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  dataBefore: unknown;
  dataAfter: unknown;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface AuditFilters {
  action?: string;
  entityType?: string;
  q?: string;
  from?: Date;
  to?: Date;
}

interface DbRow extends RowDataPacket {
  id: number;
  userId: number | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  dataBefore: unknown;
  dataAfter: unknown;
  ip: string | null;
  userAgent: string | null;
  createdAt: string | Date;
}

const clampLimit = (limit: number): number => Math.min(Math.max(Math.trunc(limit) || 20, 1), 50);

/** Buduje klauzulę WHERE z filtrów. Escapuje wildcardy LIKE w szukajce e-maila. */
const buildAuditFilter = (f: AuditFilters): { sql: string; params: Record<string, unknown> } => {
  const clauses: string[] = [];
  const params: Record<string, unknown> = {};
  if (f.action) { clauses.push('action = :action'); params.action = f.action; }
  if (f.entityType) { clauses.push('entity_type = :entityType'); params.entityType = f.entityType; }
  if (f.q && f.q.trim()) {
    clauses.push("user_email LIKE :q ESCAPE '\\\\'");
    params.q = `%${f.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  }
  if (f.from) { clauses.push('created_at >= :from'); params.from = f.from; }
  if (f.to) { clauses.push('created_at <= :to'); params.to = f.to; }
  return { sql: clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '', params };
};

/** Lista wpisów audytu do panelu admina, najnowsze pierwsze, kursor (created_at, id). */
export const list_audit_log = async (
  filters: AuditFilters,
  cursor: Cursor | null,
  limit = 20,
): Promise<Page<AuditRow>> => {
  const lim = clampLimit(limit);
  const filter = buildAuditFilter(filters);
  const curSql = cursor
    ? `${filter.sql ? ' AND' : ' WHERE'} (created_at < :cv OR (created_at = :cv AND id < :cid))`
    : '';
  const params: Record<string, unknown> = { ...filter.params };
  if (cursor) { params.cv = new Date(cursor.value); params.cid = cursor.id; }

  const [rows] = await pool.execute<DbRow[]>(
    `SELECT id, user_id AS userId, user_email AS userEmail, action,
            entity_type AS entityType, entity_id AS entityId,
            data_before AS dataBefore, data_after AS dataAfter,
            ip, user_agent AS userAgent, created_at AS createdAt
       FROM audit_log${filter.sql}${curSql}
      ORDER BY created_at DESC, id DESC
      LIMIT ${lim + 1}`,
    params as Record<string, string | number | Date | null>,
  );

  const hasMore = rows.length > lim;
  const kept = hasMore ? rows.slice(0, lim) : rows;
  const items: AuditRow[] = kept.map((r) => ({
    id: r.id,
    userId: r.userId,
    userEmail: r.userEmail,
    action: r.action,
    entityType: r.entityType,
    entityId: r.entityId,
    dataBefore: r.dataBefore ?? null,
    dataAfter: r.dataAfter ?? null,
    ip: r.ip,
    userAgent: r.userAgent,
    createdAt: new Date(r.createdAt).toISOString(),
  }));
  const last = kept[kept.length - 1];
  const nextCursor = hasMore && last ? encodeCursor(new Date(last.createdAt).toISOString(), Number(last.id)) : null;
  return { items, nextCursor };
};
```

> mysql2 zwraca kolumny JSON (`data_before`/`data_after`) już sparsowane — bez `JSON.parse`. `namedPlaceholders: true` w puli pozwala wielokrotnie używać tej samej nazwy parametru.

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/query/admin/__test/list_audit_log.test.ts`
Expected: PASS (6/6).

- [ ] **Step 5: Commit**

```bash
git add backend/src/query/admin/list_audit_log.ts backend/src/query/admin/__test/list_audit_log.test.ts
git commit -m "feat(audit): list_audit_log (filtry + paginacja kursorowa)"
```

---

### Task 2: Trasa `GET /api/admin/audit`

**Files:**
- Modify: `backend/src/routes/admin_api.ts` (import + walidatory + trasa)
- (Brak testu trasy — logika pokryta w Task 1.)

**Interfaces:**
- Consumes: `list_audit_log`, `AuditFilters`; istniejące `adminOnly`, `decodeCursor`, `ok`, `fail`, `logger`.
- Produces: `GET /api/admin/audit?action=&entityType=&q=&from=&to=&cursor=&limit=` → `Page<AuditRow>`.

- [ ] **Step 1: Dodaj import w `admin_api.ts`**

```ts
import { list_audit_log } from '../query/admin/list_audit_log.js';
```

- [ ] **Step 2: Dodaj walidatory + trasę w `admin_api.ts`** (po istniejącej sekcji users lub na końcu)

```ts
// ---------------------------------------------------------------------------
// Audit log (podgląd — read-only)
// ---------------------------------------------------------------------------

const AUDIT_ACTIONS = new Set([
  'create', 'update', 'archive', 'restore', 'publish', 'hard_delete',
  'login', 'logout', 'register', 'email_verify_sent', 'email_verified', 'email_verify_resent',
  'password_reset_requested', 'password_reset', 'password_change', 'account_delete',
  'block_user', 'unblock_user', 'promote_to_admin', 'demote_from_admin', 'admin_message',
  'moderate_hide', 'moderate_restore', 'admin_edit', 'broadcast',
]);
const AUDIT_ENTITY_TYPES = new Set(['offer', 'event', 'review', 'user', 'broadcast', 'message', 'reservation', 'photo']);

/** Zwraca string z query tylko gdy należy do dozwolonego zbioru, inaczej undefined. */
const oneOf = (raw: unknown, allowed: Set<string>): string | undefined =>
  typeof raw === 'string' && allowed.has(raw) ? raw : undefined;
/** Parsuje datę ISO z query; undefined gdy brak/niepoprawna. */
const dateOf = (raw: unknown): Date | undefined => {
  if (typeof raw !== 'string') return undefined;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? undefined : d;
};

/** GET /api/admin/audit — przeglądarka audit logu z filtrami. */
adminApi.get('/audit', ...adminOnly, async (req, res) => {
  try {
    const cursor = typeof req.query.cursor === 'string' ? decodeCursor(req.query.cursor) : null;
    const page = await list_audit_log(
      {
        action: oneOf(req.query.action, AUDIT_ACTIONS),
        entityType: oneOf(req.query.entityType, AUDIT_ENTITY_TYPES),
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        from: dateOf(req.query.from),
        to: dateOf(req.query.to),
      },
      cursor,
      Number(req.query.limit) || 20,
    );
    return res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd GET /admin/audit', { error });
    return res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 3: Build + suita backendu**

Run: `cd backend && npx tsc --noEmit -p . && npx vitest run src/query/admin/__test/list_audit_log.test.ts`
Expected: tsc czysto; testy PASS.

- [ ] **Step 4: Commit**

```bash
git add backend/src/routes/admin_api.ts
git commit -m "feat(audit): trasa GET /api/admin/audit"
```

---

# FAZA 2 — Frontend

### Task 3: Typy + `api/audit.ts`

**Files:**
- Modify: `frontend/src/types/models.ts`
- Create: `frontend/src/api/audit.ts`

**Interfaces:**
- Produces:
  - `type AuditAction` (24-wartościowa unia), `type AuditEntityType` (8 wartości).
  - `interface AuditRow { id: number; userId: number | null; userEmail: string | null; action: string; entityType: string; entityId: number | null; dataBefore: unknown; dataAfter: unknown; ip: string | null; userAgent: string | null; createdAt: string }`.
  - `interface AuditLogFilters { action?: string; entityType?: string; q?: string; from?: string; to?: string }` (from/to jako ISO string).
  - api: `listAuditLog(filters: AuditLogFilters, cursor?: string)`.

- [ ] **Step 1: Dodaj typy w `models.ts`**

```ts
export type AuditAction =
  | 'create' | 'update' | 'archive' | 'restore' | 'publish' | 'hard_delete'
  | 'login' | 'logout' | 'register' | 'email_verify_sent' | 'email_verified' | 'email_verify_resent'
  | 'password_reset_requested' | 'password_reset' | 'password_change' | 'account_delete'
  | 'block_user' | 'unblock_user' | 'promote_to_admin' | 'demote_from_admin' | 'admin_message'
  | 'moderate_hide' | 'moderate_restore' | 'admin_edit' | 'broadcast';

export type AuditEntityType =
  | 'offer' | 'event' | 'review' | 'user' | 'broadcast' | 'message' | 'reservation' | 'photo';

/** Wpis audit logu w widoku admina. */
export interface AuditRow {
  id: number;
  userId: number | null;
  userEmail: string | null;     // null = akcja systemowa / konto usunięte
  action: string;
  entityType: string;
  entityId: number | null;
  dataBefore: unknown;          // sparsowany JSON lub null
  dataAfter: unknown;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

/** Filtry przeglądarki audit logu (from/to jako ISO string). */
export interface AuditLogFilters {
  action?: string;
  entityType?: string;
  q?: string;
  from?: string;
  to?: string;
}
```

- [ ] **Step 2: Utwórz `api/audit.ts`**

```ts
import { apiGet } from './client';
import type { AuditLogFilters, AuditRow, Page } from '../types/models';

/** Buduje query-string z filtrów (pomija puste). */
const auditQuery = (f: AuditLogFilters, cursor?: string): string => {
  const p = new URLSearchParams();
  if (cursor) p.set('cursor', cursor);
  if (f.action) p.set('action', f.action);
  if (f.entityType) p.set('entityType', f.entityType);
  if (f.q && f.q.trim()) p.set('q', f.q.trim());
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  const qs = p.toString();
  return qs ? `?${qs}` : '';
};

/** Lista wpisów audit logu (panel admina), paginacja kursorowa. */
export const listAuditLog = (filters: AuditLogFilters, cursor?: string) =>
  apiGet<Page<AuditRow>>(`/api/admin/audit${auditQuery(filters, cursor)}`);
```

- [ ] **Step 3: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/api/audit.ts src/types/models.ts`
Expected: czysto.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/types/models.ts frontend/src/api/audit.ts
git commit -m "feat(audit): typy + klient api/audit"
```

---

### Task 4: Hook `useAdminAuditLog`

**Files:**
- Create: `frontend/src/pages/Admin/audit/useAdminAuditLog.ts`
- Test: `frontend/src/pages/Admin/audit/__test/useAdminAuditLog.test.ts`

**Interfaces:**
- Consumes: `listAuditLog`; `usePaginatedList`; `useDebouncedValue` (`@mantine/hooks`); `dayjs`; `AuditRow`.
- Produces: `useAdminAuditLog()` → `{ items, loading, loadingMore, hasMore, loadMore, action, setAction, entityType, setEntityType, q, setQ, range, setRange }` gdzie `range: [string | null, string | null]` (z `DatePickerInput type="range"`).

- [ ] **Step 1: Napisz failujący test** `useAdminAuditLog.test.ts`

```ts
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAdminAuditLog } from '../useAdminAuditLog';

const listAuditLog = vi.fn().mockResolvedValue({ items: [{ id: 1, action: 'login' }], nextCursor: null });
vi.mock('../../../../api/audit', () => ({ listAuditLog: (f: unknown, c?: string) => listAuditLog(f, c) }));

describe('useAdminAuditLog', () => {
  it('zmiana filtra akcji przeładowuje z nowym filtrem', async () => {
    const { result } = renderHook(() => useAdminAuditLog());
    await waitFor(() => expect(result.current.items.length).toBe(1));
    act(() => result.current.setAction('broadcast'));
    await waitFor(() => expect(listAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'broadcast' }), undefined));
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd frontend && npx vitest run src/pages/Admin/audit/__test/useAdminAuditLog.test.ts`

- [ ] **Step 3: Utwórz `useAdminAuditLog.ts`**

```ts
import { useCallback, useState } from 'react';
import { useDebouncedValue } from '@mantine/hooks';
import dayjs from 'dayjs';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import { listAuditLog } from '../../../api/audit';
import type { AuditRow } from '../../../types/models';

/** Lista audit logu: filtry (akcja / typ bytu / e-mail / zakres dat) + paginacja kursorowa. */
export const useAdminAuditLog = () => {
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [q, setQ] = useState('');
  const [debouncedQ] = useDebouncedValue(q, 300);
  const [range, setRange] = useState<[string | null, string | null]>([null, null]);
  const [from, to] = range;

  const fetchPage = useCallback(
    (cursor?: string) =>
      listAuditLog(
        {
          action: action || undefined,
          entityType: entityType || undefined,
          q: debouncedQ.trim() || undefined,
          from: from ? dayjs(from).startOf('day').toISOString() : undefined,
          to: to ? dayjs(to).endOf('day').toISOString() : undefined,
        },
        cursor,
      ),
    [action, entityType, debouncedQ, from, to],
  );

  const list = usePaginatedList<AuditRow>(fetchPage, { showLoaderOnReload: true });

  return {
    items: list.items, loading: list.loading, loadingMore: list.loadingMore,
    hasMore: list.hasMore, loadMore: list.loadMore,
    action, setAction, entityType, setEntityType, q, setQ, range, setRange,
  };
};
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd frontend && npx vitest run src/pages/Admin/audit/__test/useAdminAuditLog.test.ts`

- [ ] **Step 5: Weryfikacja + Commit**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Admin/audit`
```bash
git add frontend/src/pages/Admin/audit/useAdminAuditLog.ts frontend/src/pages/Admin/audit/__test/useAdminAuditLog.test.ts
git commit -m "feat(audit): hook useAdminAuditLog (filtry + paginacja)"
```

---

### Task 5: `AuditLogRow` + i18n `admin.audit.*`

**Files:**
- Create: `frontend/src/pages/Admin/audit/AuditLogRow.tsx`
- Modify: `frontend/src/core/locale/locale.ts` (blok `admin.audit.*`)
- Test: `frontend/src/pages/Admin/audit/__test/AuditLogRow.test.tsx`

**Interfaces:**
- Consumes: `AuditRow`; `formatDateTime` (`../../../core/format/datetime`).
- Produces: `AuditLogRow({ row }: { row: AuditRow })` — zwięzły wiersz + rozwijanie JSON/ip/ua.

- [ ] **Step 1: Dodaj blok i18n `admin.audit.*`**

W `locale.ts`, w bloku głównym `admin` (obok `broadcasts`/`reports`) dodaj:

```ts
    audit: {
      title: 'Audit log',
      lead: 'Historia zdarzeń systemu — do diagnostyki i śledzenia nadużyć.',
      empty: 'Brak wpisów dla wybranych filtrów.',
      loadMore: 'Pokaż więcej',
      anonymized: '— (systemowe / konto usunięte)',
      filters: {
        action: 'Akcja',
        entityType: 'Typ',
        allActions: 'Wszystkie akcje',
        allEntities: 'Wszystkie typy',
        search: 'Szukaj po e-mailu',
        dateRange: 'Zakres dat',
        datePlaceholder: 'Od – do',
      },
      expand: 'Szczegóły',
      collapse: 'Zwiń',
      before: 'Przed',
      after: 'Po',
      noData: '—',
      ip: 'IP',
      userAgent: 'Przeglądarka',
      actions: {
        create: 'Utworzenie', update: 'Edycja', archive: 'Archiwizacja', restore: 'Przywrócenie',
        publish: 'Publikacja', hard_delete: 'Trwałe usunięcie', login: 'Logowanie', logout: 'Wylogowanie',
        register: 'Rejestracja', email_verify_sent: 'Wysłano link weryfikacyjny', email_verified: 'Potwierdzono e-mail',
        email_verify_resent: 'Ponowny link weryfikacyjny', password_reset_requested: 'Prośba o reset hasła',
        password_reset: 'Reset hasła', password_change: 'Zmiana hasła', account_delete: 'Usunięcie konta',
        block_user: 'Blokada konta', unblock_user: 'Odblokowanie konta', promote_to_admin: 'Nadanie admina',
        demote_from_admin: 'Odebranie admina', admin_message: 'Wiadomość administracji', moderate_hide: 'Ukrycie (moderacja)',
        moderate_restore: 'Przywrócenie (moderacja)', admin_edit: 'Edycja przez admina', broadcast: 'Ogłoszenie systemowe',
      },
      entities: {
        offer: 'Oferta', event: 'Wydarzenie', review: 'Opinia', user: 'Użytkownik',
        broadcast: 'Ogłoszenie', message: 'Wiadomość', reservation: 'Rezerwacja', photo: 'Zdjęcie',
      },
    },
```

- [ ] **Step 2: Napisz failujący test `AuditLogRow`**

`frontend/src/pages/Admin/audit/__test/AuditLogRow.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import '../../../../core/i18n';
import { AuditLogRow } from '../AuditLogRow';
import type { AuditRow } from '../../../../types/models';

const row: AuditRow = {
  id: 1, userId: 5, userEmail: 'jan@x.pl', action: 'broadcast', entityType: 'broadcast',
  entityId: 9, dataBefore: null, dataAfter: { audience: 'all', subject: 'Przerwa' },
  ip: '127.0.0.1', userAgent: 'Chrome', createdAt: new Date().toISOString(),
};

const renderRow = (r: AuditRow = row) =>
  render(<MantineProvider><AuditLogRow row={r} /></MantineProvider>);

describe('AuditLogRow', () => {
  it('pokazuje etykietę akcji i sprawcę', () => {
    renderRow();
    expect(screen.getByText('Ogłoszenie systemowe')).toBeInTheDocument();
    expect(screen.getByText(/jan@x.pl/)).toBeInTheDocument();
  });
  it('rozwinięcie pokazuje JSON data_after', () => {
    renderRow();
    fireEvent.click(screen.getByText('Szczegóły'));
    expect(screen.getByText(/"audience": "all"/)).toBeInTheDocument();
  });
  it('null userEmail → etykieta systemowe', () => {
    renderRow({ ...row, userEmail: null });
    expect(screen.getByText('— (systemowe / konto usunięte)')).toBeInTheDocument();
  });
});
```

- [ ] **Step 3: Uruchom — FAIL**

Run: `cd frontend && npx vitest run src/pages/Admin/audit/__test/AuditLogRow.test.tsx`

- [ ] **Step 4: Utwórz `AuditLogRow.tsx`**

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Box, Button, Code, Group, Stack, Text } from '@mantine/core';
import type { AuditRow } from '../../../types/models';
import { formatDateTime } from '../../../core/format/datetime';

/** Formatuje wartość JSON do czytelnego bloku (lub myślnik gdy brak). */
const jsonBlock = (value: unknown, dash: string): string =>
  value === null || value === undefined ? dash : JSON.stringify(value, null, 2);

/** Wiersz audit logu: zwięzłe podsumowanie + rozwijane szczegóły (JSON before/after, IP, UA). */
export const AuditLogRow = ({ row }: { row: AuditRow }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const actor = row.userEmail ?? t('admin.audit.anonymized');
  const entityLabel = t(`admin.audit.entities.${row.entityType}` as never, { defaultValue: row.entityType });

  return (
    <Box p="md" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <Stack gap={2} style={{ minWidth: 0 }}>
          <Group gap="xs">
            <Badge variant="light" color="forest">
              {t(`admin.audit.actions.${row.action}` as never, { defaultValue: row.action })}
            </Badge>
            <Text fz="sm" c="dimmed">
              {entityLabel}{row.entityId !== null ? ` #${row.entityId}` : ''}
            </Text>
          </Group>
          <Text fz="xs" c="dimmed">{actor} · {formatDateTime(row.createdAt)}</Text>
        </Stack>
        <Button size="xs" variant="subtle" color="gray" onClick={() => setOpen((o) => !o)}>
          {open ? t('admin.audit.collapse') : t('admin.audit.expand')}
        </Button>
      </Group>

      {open && (
        <Stack gap="xs" mt="sm">
          <Group grow align="flex-start" wrap="nowrap">
            <div>
              <Text fz="xs" fw={600} c="dimmed">{t('admin.audit.before')}</Text>
              <Code block style={{ maxHeight: 240, overflow: 'auto', whiteSpace: 'pre-wrap' }}>
                {jsonBlock(row.dataBefore, t('admin.audit.noData'))}
              </Code>
            </div>
            <div>
              <Text fz="xs" fw={600} c="dimmed">{t('admin.audit.after')}</Text>
              <Code block style={{ maxHeight: 240, overflow: 'auto', whiteSpace: 'pre-wrap' }}>
                {jsonBlock(row.dataAfter, t('admin.audit.noData'))}
              </Code>
            </div>
          </Group>
          <Text fz="xs" c="dimmed">
            {t('admin.audit.ip')}: {row.ip ?? '—'} · {t('admin.audit.userAgent')}: {row.userAgent ?? '—'}
          </Text>
        </Stack>
      )}
    </Box>
  );
};
```

- [ ] **Step 5: Uruchom — PASS**

Run: `cd frontend && npx vitest run src/pages/Admin/audit/__test/AuditLogRow.test.tsx`

- [ ] **Step 6: Weryfikacja + Commit**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Admin/audit src/core/locale/locale.ts`
```bash
git add frontend/src/pages/Admin/audit/AuditLogRow.tsx frontend/src/core/locale/locale.ts frontend/src/pages/Admin/audit/__test/AuditLogRow.test.tsx
git commit -m "feat(audit): AuditLogRow + i18n admin.audit.*"
```

---

### Task 6: `AdminAuditLogPage` + nav + routing

**Files:**
- Create: `frontend/src/pages/Admin/audit/AdminAuditLogPage.tsx`
- Modify: `frontend/src/pages/Admin/nav.ts` (zdejmij `soon` z `audit`)
- Modify: `frontend/src/core/router.tsx` (trasa `audit`)

**Interfaces:**
- Consumes: `useAdminAuditLog`, `AuditLogRow`; `AuditAction`/`AuditEntityType`; `DatePickerInput` (`@mantine/dates`).
- Produces: strona `/admin/audit` (pasek filtrów + lista + „Pokaż więcej").

- [ ] **Step 1: Utwórz `AdminAuditLogPage.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Button, Center, Group, Loader, Paper, Select, Stack, Text, TextInput, Title } from '@mantine/core';
import { DatePickerInput } from '@mantine/dates';
import { AuditLogRow } from './AuditLogRow';
import { useAdminAuditLog } from './useAdminAuditLog';
import type { AuditAction, AuditEntityType } from '../../../types/models';

const ACTIONS: AuditAction[] = [
  'create', 'update', 'archive', 'restore', 'publish', 'hard_delete',
  'login', 'logout', 'register', 'email_verify_sent', 'email_verified', 'email_verify_resent',
  'password_reset_requested', 'password_reset', 'password_change', 'account_delete',
  'block_user', 'unblock_user', 'promote_to_admin', 'demote_from_admin', 'admin_message',
  'moderate_hide', 'moderate_restore', 'admin_edit', 'broadcast',
];
const ENTITIES: AuditEntityType[] = ['offer', 'event', 'review', 'user', 'broadcast', 'message', 'reservation', 'photo'];

/** Strona przeglądarki audit logu: filtry + lista wpisów z rozwijaniem szczegółów. */
export const AdminAuditLogPage = () => {
  const { t } = useTranslation();
  const a = useAdminAuditLog();
  const initialLoading = a.loading && a.items.length === 0;

  const actionData = ACTIONS.map((v) => ({ value: v, label: t(`admin.audit.actions.${v}` as never) }));
  const entityData = ENTITIES.map((v) => ({ value: v, label: t(`admin.audit.entities.${v}` as never) }));

  return (
    <Stack gap="md">
      <div>
        <Title order={2}>{t('admin.audit.title')}</Title>
        <Text c="dimmed">{t('admin.audit.lead')}</Text>
      </div>

      <Group gap="sm" wrap="wrap" align="flex-end">
        <Select
          label={t('admin.audit.filters.action')}
          placeholder={t('admin.audit.filters.allActions')}
          data={actionData}
          value={a.action || null}
          onChange={(v) => a.setAction(v ?? '')}
          clearable searchable
          maw={240}
        />
        <Select
          label={t('admin.audit.filters.entityType')}
          placeholder={t('admin.audit.filters.allEntities')}
          data={entityData}
          value={a.entityType || null}
          onChange={(v) => a.setEntityType(v ?? '')}
          clearable
          maw={200}
        />
        <TextInput
          label={t('admin.audit.filters.search')}
          value={a.q}
          onChange={(e) => a.setQ(e.currentTarget.value)}
          maw={240}
        />
        <DatePickerInput
          type="range"
          label={t('admin.audit.filters.dateRange')}
          placeholder={t('admin.audit.filters.datePlaceholder')}
          valueFormat="D MMM YYYY"
          clearable
          value={a.range}
          onChange={a.setRange}
          maw={260}
        />
      </Group>

      {initialLoading ? (
        <Center p="xl"><Loader color="forest" /></Center>
      ) : a.items.length === 0 ? (
        <Text c="dimmed" ta="center" p="xl">{t('admin.audit.empty')}</Text>
      ) : (
        <Paper withBorder radius="md" style={{ overflow: 'hidden' }}>
          {a.items.map((row) => <AuditLogRow key={row.id} row={row} />)}
        </Paper>
      )}

      {a.hasMore && (
        <Center>
          <Button variant="default" loading={a.loadingMore} onClick={a.loadMore}>
            {t('admin.audit.loadMore')}
          </Button>
        </Center>
      )}
    </Stack>
  );
};
```

> Jeśli `DatePickerInput` zgłosi niezgodność typu `value`/`onChange` (Mantine v9 typuje range jako `[string | null, string | null]`), `a.range`/`a.setRange` są dokładnie tego typu — bez rzutowań. Gdyby wersja zwracała `Date`, dostosuj typ stanu w hooku do `[Date | null, Date | null]` i konwersję `dayjs(...)` przyjmie `Date` bez zmian.

- [ ] **Step 2: Zdejmij `soon` z pozycji `audit` w `nav.ts`**

W `frontend/src/pages/Admin/nav.ts` zmień:
```ts
  { to: '/admin/audit', labelKey: 'admin.nav.audit', icon: ScrollText, soon: true },
```
na:
```ts
  { to: '/admin/audit', labelKey: 'admin.nav.audit', icon: ScrollText },
```

- [ ] **Step 3: Dodaj trasę w `router.tsx`**

W `frontend/src/core/router.tsx` dodaj import i trasę w children `/admin` (obok `zgloszenia`/`ogloszenia`):
```tsx
import { AdminAuditLogPage } from '../pages/Admin/audit/AdminAuditLogPage';
// ...
{ path: 'audit', element: <AdminAuditLogPage /> },
```

- [ ] **Step 4: Pełna weryfikacja**

Run: `cd frontend && npx tsc -b && npx vitest run && npx eslint src/pages/Admin/audit src/core/router.tsx src/pages/Admin/nav.ts`
Expected: tsc/eslint czyste; testy PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/pages/Admin/audit/AdminAuditLogPage.tsx frontend/src/pages/Admin/nav.ts frontend/src/core/router.tsx
git commit -m "feat(audit): strona /admin/audit (filtry + lista) + aktywacja w nawigacji"
```

---

## Weryfikacja końcowa (po wszystkich zadaniach)

- [ ] Backend: `cd backend && npx tsc --noEmit -p . && npx vitest run` — tsc czysty; testy PASS (znane faile `send_message.test.ts` = artefakt dev).
- [ ] Frontend: `cd frontend && npx tsc -b && npx vitest run && npx eslint src` — czysto, testy PASS.
- [ ] Bez migracji (czytamy istniejącą `audit_log`).
- [ ] Ręczna weryfikacja w przeglądarce (autor): wejście na `/admin/audit` (pozycja nav „Audit log" już bez „wkrótce"); filtr akcji (np. `broadcast`, `login`), filtr typu bytu, szukajka e-maila, zakres dat; rozwinięcie wiersza pokazuje `data_before`/`data_after` (JSON), IP, user-agent; wpis systemowy (`user_email` null) pokazuje „— (systemowe / konto usunięte)"; „Pokaż więcej" stronicuje.

## Świadomy dług / uwagi

- Filtr użytkownika to substring po `user_email` (zdenormalizowany, stabilny) — nie po nicku (wymaga JOIN, brak dla usuniętych kont). Zgodne ze specem.
- `data_before`/`data_after` to surowe snapshoty kolumn bazy — prezentacja surowego JSON (bez wyliczanego diffu) jest świadomą decyzją (spec).
- Bez przejścia z `entity_id` do strony bytu, bez eksportu, bez agregacji (Punkt 5).
