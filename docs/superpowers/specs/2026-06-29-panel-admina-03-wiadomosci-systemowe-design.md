# Panel admina — Punkt 3: Wiadomości systemowe (broadcast ogłoszeń) — Design

> Spec szczegółowy modułu. Następny krok po zatwierdzeniu: `writing-plans` → plan implementacji.

**Data:** 2026-06-29
**Moduł:** Punkt 3 panelu administratora (plan ogólny: `plans/2026-06-22-panel-admina-plan-ogolny.md`)
**Status:** zatwierdzony (brainstorming), do planu implementacji.

## Cel

Dać administratorowi możliwość rozesłania **jednokierunkowego ogłoszenia** (komunikatu
systemowego) do grupy użytkowników — np. przerwa techniczna, zmiana regulaminu, ostrzeżenie
dla rolników. Użytkownik czyta ogłoszenia w osobnej zakładce „Ogłoszenia"; **nie odpowiada**.

## Kontekst i zawężenie zakresu względem modułu A

Plan ogólny opisywał Punkt 3 jako „największy moduł" (wiadomości od administracji + skrzynka
odbiorcza + wskaźnik nieprzeczytanych). **Moduł A („Rozmowy z administracją", zaimplementowany
2026-06-23) dostarczył już całą część 1:1:**

- Kanał admin↔użytkownik 1:1: tabele `admin_conversations` / `admin_messages`, jeden wątek
  „Administracja" per user, admin inicjuje / user odpisuje.
- Skrzynka u użytkownika + **wspólny licznik nieprzeczytanych** (`/api/messages/unread-count`
  sumuje wiadomości peer + admina; jedna plakietka w `AccountNav`).
- Wspólne komponenty czatu (`frontend/src/components/chat/`).
- `send_admin_message` reużywany jako mechanizm powiadomień przez moderację (C1/C2/B1).

**Czego brak (= realny zakres Punktu 3):** masowa wysyłka 1→wielu (broadcast), byt „ogłoszenie",
targetowanie grup ról, osobna zakładka „Ogłoszenia". Ten spec obejmuje **wyłącznie broadcast**.
Broadcast do dynamicznie definiowanych grup (oryginalny szerszy zamysł) zostaje na później.

## Decyzje produktowe (z brainstormingu)

1. **Charakter:** czysty broadcast, jednokierunkowy (user czyta, nie odpisuje).
2. **Targetowanie:** wg roli — `all` / `farmers` / `customers`. Zablokowani (`blocked_at`) i tak
   się nie logują, więc nie wymagają osobnego filtra. Admin nie jest odbiorcą (konto systemowe).
3. **Powierzchnia u usera:** **osobna zakładka „Ogłoszenia"** (oddzielnie od rozmów). Broadcast
   to pełnoprawny byt.
4. **Śledzenie odczytu:** **lekki model** — jeden znacznik `users.announcements_read_at`.
   Bez tabeli per-(user, ogłoszenie), bez statystyk „przeczytało X z Y".
5. **Plakietka nieprzeczytanych:** **osobna** przy pozycji „Ogłoszenia" — NIE wliczana do
   istniejącego licznika wiadomości (czysty rozdział: rozmowy vs ogłoszenia).
6. **Akcje admina:** utworzenie + lista historii + **twarde usunięcie**; **bez edycji**
   (ogłoszenie raz wysłane jest niezmienne).
7. **Bez realtime** — plakietka odświeża się przy montażu (spójne z decyzją o braku WebSocket).

## Architektura — broadcast bez fan-outu

Broadcast to **jeden wiersz** w tabeli `broadcasts`, dostarczany przez **dopasowanie przy
odczycie** (rola + czas). Brak fan-outu — żadnych N wierszy na odbiorcę, zero amplifikacji zapisu.
Odbiorcy liczeni dynamicznie w czasie odczytu; usunięcie konta / blokada / nowy użytkownik
obsługują się same przez predykaty SQL.

