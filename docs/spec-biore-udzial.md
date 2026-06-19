# Spec: „Biorę udział" (Podsystem B — uczestnictwo w wydarzeniach)

**Data:** 2026-06-19
**Status:** spec / do akceptacji autora
**Roadmapa:** `docs/roadmap-wydarzenia.md` → zadanie 3

Zastępuje mocka uczestnictwa (`frontend/src/api/__mocks/events.mock.ts`) realnym mechanizmem
dołączania do wydarzeń. Domyka boks „Biorę udział" na publicznej stronie wydarzenia (dziś
statyczny placeholder `EventAttend`) oraz zakładkę „Biorę udział" w panelu konta.

---

## Decyzje produktowe (ustalone z autorem)

1. **Dołączyć może każdy** — także użytkownik **niezalogowany** (bez konta). Brak gate'u logowania.
2. **Tylko raz.** Zalogowany — raz na wydarzenie (po `user_id`). Anonim — raz na przeglądarkę
   (po `anon_token` z localStorage).
3. **Rezygnacja możliwa** — przycisk to **toggle** dołącz/zrezygnuj.
4. **Nie pokazujemy nigdzie pełnej listy „kto się zapisał".** Jedyne miejsce z uczestnikami to
   boks na publicznej stronie wydarzenia: **ostatnich 5 zapisanych** (awatary) + licznik.
5. **Awatary w boksie:** zalogowany uczestnik → realne zdjęcie profilowe + `display_name`;
   uczestnik anonimowy → dekoracyjna grafika (emoji jak w makiecie `theme/wydarzenie.html`).
