# Spec: zapis wydarzenia + lista „Organizuję" (Podsystem A)

**Data:** 2026-06-18
**Status:** zaakceptowany design, do implementacji

## 1. Cel i zakres

Pełna persystencja **tworzenia wydarzenia** przez rolnika: schemat bazy, walidacja
backendowa (Zod), zapis (`POST /api/events`), audyt, podpięcie `submit` formularza, oraz
odczyt zakładki **Organizuję** z bazy (`GET /api/events/mine`). Po zapisie wydarzenie od razu
widać w panelu rolnika.

### Poza zakresem (→ Podsystem B, osobny etap)
- Uczestnictwo: tabela `event_attendees`, zapis/wypis na wydarzenie, zakładka „Biorę udział"
  (na teraz pusta/mock).
- Publiczna lista wydarzeń `/wydarzenia` (dziś placeholder — zostaje).
- Edycja i usuwanie wydarzenia; widok szczegółów wydarzenia; przebudowa `EventCard` pod
  harmonogram/zdjęcie.

## 2. Decyzje (potwierdzone z autorem)

- **Harmonogram:** kolumna `JSON` + `schedule_mode ENUM` (nie osobna tabela).
- **Zakres:** zapis + odczyt zakładki „Organizuję" (nie „Biorę udział").
- **Czasy** `time_from`/`time_to` opcjonalne; `title` i `event_date` wymagane.
- **Brak kolumny `status`** w MVP (przeszłe/nadchodzące wynika z `event_date`).
- **Brak lokalizacji** (formularz jej nie zbiera).
- **Harmonogram i `cover_url` zapisujemy**, ale lista/`EventCard` ich na razie nie wyświetla.
- **Audyt:** używamy istniejącej akcji `create` z `entityType: 'event'` — bez zmiany ENUM-a
  `audit_log`.
- **Puste wiersze harmonogramu** (bez `text` po trim) — odsiewane przed zapisem, nawet jeśli
  mają wybraną godzinę.

## 3. Schemat — nowa tabela `events` (`backend/db/schema.sql`)