### Model danych

**Nowa tabela `broadcasts`:**

| kolumna | typ | znaczenie |
|---|---|---|
| `id` | BIGINT UNSIGNED PK AUTO_INCREMENT | |
| `audience` | ENUM('all','farmers','customers') NOT NULL | grupa docelowa |
| `subject` | VARCHAR(160) NOT NULL | tytuł ogłoszenia |
| `body` | VARCHAR(2000) NOT NULL | treść |
| `created_by` | BIGINT UNSIGNED NULL, FK→users ON DELETE SET NULL | admin-autor; atrybucja przeżywa usunięcie konta |
| `created_at` | TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP | |

Indeks: `KEY idx_broadcasts_created (created_at, id)` (paginacja kursorowa, najnowsze pierwsze).
Silnik/kolacja jak reszta: `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`.

**Znacznik przeczytania:** `ALTER users ADD COLUMN announcements_read_at TIMESTAMP NULL`.

### Reguły dopasowania (predykat reużywany w 3 query)

```sql
-- rola usera ↔ audience ogłoszenia
(b.audience = 'all'
 OR (b.audience = 'farmers'   AND u.role = 'farmer')
 OR (b.audience = 'customers' AND u.role = 'customer'))
```

- **Lista ogłoszeń usera** = ogłoszenia pasujące do roli **i** `b.created_at >= u.created_at`
  (nowy user nie dostaje zalewu historycznych komunikatów sprzed konta).
- **Nieprzeczytane** = z powyższych te z `b.created_at > COALESCE(u.announcements_read_at, u.created_at)`.
- Wejście na zakładkę „Ogłoszenia" (pierwsza strona listy) ustawia `announcements_read_at = NOW()`.

## Backend

Konwencje: query-per-plik, arrow functions, surowy SQL z named params, `ApiEnvelope`
(`ok`/`fail`), strażniki `...adminOnly` / `[requireAuth, forbidAdmin]`, paginacja `Page<T>`
(`lib/cursor`), audyt `writeAudit`.

### Walidacja (`backend/src/config/schemas.ts`)

```ts
export const broadcastAudiences = ['all', 'farmers', 'customers'] as const;

export const createBroadcastSchema = z.object({
  audience: z.enum(broadcastAudiences, { message: 'api.validation.broadcast.audience' }),
  subject: z.string().trim().min(1, 'api.validation.broadcast.subject').max(160, 'api.validation.broadcast.subjectMax'),
  body: z.string().trim().min(1, 'api.validation.broadcast.body').max(2000, 'api.validation.broadcast.bodyMax'),
});
export type CreateBroadcastInput = z.infer<typeof createBroadcastSchema>;
```

### Query (`backend/src/query/broadcasts/`)

| plik | sygnatura / rola |
|---|---|
| `create_broadcast.ts` | `create_broadcast(input, adminId, audit): Promise<ApiEnvelope<{ id; recipients } \| null>>`. INSERT + `writeAudit` action `'broadcast'`. `recipients` = `COUNT(users)` pasujących do audience i `blocked_at IS NULL` — informacyjnie do toastu „Wysłano do N"; **NIE zapisujemy** odbiorców. |
| `list_broadcasts_admin.ts` | `list_broadcasts_admin(cursor, limit): Promise<Page<BroadcastAdmin>>`. Historia dla admina, najnowsze pierwsze. Pola: id, audience, subject, body, createdAt, `createdByName` (null gdy konto usunięte). |
| `delete_broadcast.ts` | `delete_broadcast(id, adminId, audit): Promise<ApiEnvelope<null>>`. Twarde DELETE + `writeAudit` action `'hard_delete'`, entityType `'broadcast'`, `dataBefore`. |
| `list_broadcasts_for_user.ts` | `list_broadcasts_for_user(userId, cursor, limit): Promise<Page<AnnouncementItem>>`. Dopasowanie roli + `created_at >= u.created_at`, kursor. Każdy item niesie `isUnread` liczone względem `announcements_read_at` **sprzed** aktualizacji. Na pierwszej stronie (cursor=null) oznacza przeczytane: `UPDATE users SET announcements_read_at = NOW()`. Wzorzec jak `get_admin_thread`. |
| `count_unread_broadcasts.ts` | `count_unread_broadcasts(userId): Promise<number>`. `COUNT` ogłoszeń dla roli z `created_at > COALESCE(announcements_read_at, u.created_at)`. |

