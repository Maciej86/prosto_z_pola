# Spec: zarządzanie „Organizuję" (zadanie 1 z roadmapy)

**Data:** 2026-06-19
**Status:** ZAIMPLEMENTOWANE 2026-06-19 (subagent-driven, recenzja końcowa: gotowe do merge).
Pozostaje: migracja bazy dev (`ALTER TABLE`) + weryfikacja `curl`/wizualna + commit (autor).
**Roadmapa:** `docs/roadmap-wydarzenia.md` — zadanie 1. Bazuje na `docs/spec-zapis-wydarzenia.md`.

## 1. Cel i zakres

Zakładka **„Organizuję"** (`/konto/wydarzenia`) staje się listą zarządczą na wzór listy ofert
rolnika (`OffersList.tsx`): każda karta ma stopkę z akcjami **Edytuj / Ukryj / Usuń**. Dochodzi
edycja wydarzenia, miękkie ukrywanie (`hidden_at`) i twarde usunięcie — wszystko tylko dla
zalogowanego rolnika i tylko na **własnych** wydarzeniach.

### Poza zakresem (inne zadania roadmapy)
- **„Podgląd"** i publiczna strona wydarzenia `/wydarzenia/<slug>-<id>` → **zadanie 2**.
  W tym zadaniu stopka ma tylko Edytuj / Ukryj / Usuń.
- **Filtrowanie ukrytych** (`hidden_at IS NULL`) na publicznej liście → **zadanie 2** (kolumnę
  i akcję robimy tu; publiczna lista jeszcze nie istnieje).
- **„Biorę udział"** (uczestnictwo) → **zadanie 3** (zostaje na mocku).
- **Walidacja pól obowiązkowych** (opis, zdjęcie) i placeholdery harmonogramu → **zadanie 4**.

## 2. Decyzje (potwierdzone z autorem)

- **„Ukryj" = kolumna `hidden_at TIMESTAMP NULL`** (nie `status ENUM`). `NULL` = widoczne,
  data = ukryte. Ukryte wydarzenie **znika z publicznej listy** (zad. 2), ale **zostaje w panelu**
  „Organizuję" z badge'em „Ukryte" i akcją „Pokaż".
- **„Podgląd" odłożony do zadania 2** — w zad. 1 stopka: Edytuj / Ukryj / Usuń.
- **Karta — wariant B (pośredni):** obecna karta + miniatura `cover_url` + badge „Ukryte" +
  stopka z akcjami. Bez renderowania pełnego harmonogramu w karcie.
- **Audyt bez zmiany ENUM-a** `audit_log.action` (ma już potrzebne wartości): edycja = `update`,
  Ukryj = `archive`, Pokaż = `restore`, Usuń = `hard_delete`.
- **Edycja re-używa `createEventSchema`** (te same reguły co tworzenie) oraz `EventForm`/`useEventForm`
  (tryb edycji wg `id` z trasy — wzór `useOfferForm`).

## 3. Schemat — zmiana tabeli `events` (`backend/db/schema.sql`)

Nowa kolumna:

```sql
hidden_at TIMESTAMP NULL DEFAULT NULL  -- NULL = widoczne; data = ukryte („Ukryj")
```

> Migracja dev: odtworzenie ze `schema.sql`. Prod:
> `ALTER TABLE events ADD COLUMN hidden_at TIMESTAMP NULL DEFAULT NULL AFTER schedule;`
> Bez indeksu (filtr wejdzie w zad. 2; wolumen mały).

## 4. Backend

Wszystkie trasy: `farmerOnly = [requireAuth, requireFarmer]` + **guard własności**
(`WHERE id = :id AND organizer_id = :me`). Gdy wiersz nie należy do usera lub nie istnieje →
koperta błędu (`fail('api.events.notFound')`, HTTP 404), nie 500.

### Trasy — `backend/src/routes/events_api.ts`

| Endpoint | Query | Audyt | Sukces |
|---|---|---|---|
| `GET /api/events/:id` | `get_my_event` | — | `ok('', EventEditData)` |
| `PATCH /api/events/:id` | `update_event` | `update` | `ok('api.events.updated')` |
| `PATCH /api/events/:id/hide` | `set_event_hidden(true)` | `archive` | `ok('api.events.hidden')` |
| `PATCH /api/events/:id/show` | `set_event_hidden(false)` | `restore` | `ok('api.events.shown')` |
| `DELETE /api/events/:id` | `delete_event` | `hard_delete` | `ok('api.events.deleted')` |

