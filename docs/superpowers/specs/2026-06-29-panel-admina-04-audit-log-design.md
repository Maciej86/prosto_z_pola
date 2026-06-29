# Panel admina — Punkt 4: Podgląd audit logu — Design

> Spec szczegółowy modułu. Następny krok po zatwierdzeniu: `writing-plans` → plan implementacji.

**Data:** 2026-06-29
**Moduł:** Punkt 4 panelu administratora (plan ogólny: `plans/2026-06-22-panel-admina-plan-ogolny.md`)
**Status:** zatwierdzony (brainstorming), do planu implementacji.

## Cel

Dać administratorowi **wgląd w historię zdarzeń** (`audit_log`) do diagnostyki i śledzenia
nadużyć: przeglądarka wpisów z filtrami (akcja, użytkownik, zakres czasu, typ bytu), paginacją
kursorową i czytelną prezentacją snapshotów `data_before`/`data_after` oraz kontekstu (IP, user-agent).

## Charakter modułu

**Moduł czysto READ-ONLY.** Przegląda istniejącą tabelę `audit_log` as-is — żadnych mutacji,
żadnej migracji. Wpisy audit logu są z definicji niemodyfikowalne. `audit_log` ma już 24 typy
akcji i bogate wpisy z punktów 1–3, więc przeglądarka od razu pokaże realne dane.

## Stan istniejący (zweryfikowany)

**Tabela `audit_log`** (`backend/db/schema.sql:456-481`):

| kolumna | typ | nullable | uwaga |
|---|---|---|---|
| `id` | BIGINT UNSIGNED PK | ✗ | |
| `user_id` | BIGINT UNSIGNED | ✓ | FK→users ON DELETE SET NULL |
| `user_email` | VARCHAR(255) | ✓ | denormalizacja — przeżywa usunięcie konta (RODO, anonimizacja) |
| `action` | ENUM (24) | ✗ | patrz niżej |
| `entity_type` | VARCHAR(40) | ✗ | 'offer','event','review','user','broadcast','message','reservation','photo'… |
| `entity_id` | BIGINT UNSIGNED | ✓ | brak FK — przeżywa hard_delete bytu |
| `data_before` | JSON | ✓ | snapshot przed (surowe kolumny bazy) |
| `data_after` | JSON | ✓ | snapshot po |
| `ip` | VARCHAR(45) | ✓ | |
| `user_agent` | VARCHAR(255) | ✓ | |
| `created_at` | TIMESTAMP | ✗ | |

Indeksy: `idx_audit_entity (entity_type, entity_id)`, `idx_audit_user (user_id)`,
`idx_audit_action (action)`, `idx_audit_time (created_at)` — pokrywają wszystkie filtry, bez migracji.

**ENUM `action` (24)** (`backend/src/lib/audit.ts`): `create, update, archive, restore, publish,
hard_delete, login, logout, register, email_verify_sent, email_verified, email_verify_resent,
password_reset_requested, password_reset, password_change, account_delete, block_user,
unblock_user, promote_to_admin, demote_from_admin, admin_message, moderate_hide, moderate_restore,
admin_edit, broadcast`.

**`writeAudit`** serializuje `data_before/data_after` przez `JSON.stringify`; mysql2 odczytuje
kolumny JSON **już sparsowane** (obiekty/wartości JS). Pozycja nav `audit` istnieje jako `soon: true`.

## Decyzje produktowe (z brainstormingu)

1. **Filtry:** akcja + użytkownik + zakres czasu + typ bytu (wszystkie cztery).
2. **Filtr akcji:** **płaska lista 24** wartości w jednym select (bez grupowania).
3. **Filtr użytkownika:** szukajka **substring po zdenormalizowanym `user_email`** (nie po nicku —
   nick wymaga JOIN i nie istnieje dla usuniętych kont; email jest w tabeli i stabilny).