> `isUnread` per item: odczytać `announcements_read_at` raz na początku `list_broadcasts_for_user`,
> policzyć flagę dla każdego wiersza, DOPIERO POTEM (gdy cursor=null) zaktualizować znacznik na NOW().

### Endpointy

**Admin** (`backend/src/routes/admin_api.ts`, `...adminOnly`):
- `POST /api/admin/broadcasts` — `createBroadcastSchema`; zwraca `{ id, recipients }`.
- `GET /api/admin/broadcasts?cursor=&limit=` — `Page<BroadcastAdmin>`.
- `DELETE /api/admin/broadcasts/:id` — `parseId`; twarde usunięcie.

**User** (nowy router `backend/src/routes/announcements_api.ts`, montaż `/api/announcements`,
`[requireAuth, forbidAdmin]` — admin nie jest odbiorcą):
- `GET /api/announcements?cursor=&limit=` — `Page<AnnouncementItem>`; oznacza przeczytane.
- `GET /api/announcements/unread-count` — `{ count }` do plakietki.

> Uwaga na kolejność tras admina: stała ścieżka nie koliduje z `:id` (różne metody / brak
> dynamicznego prefiksu). `DELETE /broadcasts/:id` nie wchodzi w drogę `GET /broadcasts`.

## Frontend

Logika w hookach, widok w komponentach; modale z `forestModalHeaderStyles`; arrow functions;
i18n pod kluczami głównymi (żadnych stringów w JSX).

### Panel admina — `/admin/ogloszenia`

- Pozycja nawigacji „Ogłoszenia" w `pages/Admin/nav.ts` (ikona np. `Megaphone` z lucide).
- Hooki (`pages/Admin/broadcasts/`):
  - `useBroadcastCompose` — stan formularza (audience, subject, body); submit → `createBroadcast`
    → toast „Wysłano do {{count}} odbiorców"; reset; odświeżenie historii.
  - `useAdminBroadcasts` — historia przez `usePaginatedList` (kursor) + `reload` + akcja
    usunięcia (`busyId`, toast, reload).
- Widok `AdminBroadcastsPage`:
  - **Formularz wysyłki**: `Select` audience (Wszyscy / Rolnicy / Klienci) + `TextInput` temat
    + `Textarea` treść + „Wyślij ogłoszenie".
  - **Historia**: lista `BroadcastRow` (plakietka audience, temat, wycinek treści, data, autor)
    + „Usuń" → modal potwierdzenia (`forestModalHeaderStyles`). „Pokaż więcej".

### Konto użytkownika — `/konto/ogloszenia`

- Pozycja nawigacji „Ogłoszenia" z plakietką w `AccountNav`.
- `AnnouncementsBadgeContext` (kalka `UnreadMessagesContext`) — `count` + `refresh()`
  z `/api/announcements/unread-count`; **osobny** od licznika wiadomości.
- Hook `useAnnouncements` — `usePaginatedList`; po pierwszej stronie (lista oznacza przeczytane)
  woła `refresh()` plakietki (count→0). Wzorzec jak `AdminThreadView`.
- Widok `AnnouncementsPage`: lista kart ogłoszeń (temat, treść, data); item z `isUnread` dostaje
  akcent / „Nowe"; stan pusty „Brak ogłoszeń".

### Wspólne

- `api/broadcasts.ts` (admin: `createBroadcast`, `listBroadcasts`, `deleteBroadcast`)
  + `api/announcements.ts` (`listAnnouncements`, `announcementsUnreadCount`).