- `PATCH /:id` — `createEventSchema.safeParse(req.body)`; przy błędzie `400 fail('api.validation.failed', { fields })`;
  guard własności zdjęć (`isOwnedPhotoUrl`); `update_event(id, data, ctx)`.
- Pomocnik `ctxFrom(req)` (jak w `offers_api`) — `{ organizerId, userEmail: null, ip, userAgent }`.

### Query — `backend/src/query/events/`

- **`get_my_event.ts`** — `SELECT … WHERE id=:id AND organizer_id=:me`. Zwraca `EventEditData`
  (kształt pod formularz):
  `{ name, description, photos, date, timeFrom, timeTo, scheduleMode, schedule }`,
  gdzie `photos = cover_url ? [cover_url] : []`, `schedule = JSON.parse(schedule)`,
  data formatowana jak w `list_my_events` (`%Y-%m-%d`). **Godziny `null → ''`** (puste pole),
  bo `EventInput.timeFrom/timeTo` są `string`, nie `string | null` — formularz oczekuje `''`.
  Zwraca `null`, gdy brak/nie-własne (→ trasa 404 `notFound`).
- **`update_event.ts`** — `UPDATE events SET … WHERE id=:id AND organizer_id=:me`; sanityzacja
  `description` (ten sam helper co tworzenie), `schedule` jako `JSON.stringify`,
  `cover_url = photos[0] ?? null`. Gdy `affectedRows = 0` → `fail('api.events.notFound')`.
  Audyt `update`. Zwraca `ok('api.events.updated', { id })`.
- **`set_event_hidden.ts`** — `UPDATE events SET hidden_at = :val WHERE id=:id AND organizer_id=:me`
  (`val = NOW()` lub `NULL`); `affectedRows = 0` → `notFound`. Audyt `archive`/`restore`.
- **`delete_event.ts`** — `DELETE FROM events WHERE id=:id AND organizer_id=:me`; `affectedRows = 0`
  → `notFound`. Audyt `hard_delete`. Zwraca `ok('api.events.deleted')`.
- **`list_my_events.ts`** (zmiana) — dołożyć do SELECT-a `e.cover_url AS coverUrl` oraz
  `(e.hidden_at IS NOT NULL) AS hidden`; mapper rozszerza `EventListItem` o `coverUrl`, `hidden`.
  **Bez filtra** `hidden_at` — panel pokazuje też ukryte.

## 5. Frontend

### API — `frontend/src/api/events.ts`
Mutacje przez **`apiSend('PATCH'|'DELETE', path, body?)`** (jak `api/offers.ts` — klient nie ma
osobnych `apiPatch`/`apiDelete`; `apiSend` zwraca całą kopertę, body opcjonalne):
- `getMyEvent = (id) => apiGet<EventEditData>('/api/events/' + id)`
- `updateEvent = (id, input) => apiSend<{ id: number }>('PATCH', '/api/events/' + id, input)`
- `hideEvent = (id) => apiSend('PATCH', '/api/events/' + id + '/hide')` (bez body)
- `showEvent = (id) => apiSend('PATCH', '/api/events/' + id + '/show')` (bez body)
- `deleteEvent = (id) => apiSend<null>('DELETE', '/api/events/' + id)`
- `getMyEvents` zwraca teraz `MyEvent[]` (typ niżej).
- `EventEditData` = `EventInput` (kształt formularza) — re-użycie istniejącego typu.