```sql
CREATE TABLE events (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  organizer_id  BIGINT UNSIGNED NOT NULL,                    -- rolnik-organizator
  title         VARCHAR(120)    NOT NULL,
  description   TEXT            NULL,                         -- sanityzowany HTML (jak offers)
  cover_url     VARCHAR(500)    NULL,                         -- jedno zdjęcie (photos[0])
  event_date    DATE            NOT NULL,
  time_from     TIME            NULL,
  time_to       TIME            NULL,
  schedule_mode ENUM('timed','loose') NOT NULL DEFAULT 'timed',
  schedule      JSON            NOT NULL,                     -- [] lub [{time,text}, …] (max 10, bez pustych)
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_events_organizer FOREIGN KEY (organizer_id)
      REFERENCES users (id) ON DELETE CASCADE,
  KEY idx_events_organizer_date (organizer_id, event_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

> Migracja: dev odtwarza ze `schema.sql`; dla prod `CREATE TABLE` jak wyżej.

## 4. Walidacja (Zod) — wejście `POST /api/events`

Kształt wejścia (z formularza): `{ name, description, photos, date, timeFrom, timeTo, scheduleMode, schedule }`.

- `name`: `string`, trim, **wymagane**, długość 2–120 → kolumna `title`.
- `date`: `string` `YYYY-MM-DD`, **wymagane**, poprawna data kalendarzowa.
- `timeFrom`, `timeTo`: opcjonalne (`''`/brak = null); jeśli podane → format `HH:MM` (24h);
  gdy **obie** podane → `timeTo > timeFrom` (błąd na `timeTo`).
- `description`: opcjonalne, `string` max 20000, nullable; sanityzacja HTML przy zapisie.
- `photos`: `string[]` długości 0–1; jeśli niepusta → każdy URL przechodzi `isOwnedPhotoUrl`
  (własność uploadu zalogowanego), inaczej błąd `api.validation.event.photoOwnership`.
  `cover_url = photos[0] ?? null`.
- `scheduleMode`: `'timed' | 'loose'`.
- `schedule`: tablica `{ time: string; text: string }`. Transformacja przed zapisem:
  1. odrzuć pozycje z pustym `text` (po trim),
  2. w trybie `loose` ustaw `time = ''` w każdej pozycji,
  3. w trybie `timed` `time` opcjonalny; jeśli niepusty → musi być `HH:MM`,
  4. po odsianiu liczba pozycji ≤ 10 (więcej → błąd `api.validation.event.scheduleMax`).

Błędy pól mapowane przez `validationFields(zodError)` na `{ fields: { pole: 'klucz.tłum' } }`
(wzorzec z ofert). Reguły między-polowe (`timeTo>timeFrom`) przez `superRefine` z `path`.

Schematy w `backend/src/config/schemas.ts` (obok `offerObject`): `createEventSchema`.

## 5. Backend

### Trasa — `backend/src/routes/events_api.ts`
- `const farmerOnly = [requireAuth, requireFarmer];`
- `POST /api/events` — `createEventSchema.safeParse(req.body)`; przy błędzie
  `400 fail('api.validation.failed', { fields })`; guard własności zdjęć; wołanie
  `create_event(data, { organizerId, ip, userAgent })`; `201` z `{ id }` lub `400` z envelope.
- `GET /api/events/mine` — `list_my_events(organizerId)` → `ok('', Event[])`.
- Montaż trasy w aplikacji jak pozostałe API (per-route guard, kolejność montowania
  nieistotna — wzorzec z `offersApi`).

### Query — `backend/src/query/events/`
- `create_event.ts`:
  - sanityzacja `description` (ten sam helper co oferty),
  - `INSERT INTO events (...) VALUES (...)` z nazwanymi parametrami; `schedule` zapisywane
    jako string JSON (`JSON.stringify(items)`); `cover_url = photos[0] ?? null`,
  - `writeAudit({ userId: organizerId, action: 'create', entityType: 'event', entityId: id, ip, userAgent })`,
  - zwraca `ok('api.events.created', { id })`.
- `list_my_events.ts`:
  - `SELECT e.*, COALESCE(NULLIF(u.farm_name,''), u.display_name) AS organizerName
     FROM events e JOIN users u ON u.id = e.organizer_id
     WHERE e.organizer_id = :me ORDER BY e.event_date ASC, e.id ASC`,
  - mapowanie wiersza → model `Event` (sekcja 6).
- `event_select.ts` (opcjonalnie): wspólny typ wiersza + mapper, jeśli upraszcza.

## 6. Mapowanie odczytu → model `Event` (frontend `types/models.ts`)

Model `Event = { id, title, description, startsAt, endsAt, locationName, organizerId, organizerName }`.
Z wiersza `events`:
- `startsAt = "{event_date}T{time_from ?? '00:00'}:00"` (czas lokalny, bez konwersji TZ),
- `endsAt = time_to ? "{event_date}T{time_to}:00" : null`,
- `title = title`, `description = description`,
- `organizerId = organizer_id`, `organizerName = COALESCE(farm_name, display_name)`,
- `locationName = null`.

`event_date` z mysql2 może wracać jako `Date` lub `string` — normalizujemy do `YYYY-MM-DD`
**TZ-bezpiecznie** (NIE `toISOString()`, bo przy ujemnej strefie przesuwa dzień): albo
wymuszamy string SELECT-em `DATE_FORMAT(e.event_date, '%Y-%m-%d')`, albo składamy z lokalnych
części `Date`. `time_from`/`time_to` wracają jako `HH:MM:SS` — przycinamy do `HH:MM`
(np. `DATE_FORMAT(e.time_from, '%H:%i')` w SELECT-cie, co od razu daje gotowy format).

## 7. Frontend

- **`frontend/src/api/events.ts`** (nowy):
  - typ wejścia `EventInput` (kształt `EventFormValues` bez pól tylko-UI),
  - `createEvent = (input: EventInput) => apiPost<{ id: number }>('/api/events', input)`,
  - `getMyEvents = () => apiGet<Event[]>('/api/events/mine')`.
- **`useEventForm.ts`** — `submit` przestaje być zaślepką:
  - buduje payload z `form.values`,
  - `createEvent(payload)`; sukces → `notifications.show` (sukces) + `navigate('/konto/wydarzenia')`,
  - błąd `ApiError` z `fields` → `form.setErrors(mapFields(...))`; inny błąd → notyfikacja ogólna.
  - (Hook dostaje `useNavigate` + `useTk`, wzorzec z `useOfferForm`.)
- **`useEvents.ts`** — zakładka **Organizuję**: `getMyEvents()` zamiast
  `fetchOrganizedEvents` (mock). Zakładka **Biorę udział**: zostaje na mocku/pustej liście
  (Podsystem B). Stan ładowania/błędu jak dotąd.
- **i18n** (`locale.ts`): backend zwraca tylko **klucze** w `ApiEnvelope` (jak oferty,
  np. `ok('api.events.created')`), a tłumaczy je front przez istniejący mechanizm `tk`.
  Dodać do słownika frontu (sekcja `api.*`): `api.events.created` oraz klucze walidacji
  `api.validation.event.photoOwnership`, `api.validation.event.scheduleMax` (i ewentualne
  klucze błędów pól zwracane w `fields`). Żadnego osobnego słownika po stronie backendu —
  zgodnie z obecnym wzorcem ofert.

## 8. Pliki

**Backend — nowe:**
- `backend/src/routes/events_api.ts`
- `backend/src/query/events/create_event.ts`
- `backend/src/query/events/list_my_events.ts`
- `backend/src/query/events/event_select.ts` (opcjonalny wspólny mapper/typ)
- `backend/src/config/__test/` — testy walidacji `createEventSchema` (odsiew pustych wierszy,
  `timeTo>timeFrom`, limit 10, wymagane pola)

**Backend — zmiana:**
- `backend/db/schema.sql` — tabela `events`
- `backend/src/config/schemas.ts` — `createEventSchema`
- miejsce montażu tras API (gdzie montowane jest `offersApi`) — dołożyć `eventsApi`

**Frontend — nowe:**
- `frontend/src/api/events.ts`

**Frontend — zmiana:**
- `frontend/src/pages/Account/events/useEventForm.ts` — realny `submit`
- `frontend/src/pages/Account/events/useEvents.ts` — „Organizuję" z API
- `frontend/src/core/locale/locale.ts` — komunikaty/klucze błędów
- (jeśli trzeba) `frontend/src/types/models.ts` — typ `EventInput` lub re-export

## 9. Walidacja wykonania

- Backend: testy Zod (`createEventSchema`) zielone; `tsc -b` + (jeśli jest) lint; ręczny
  `curl` `POST /api/events` (sukces + przypadki błędne).
- Frontend: `tsc -b`, `npm run lint`, `npm test`, `npm run build` — wszystko PASS.
- Wizualnie (autor): utworzenie wydarzenia → pojawia się w zakładce „Organizuję"; puste
  wiersze harmonogramu (godzina bez treści) nie są zapisywane; walidacja błędów pól działa.

## 10. Uwagi

- Konto klienta nie ma dostępu do `POST /api/events` ani `GET /api/events/mine`
  (`requireFarmer`) — spójnie z ochroną ofert.
- `submit` w formularzu warto przy okazji podpiąć pod `form.onSubmit(...)` (Enter + walidacja
  Mantine), ale to detal implementacyjny.
- Git: commit po stronie autora (Claude nie commituje).