- Typy w `types/models.ts`: `BroadcastAudience`, `Broadcast` (widok admina), `Announcement`
  (widok usera; pola `id, subject, body, createdAt, isUnread`).
- i18n: `admin.broadcasts.*`, `announcements.*`, `api.broadcasts.*`, `api.validation.broadcast.*`,
  `admin.nav.broadcasts`, `account.nav.announcements`.
- Routing: trasa `ogloszenia` w children `/admin` oraz w children `/konto`.

## Przypadki brzegowe

- User zarejestrowany **po** ogłoszeniu → nie widzi go (`created_at >= u.created_at`).
- `announcements_read_at = NULL` → nieprzeczytane = wszystkie od rejestracji.
- Ogłoszenie **usunięte** gdy było nieprzeczytane → licznik przelicza się sam (znika z `COUNT`);
  zero osieroconych rekordów (brak tabeli odbiorców).
- `created_by = NULL` (konto admina usunięte) → historia: autor „—".
- **Pusta grupa** (np. brak rolników) → `recipients = 0`, ogłoszenie powstaje (toast „Wysłano do 0").
- Temat/treść trymowane; puste po trymie → walidacja odrzuca.
- Admin nie jest odbiorcą: `forbidAdmin` na trasach usera + rola admina nie pasuje do audience.

## Audyt

- Utworzenie → `writeAudit` action `'broadcast'`, entityType `'broadcast'`, entityId,
  `dataAfter = { audience, subject }`.
- Usunięcie → action `'hard_delete'`, entityType `'broadcast'`, `dataBefore`.

## Migracje dev (autor na innych środowiskach; implementer na dev)

1. `CREATE TABLE broadcasts (...)` — wg modelu wyżej.
2. `ALTER TABLE users ADD COLUMN announcements_read_at TIMESTAMP NULL`.
3. `ALTER TABLE audit_log MODIFY action ENUM(... , 'broadcast')` — jedna nowa wartość
   (usunięcie reużywa istniejącego `'hard_delete'`).

## Testy

- **Backend** (integracyjne na dev, wzorzec `query/reports/__test`): `createBroadcastSchema`;
  `create_broadcast` (audyt + `recipients`); `list_broadcasts_for_user` (filtr roli + filtr
  rejestracji — user nie widzi ogłoszeń sprzed konta); `count_unread_broadcasts` + oznaczanie
  przeczytanych; `delete_broadcast`.
- **Frontend** (wzorce z repo): `useAnnouncements` (oznacza przeczytane + refresh plakietki),
  `BroadcastRow` render, walidacja formularza wysyłki, plakietka.

## Świadomie POZA zakresem (YAGNI)

Odpowiedzi (jednokierunkowe), edycja wysłanego ogłoszenia, statystyki / śledzenie per-odbiorca,
planowanie wysyłki na później, szablony, realtime, ręczny wybór odbiorców, formatowanie /
załączniki, broadcast do dynamicznych grup.

## Reużycie (zero nowej infrastruktury)

`usePaginatedList` + `lib/cursor`, `ApiEnvelope` (`ok`/`fail`), strażniki `adminOnly` /
`forbidAdmin`, `writeAudit`, `forestModalHeaderStyles`, wzorzec `UnreadMessagesContext` /
`AccountNav` plakietki, `parseId`/`decodeCursor`.

## Domknięcie

Punkt 3 sprowadza się do jednego nowego bytu (`broadcasts`) + lekkiego znacznika przeczytań,
bo całą część 1:1 i skrzynkę dostarczył moduł A. Po implementacji w roadmapie panelu zostają
Punkt 4 (Podgląd audit logu) i Punkt 5 (Statystyki).

Zob. plan ogólny `plans/2026-06-22-panel-admina-plan-ogolny.md`, spec modułu A
`specs/2026-06-23-panel-admina-02a-rozmowy-z-administracja-design.md`.