4. **Prezentacja JSON:** **surowy `data_before`/`data_after` obok siebie**, ładnie sformatowany
   (`JSON.stringify(v, null, 2)`, monospace), rozwijany na żądanie. Bez wyliczanego diffu.
5. **Bez migracji**, bez mutacji.

## Backend

Konwencje: query-per-plik, arrow functions, surowy SQL named params, `ApiEnvelope`, `...adminOnly`,
paginacja `Page<T>` (`lib/cursor`), reużycie wzorca `list_users`/`list_all_offers`.

### Query (`backend/src/query/admin/list_audit_log.ts`)

```ts
export interface AuditRow {
  id: number;
  userId: number | null;
  userEmail: string | null;
  action: string;
  entityType: string;
  entityId: number | null;
  dataBefore: unknown;   // JSON sparsowany przez mysql2 (lub null)
  dataAfter: unknown;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;     // ISO
}

export interface AuditFilters {
  action?: string;       // tylko jeśli w zbiorze ENUM, inaczej pomijane w trasie
  entityType?: string;
  q?: string;            // substring user_email
  from?: Date;
  to?: Date;
}

list_audit_log(filters: AuditFilters, cursor: Cursor | null, limit?: number): Promise<Page<AuditRow>>
```

- Helper `buildAuditFilter(filters)` → `{ sql, params }` (wzór `buildUsersFilter`):
  - `action = :action`,
  - `entity_type = :entityType`,
  - `user_email LIKE :emailLike ESCAPE '\\'` — escapowanie `%`/`_`/`\` w `q` (jak w `buildUsersFilter`),
  - `created_at >= :from`, `created_at <= :to` (oba opcjonalne).
- Kursor `(created_at, id)`: `(created_at < :cv OR (created_at = :cv AND id < :cid))`.
- `ORDER BY created_at DESC, id DESC LIMIT lim+1`; `clampLimit` (min 1, max 50).
- Zwraca `Page<AuditRow>` z `encodeCursor(createdAt ISO, id)`.

### Trasa (`backend/src/routes/admin_api.ts`, `...adminOnly`)

`GET /api/admin/audit?action=&entityType=&q=&from=&to=&cursor=&limit=` → `Page<AuditRow>`.
- `action` brane tylko gdy należy do zbioru ENUM (inaczej pomijane = „wszystkie").
- `from`/`to` parsowane jako daty (ISO z frontu); `q` substring.
- try/catch + `logger.error` + `fail('api.server.error')`.

## Frontend

Logika w hookach, widok w komponentach; arrow functions; i18n bez stringów w JSX; reużycie
`usePaginatedList`, `formatDateTime`, `useDebouncedValue`, wzorca `useModerationOffers`/`AdminModerationPage`.

### Hook `useAdminAuditLog` (`frontend/src/pages/Admin/audit/`)

Stan filtrów: `action`, `entityType`, `q` (e-mail, debounced 300ms), `from`, `to`. `usePaginatedList`
z `fetchPage` wołającym `listAuditLog(filters, cursor)`; zmiana filtra = nowa referencja `fetchPage`
→ reload. Zwraca `{ items, loading, loadingMore, hasMore, loadMore, action, setAction, entityType,
setEntityType, q, setQ, from, setFrom, to, setTo }`.

### Widok `AdminAuditLogPage`

- **Pasek filtrów:** `Select` akcji (24 + „wszystkie"), `Select` typu bytu (lista typów + „wszystkie"),
  `TextInput` szukajka e-maila, dwa `DatePickerInput` od/do (`@mantine/dates`).
- Lista `AuditLogRow` + „Pokaż więcej"; stany: loader początkowy, pusty („Brak wpisów").
- Zakres dat: `from` = początek dnia, `to` = koniec dnia (23:59:59.999) wybranej daty — front buduje
  granice, backend robi proste `>=`/`<=`.

### Komponent `AuditLogRow`

- **Zwięźle:** `formatDateTime(createdAt)` · plakietka akcji (etykieta i18n) · sprawca
  (`userEmail` lub „— (systemowe / konto usunięte)" gdy null) · `entity_type #entity_id`
  (sam typ gdy `entity_id` null).