### Typy — `frontend/src/types/models.ts`
- `MyEvent` = `Event` + `coverUrl: string | null` + `hidden: boolean` (lista „Organizuję").
- „Biorę udział" zostaje na `Event`.

### Hooki
- **`useMyEvents.ts`** (nowy, wzór `useMyOffers`): `{ events, loading, errorKey, hide, show, remove, reload }`.
  Akcje wołają API, na sukces `reload()` + notyfikacja; błąd → notyfikacja, rzut dalej (modal zostaje
  otwarty — wzór z ofert). Przejmuje logikę „Organizuję" z `useEvents`.
- **`useEvents.ts`** — zostaje dla „Biorę udział" (mock) + ewentualnie kompozycja; „Organizuję"
  idzie przez `useMyEvents`.
- **`useEventForm.ts`** (zmiana) — czyta `id` z `useParams`. Jest `id` → na starcie `getMyEvent(id)`
  + prefill (`form.setValues`); `submit` robi `updateEvent(id, payload)`. Brak `id` → `createEvent`
  (jak dziś). Eksportuje `isEdit`. Sukces → `navigate('/konto/wydarzenia')`.

### Komponenty
- **Lista „Organizuję"** — komponent na wzór `OffersList` (np. `MyEventsList.tsx`) używający `useMyEvents`:
  loader / pusta lista / lista kart. Renderowany w zakładce „Organizuję" w `EventsPage`.
- **Karta (wariant B)** — obecny układ + miniatura `coverUrl` (jeśli jest) + badge „Ukryte"
  (gdy `hidden`) + stopka `Card.Section` z przyciskami:
  - **Edytuj** — `component={Link}` `to={'/konto/wydarzenia/' + id + '/edytuj'}`.
  - **Ukryj / Pokaż** — toggle wg `hidden`; „Ukryj" przez modal potwierdzenia, „Pokaż" od razu
    (jak `restore` w ofertach).
  - **Usuń** — modal potwierdzenia.
  - Modale na **`forestModalHeaderStyles`** (wymóg CLAUDE.md — wspólny zielony nagłówek).

### Trasa — `frontend/src/core/router.tsx`
- Dodać `{ path: 'wydarzenia/:id/edytuj', element: <RequireFarmer><EventForm /></RequireFarmer> }`
  (obok `wydarzenia/nowe`).

### i18n — `frontend/src/core/locale/locale.ts`
- `account.events.list.*`: `edit, hide, show, delete, hiddenBadge`, `hideConfirm.{title,body,confirm}`,
  `deleteConfirm.{title,body,confirm}`, `cancel` (wzór `offers.list.*`).
- `api.events.*`: `updated, hidden, shown, deleted, notFound` (+ istniejące `created`).

## 6. Pliki

**Backend — nowe:**
- `backend/src/query/events/get_my_event.ts`
- `backend/src/query/events/update_event.ts`
- `backend/src/query/events/set_event_hidden.ts`
- `backend/src/query/events/delete_event.ts`

**Backend — zmiana:**
- `backend/db/schema.sql` — kolumna `hidden_at`
- `backend/src/routes/events_api.ts` — 5 nowych tras
- `backend/src/query/events/list_my_events.ts` — `coverUrl`, `hidden`
- `backend/src/query/events/event_select.ts` — `EventListItem` o `coverUrl`, `hidden`

**Frontend — nowe:**
- `frontend/src/pages/Account/events/useMyEvents.ts`
- `frontend/src/pages/Account/events/MyEventsList.tsx` (lista + karta zarządcza)

**Frontend — zmiana:**
- `frontend/src/api/events.ts` — nowe wywołania, `getMyEvents → MyEvent[]`
- `frontend/src/types/models.ts` — typ `MyEvent`
- `frontend/src/pages/Account/events/useEventForm.ts` — tryb edycji
- `frontend/src/pages/Account/events/useEvents.ts` — „Organizuję" przez `useMyEvents`
- `frontend/src/pages/Account/events/EventsPage.tsx` — zakładka „Organizuję" → `MyEventsList`
- `frontend/src/core/router.tsx` — trasa `wydarzenia/:id/edytuj`
- `frontend/src/core/locale/locale.ts` — klucze akcji i komunikatów

## 7. Walidacja wykonania

- **Backend:** `tsc -b`; ręczny `curl`: edycja (sukces + błędne pola), hide/show (badge), delete,
  oraz **próba na cudzym `id`** → `notFound` (404), nie modyfikuje cudzego wiersza.
- **Frontend:** `tsc -b`, `npm run lint`, `npm test`, `npm run build` — PASS. Test `useEventForm`
  rozszerzony o gałąź edycji (mock `getMyEvent`/`updateEvent`).
- **Wizualnie (autor):** edycja zapisuje zmiany i wraca na listę; „Ukryj" → badge „Ukryte",
  wydarzenie zostaje w panelu; „Pokaż" wraca do widocznego; „Usuń" po potwierdzeniu znika.

## 8. Uwagi

- Konto klienta nie ma dostępu do żadnej z tras (`requireFarmer`) — spójnie z ofertami i zapisem.
- Guard własności jest **w klauzuli SQL** (`AND organizer_id = :me`), nie tylko w warstwie API —
  cudze `id` nie modyfikuje niczego (`affectedRows = 0` → `notFound`).
- Git: commit po stronie autora (Claude nie commituje).