6. **Organizator może dołączyć do własnego wydarzenia** — bez wyjątków („każdy"). Rekomendacja
   przyjęta; brak specjalnego traktowania organizatora.
7. **Poza zakresem:** publiczny katalog `/wydarzenia` (nadal placeholder, osobno); ekran/lista
   tożsamości uczestników (świadomie nie powstaje).

---

## Model danych

Nowa tabela `event_attendees` (w `backend/db/schema.sql`; w bazie dev zakładana przez `ALTER`/`CREATE`):

```sql
CREATE TABLE event_attendees (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id    BIGINT UNSIGNED NOT NULL,
  user_id     BIGINT UNSIGNED NULL,            -- zalogowany uczestnik (NULL = anonim)
  anon_token  CHAR(36)        NULL,            -- uuid z localStorage (NULL = zalogowany)
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_attendees_event FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
  CONSTRAINT fk_attendees_user  FOREIGN KEY (user_id)  REFERENCES users  (id) ON DELETE CASCADE,
  UNIQUE KEY uq_attendees_user  (event_id, user_id),   -- zalogowany raz na wydarzenie
  UNIQUE KEY uq_attendees_token (event_id, anon_token),-- anonim raz na token
  KEY idx_attendees_event_created (event_id, created_at) -- „ostatnich 5" + COUNT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

**Uwaga o NULL w unikatach:** MySQL traktuje wiele `NULL` w kolumnie z `UNIQUE` jako wartości
różne, więc `uq_attendees_user` nie blokuje wielu wierszy anonimowych (`user_id = NULL`), a
`uq_attendees_token` nie blokuje wielu wierszy zalogowanych (`anon_token = NULL`). Każdy unikat
pilnuje „raz" tylko w swoim wariancie. **Dokładnie jedno** z `user_id`/`anon_token` jest wypełnione
— pilnuje aplikacja (zapytania `join`), bez CHECK (spójnie z `reservations`/`reviews`).

**CASCADE:** usunięcie wydarzenia lub konta usuwa powiązane wpisy uczestnictwa.

---

## Backend

### Middleware `optionalAuth`
Nowy w `backend/src/middleware/require-auth.ts`. Czyta `Authorization: Bearer <access>` jak
`requireAuth`, ale **brak/niepoprawny token nie blokuje** — po prostu `req.user` zostaje
niezdefiniowane i żądanie leci dalej. Potrzebne, bo anonim też dołącza.

### Endpointy (publiczne — `publicApi`, bo anonim ma dostęp)

| Metoda | Ścieżka | Auth | Działanie |
|---|---|---|---|
| `POST` | `/api/public/events/:id/attendees` | `optionalAuth` | Dołącz. Zalogowany → zapis po `user_id`; anonim → po `anon_token` (z body). **Idempotentne** (`INSERT … ON DUPLICATE KEY UPDATE id=id` lub `INSERT IGNORE`). 404 gdy wydarzenie nie istnieje/ukryte. Zwraca świeże podsumowanie uczestnictwa. |
| `DELETE` | `/api/public/events/:id/attendees` | `optionalAuth` | Zrezygnuj. Zalogowany → kasuje po `user_id`; anonim → po `token` (query/body). Zwraca świeże podsumowanie. |
| `GET` | `/api/public/events/:id` (rozszerzony) | `optionalAuth` + opcjonalny `?token=` | Dotychczasowe szczegóły **plus** pola uczestnictwa (niżej). |

**Walidacja tokenu:** `anon_token` to UUID v4 (format `CHAR(36)`); backend waliduje kształt
(np. regex/Zod) i odrzuca śmieci 400. Dla zalogowanego token z body jest ignorowany (priorytet
ma `user_id`).

### Rozszerzenie `get_public_event` (i typu `PublicEventDetail`)
Dokładamy:
- `attendeeCount: number` — `COUNT(*)` z `event_attendees` dla wydarzenia.
- `attendeesPreview: { displayName: string | null; avatarUrl: string | null }[]` — **do 5**
  najnowszych (`ORDER BY created_at DESC LIMIT 5`). Zalogowany → realne `display_name` + `avatar_url`
  (JOIN users); anonim → `{ displayName: null, avatarUrl: null }` (front renderuje emoji).
- `youAttend: boolean` — czy bieżący odbiorca już dołączył: po `user_id` (zalogowany) lub po
  przekazanym `?token=` (anonim). Bez kontekstu (brak auth i brak tokenu) → `false`.

### Nowe zapytania (`backend/src/query/events/`)
- `join_event.ts` — insert idempotentny (po `user_id` lub `token`); zwraca podsumowanie.
- `leave_event.ts` — delete po `user_id`/`token`; zwraca podsumowanie.
- `list_attending_events.ts` — wydarzenia danego `user_id` (zakładka panelu), kształt jak
  `list_my_events` (reuse `event_select`/`mapEventRow`), `JOIN event_attendees ON … WHERE user_id = :me`,
  tylko widoczne (`hidden_at IS NULL`), sort wg daty rosnąco.
- Pomocnicze `event_attendance.ts` (lub w `get_public_event`): `attendeeCount`, `attendeesPreview`,
  `youAttend` — żeby nie duplikować w GET/POST/DELETE.

### Endpoint panelu
- `GET /api/events/attending` (`requireAuth`) → lista wydarzeń, w których zalogowany bierze udział.
  (Dostępne dla klienta i rolnika; rolnik ma to w zakładce obok „Organizuję".)

---

## Frontend

### localStorage
Util `frontend/src/core/anonToken.ts` (lub `core/storage/`): `getAnonToken()` — czyta klucz
`pzp.eventAttendToken`; gdy brak, generuje UUID v4 (`crypto.randomUUID()`) i zapisuje. Token służy
**tylko** anonimowi. Stan przycisku zawsze pochodzi z serwera (`youAttend`), więc nie trzymamy
listy id-ków w localStorage.

### API (`frontend/src/api/events.ts`)
- `joinEvent(id, token?)` → `POST …/attendees`.
- `leaveEvent(id, token?)` → `DELETE …/attendees`.
- `getAttendingEvents()` → `GET /api/events/attending` (`MyEvent[]`-podobny kształt, bez `hidden`).
- `getPublicEvent` — przy wywołaniu dokleja `?token=` (gdy anonim) i przekazuje access token,
  żeby `youAttend`/preview były policzone.

### Boks udziału — `EventAttend` (podpięcie placeholdera)
Logika w hooku `useEventAttend(eventId, initial)`:
- Stan: `count`, `preview`, `youAttend`, `submitting`.
- `toggle()` — gdy `youAttend` → `leaveEvent`, inaczej `joinEvent`; po sukcesie aktualizuje stan
  ze świeżego podsumowania. Bez gate'u logowania (anonim używa tokenu z localStorage).
- Widok: rząd awatarów (≤5) — realny `Avatar` (zdjęcie) gdy `displayName != null`, w przeciwnym
  razie dekoracyjne emoji po indeksie (zestaw z makiety). `count > 5` → kafel „+N". Licznik
  „N osób bierze udział" (odmiana `count_one/few/many`). Przycisk: „Biorę udział →" / po dołączeniu
  „Bierzesz udział ✓ — Zrezygnuj". Nota „Wstęp wolny…" bez zmian.

### Zakładka „Biorę udział" w panelu
- `useEvents` przestaje używać mocka — pobiera `getAttendingEvents()`.
- Karta **tylko do odczytu** (cover, tytuł, data, organizator) → klik na publiczną stronę
  (`buildEventPath`). Wariant bez akcji właściciela (w odróżnieniu od „Organizuję"). Stary
  `EventCard` + mockowy typ `Event` (`startsAt`/`locationName`) zostają zastąpione kształtem
  realnym (`event_date`/cover). Mock `events.mock.ts` usuwany.

---

## Testy
- **Backend:**
  - `join_event`/`leave_event` — idempotencja (podwójny POST nie dubluje), poprawny `COUNT`,
    rozdział user vs token, 404 dla ukrytego/nieistniejącego.
  - `attendeesPreview` — limit 5, kolejność malejąca po `created_at`, anonim → null-e.
  - `list_attending_events` — tylko wydarzenia z udziałem usera, tylko widoczne, sort.
  - walidacja tokenu (zły UUID → 400).
- **Frontend:**
  - `anonToken` — generuje i utrwala ten sam token.
  - (opcjonalnie) `useEventAttend` — toggle aktualizuje `youAttend`/`count`.

---

## Pliki (orientacyjnie)
**Nowe (backend):** `middleware` rozszerzenie o `optionalAuth`; `query/events/join_event.ts`,
`leave_event.ts`, `list_attending_events.ts`, `event_attendance.ts`; testy w `query/events/__test/`.
**Zmiany (backend):** `db/schema.sql` (+tabela), `routes/public_api.ts` (+2 trasy, rozszerzony GET),
`routes/events_api.ts` (+`/attending`), `query/events/get_public_event.ts` (+pola uczestnictwa),
`config/schemas.ts` (schemat tokenu).
**Nowe (frontend):** `core/anonToken.ts`, `pages/Events/useEventAttend.ts`.
**Zmiany (frontend):** `api/events.ts`, `types/models.ts` (`PublicEventDetail` + kształt listy
„attending"), `pages/Events/detail/EventAttend.tsx` (podpięcie), `pages/Account/events/useEvents.ts`
+ widok zakładki + karta read-only; usunięcie `api/__mocks/events.mock.ts`.

---

## Migracja bazy dev
Po akceptacji: `CREATE TABLE event_attendees …` na bazie `prosto_z_pola_dev` (analogicznie jak
`events.hidden_at` w zadaniu 1) + dopisanie tabeli do `schema.sql`.