- **Rozwinięcie inline** (wzór z kolejki zgłoszeń): `data_before` | `data_after` obok siebie jako
  sformatowany JSON (`JSON.stringify(v, null, 2)` w monospace; „—" gdy null; blok z `max-height`+scroll
  dla dużych payloadów) + `ip` + `user_agent`. Rozwinięcie dostępne zawsze (przy `login` JSON puste,
  ale ip/user-agent wartościowe).

### Wspólne

- `api/audit.ts`: `listAuditLog(filters, cursor?)`.
- Typy w `types/models.ts`: `AuditRow`, `AuditAction` (24-wartościowa unia), `AuditLogFilters`.
- i18n `admin.audit.*`: `title`, `lead`, `empty`, `loadMore`, `anonymized`, `before`, `after`,
  `noData`, etykiety filtrów; oraz dwa słowniki: `actions.{…}` (24 etykiety PL) i `entities.{offer,
  event, review, user, broadcast, message, reservation, photo}` — używane w selectach i plakietkach.
- Nav: w `pages/Admin/nav.ts` zdejmij `soon: true` z pozycji `audit` (ikona `ScrollText`).
- Routing: `{ path: 'audit', element: <AdminAuditLogPage /> }` w children `/admin`.

## Przypadki brzegowe

- `user_email` null (akcja systemowa, `user_id` null) → „— (systemowe)"; po usunięciu konta email
  anonimizowany — pokazujemy zawartość kolumny.
- `entity_id` null → sam `entity_type`, bez `#id`.
- `data_before` i `data_after` oba null (`login`/`logout`) → sekcje JSON „—", rozwinięcie nadal
  dostępne (ip/user-agent).
- Duży JSON → blok `max-height` + scroll.
- Nieprawidłowy `action`/`entityType` w query → ignorowany („wszystkie").
- `from > to` → pusty wynik (nieszkodliwe).

## Testy

- **Backend** (integracyjne na dev, wzorzec `reports`/`list_users`): `list_audit_log` — filtr akcji,
  filtr `entity_type`, szukajka substring e-maila (z escapowaniem `%`/`_`), zakres czasu, kombinacja
  filtrów, paginacja kursorowa, pusty wynik. Wpisy wstawiane wprost `INSERT INTO audit_log`.
- **Frontend:** `AuditLogRow` (zwięzły render + rozwinięcie pokazuje JSON/ip/ua + fallback „konto
  usunięte"); `useAdminAuditLog` (zmiana filtra → reload przez mock API).

## Świadomie POZA zakresem (YAGNI)

Eksport (CSV/JSON), jakiekolwiek mutacje (log niemodyfikowalny), wyliczany diff, grupowanie akcji,
realtime, wyszukiwanie pełnotekstowe w JSON, przejście z `entity_id` do strony bytu, agregacje/wykresy
(to Punkt 5).

## Reużycie (zero nowej infrastruktury)

`lib/cursor` + `clampLimit`, `usePaginatedList`, `...adminOnly`, `formatDateTime`, `ApiEnvelope`
(`ok`/`fail`), wzorzec `buildUsersFilter` (escapowany LIKE), `useDebouncedValue`, `@mantine/dates`,
`decodeCursor`. Bez migracji.

## Domknięcie

Punkt 4 to jedna kwerenda (`list_audit_log`) + jedna trasa (`GET /api/admin/audit`) + jedna strona
z filtrami i rozwijaniem JSON, w całości na istniejącej tabeli i infrastrukturze. Po nim w roadmapie
panelu zostaje Punkt 5 (Statystyki).

Zob. plan ogólny `plans/2026-06-22-panel-admina-plan-ogolny.md`.
