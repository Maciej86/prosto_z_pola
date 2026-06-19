# Spec: publiczna strona wydarzenia (zadanie 2 z roadmapy)

**Data:** 2026-06-19
**Status:** ZAIMPLEMENTOWANE 2026-06-19 (subagent-driven, recenzja końcowa: gotowe do merge).
Pozostaje: weryfikacja wizualna (autor) + commit. Bez migracji bazy (lokalizacja z profilu organizatora).
**Roadmapa:** `docs/roadmap-wydarzenia.md` — zadanie 2. Po zadaniu 1 (`docs/spec-zarzadzanie-organizuje.md`).

## 1. Cel i zakres

Publiczna (bez logowania) strona pojedynczego wydarzenia pod adresem
`/wydarzenia/<tytuł-slug>-<id>` (wzór strony gospodarstwa). Domyka „Podgląd" z panelu rolnika
(zadanie 1) — przycisk w `MyEventsList` przenosi na tę stronę. Strona pokazuje: hero (zdjęcie +
data + tytuł + organizator + godziny), opis + harmonogram, mapę z lokalizacją organizatora
(„Wyznacz trasę"), kartę gospodarza oraz aktywne oferty organizatora.

### Poza zakresem (inne zadania / brak danych)
- **Publiczna lista** `/wydarzenia` — zostaje placeholderem (osobny etap).
- **„Biorę udział"** (uczestnictwo, licznik) → **zadanie 3** (Podsystem B).
- **„Dobrze wiedzieć"** (wstęp/płatność/co zabrać) — brak tych pól w modelu, pomijamy.
- Walidacja pól obowiązkowych + placeholdery harmonogramu → **zadanie 4**.

## 2. Decyzje (potwierdzone z autorem)

- **Zakres: tylko strona szczegółów** (opcja A), bez zasilania publicznej listy.
- **Adres jak gospodarstwo:** `/wydarzenia/<slug>-<id>`, wyszukiwanie po końcowym `<id>`, slug
  dekoracyjny; wejście ze złym slugiem → podmiana URL na kanoniczny (jak `FarmerPage`).
- **Lokalizacja = lokalizacja organizatora** (`users.loc_lat/loc_lng/loc_address/loc_directions`),
  pobierana JOIN-em — **tak jak oferty** (oferta też nie ma własnej lokalizacji). **Bez nowej
  kolumny** na `events`.
- **„O wydarzeniu" i „Mapa" w stylu oferty** — re-użycie klas `OfferDetail.module.css`
  (`sectionCard`, `sectionLabel`, `descText`, `mapBox`, `facts`) + komponentu `LocationMap` +
  wzoru przycisku „Wyznacz trasę" (link do Google Maps).
- **„Oferty na to wydarzenie" = wszystkie aktywne oferty organizatora** (brak powiązania
  oferta↔wydarzenie), pobierane przez istniejące `getFarmerOffers(organizerId, 'newest')`.
  Karty `OfferCard` jako **teasery z linkiem** `to=/oferta/:id` (bez `onReserve` — rezerwacja na
  stronie oferty). Pierwsza strona katalogu, bez własnej paginacji; „wszystkie" przez link do profilu.
- **Ukryte wydarzenia** (`hidden_at IS NOT NULL`) → publicznie **404**.
- **„Podgląd"** w panelu (zadanie 1) → `navigate(buildEventPath(id, title))` (ta sama karta).

## 3. Routing i slug (frontend)

### `frontend/src/pages/Events/slug.ts` (nowy, wzór `Farmer/slug.ts`)
- `slugify(name)` — polskie znaki → ASCII, lowercase, znaki spoza `[a-z0-9]` → `-`, trim `-`.
- `buildEventPath(id, title)` → `/wydarzenia/<slug>-<id>` (pusty slug → `/wydarzenia/<id>`).
- `parseEventId(slugId)` → końcowy `\d+` lub `null`.

> Można wydzielić wspólny `slugify` z `Farmer/slug.ts`, ale by nie ruszać działającego kodu
> ofert/gospodarstwa, kopiujemy wzorzec do `Events/slug.ts` (te same 3 funkcje).

### `frontend/src/core/router.tsx`
- Dodać do publicznych tras (sekcja z `Layout`): `{ path: '/wydarzenia/:slugId', element: <EventDetailPage /> }`.
- Import `EventDetailPage` z `../pages/Events/EventDetailPage`.

## 4. Backend (publiczny endpoint)

### Query — `backend/src/query/events/get_public_event.ts`
- `SELECT` wydarzenia JOIN `users u ON u.id = e.organizer_id`:
  - pola wydarzenia: `title`, `description`, `cover_url`, `DATE_FORMAT(event_date,'%Y-%m-%d')`,
    `DATE_FORMAT(time_from,'%H:%i')`, `DATE_FORMAT(time_to,'%H:%i')`, `schedule_mode`, `schedule`,
  - organizator: `e.organizer_id AS organizerId`,
    `COALESCE(NULLIF(u.farm_name,''), u.display_name) AS organizerName`,
  - lokalizacja organizatora: `u.loc_lat AS lat`, `u.loc_lng AS lng`, `u.loc_address AS address`,
    `u.loc_directions AS directions`.
  - `WHERE e.id = :id AND e.hidden_at IS NULL LIMIT 1`.
- Mapowanie → `PublicEventDetail` (sekcja 6): `lat/lng` przez `Number|null`; godziny `null → null`
  (na froncie format „10:00–14:00"/„10:00"); `schedule` parsowane (mysql2 JSON: użyj wprost,
  z fallbackiem `typeof === 'string' ? JSON.parse : v`); `photos`/cover jako `coverUrl`.
- Zwraca `PublicEventDetail | null`.

### Trasa — `backend/src/routes/public_api.ts`
- `GET /api/public/events/:id` (bez auth):
  - `get_public_event(Number(req.params.id))`; `null` → `res.status(404).json(fail('api.events.notFound'))`;
  - inaczej `res.send(ok('', data))`. Błąd → `500 fail('api.server.error')` (wzór pozostałych tras).
- Montaż: `publicApi` jest już zamontowany pod `/api/public` w `server.ts` — wystarczy dodać trasę.

## 5. Frontend (strona + komponenty)

### API — `frontend/src/api/events.ts`
- `getPublicEvent = (id: number) => apiGet<PublicEventDetail>(\`/api/public/events/${id}\`)`.

### Hook — `frontend/src/pages/Events/usePublicEvent.ts` (wzór `Offers/useOffer.ts`)
- `usePublicEvent(id: number) → { event: PublicEventDetail | null; loading: boolean; notFound: boolean }`.
- Guard `id > 0` (zły slug → `id` z `parseEventId` może być `null` → strona pokazuje notFound).
- 404 z API (`ApiError` status 404 / `event === null`) → `notFound = true`.

### Hook — `frontend/src/pages/Events/useEventFarmerOffers.ts`
- `useEventFarmerOffers(organizerId: number) → { offers: PublicOffer[]; loading: boolean }`.
- `organizerId > 0` → `getFarmerOffers(organizerId, 'newest')`; bierze `page.items` (pierwsza strona).
  Błąd → pusta lista (sekcja po prostu się nie pokaże). Nie pobiera, gdy `organizerId <= 0`.

### Widok — `frontend/src/pages/Events/EventDetailPage.tsx`
Prezentacja; logika w hookach. Stany: `loading` (Loader), `notFound` (Alert + powrót), sukces.
Po wczytaniu — gdy slug w URL ≠ kanoniczny → `navigate(buildEventPath(id, title), { replace: true })`
(wzór `FarmerPage`). Składa podkomponenty z `pages/Events/detail/`:

- **`EventHero`** — zdjęcie `coverUrl` (gdy jest; inaczej fallback: kafel w stylu szablonu z emoji/
  gradientem) + „kartka z kalendarza" (datestamp: miesiąc/dzień/dzień-tygodnia z `event_date`,
  pl-PL) + `eyebrow` „Wydarzenie w gospodarstwie" + tytuł + linia organizatora (link do
  `/gospodarstwo/<slug>-<id>` przez `buildFarmerPath`) + meta (data, godziny `time_from–time_to`).
- **`EventDescription`** — box w stylu oferty (`sectionCard`/`sectionLabel`/`descText`):
  opis (`dangerouslySetInnerHTML`, sanityzowany na zapisie) + **program/harmonogram** z `schedule`:
  tryb `timed` → lista `godzina · tekst` (klasa jak `.program`), tryb `loose` → punkty bez godzin.
  Sekcja znika, gdy brak opisu i pustego harmonogramu.
- **`EventLocation`** — box w stylu oferty: `LocationMap` (gdy `lat/lng`) + adres/dojazd +
  przycisk **„Wyznacz trasę"** (`https://www.google.com/maps/dir/?api=1&destination=lat,lng`).
  Renderuje się tylko, gdy organizator ma współrzędne lub adres (jak `OfferLocation`).
- **`EventFarmerOffers`** — nagłówek „Kupisz na miejscu / Oferty na to wydarzenie" + siatka
  `OfferCard` (mapowanie pól jak w `FarmerPage`, `to=/oferta/:id`, bez `onReserve`) + link
  „Wszystkie oferty gospodarstwa →" do `/gospodarstwo/<slug>-<id>`. Znika, gdy `offers.length === 0`.
- **Karta gospodarza** — prosty box: `organizerName` + link „Zobacz profil" → `/gospodarstwo/<slug>-<id>`.
  (Można złożyć w `EventHero` lub osobno — detal implementacyjny.)

### „Podgląd" w panelu — `frontend/src/pages/Account/events/MyEventsList.tsx`
- Dołożyć przycisk **„Podgląd"** w stopce karty (ikona `Eye`), przed „Edytuj":
  `onClick={() => navigate(buildEventPath(event.id, event.title))}`. `useNavigate` z react-router.

## 6. Typy (frontend `types/models.ts`)

```ts
export interface PublicEventDetail {
  id: number;
  title: string;
  description: string | null;
  coverUrl: string | null;
  date: string;            // 'YYYY-MM-DD'
  timeFrom: string | null; // 'HH:MM'
  timeTo: string | null;   // 'HH:MM'
  scheduleMode: 'timed' | 'loose';
  schedule: { time: string; text: string }[];
  organizerId: number;
  organizerName: string;
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
}
```

## 7. i18n — `frontend/src/core/locale/locale.ts`

Nowy klucz główny `eventDetail.*`:
- `eyebrow`, `byFarm` (np. „Gospodarstwo {{name}}"), `meta.date`/`meta.time`,
- `sections.about`, `sections.program`, `sections.where`, `sections.offers`, `offersEyebrow`,
  `allFarmerOffers` („Wszystkie oferty gospodarstwa →"),
- `route` („Wyznacz trasę") — lub re-użyć istniejący `offer.route`,
- `notFound`, `back`, `organizerCard.title` („Gospodarz wydarzenia"), `organizerCard.profile`
  („Zobacz profil").
Backend zwraca tylko klucz `api.events.notFound` (już istnieje); reszta to teksty UI po stronie frontu.

## 8. Pliki

**Backend — nowe:**
- `backend/src/query/events/get_public_event.ts`

**Backend — zmiana:**
- `backend/src/routes/public_api.ts` — trasa `GET /api/public/events/:id`

**Frontend — nowe:**
- `frontend/src/pages/Events/slug.ts` (+ test `__test/slug.test.ts`)
- `frontend/src/pages/Events/usePublicEvent.ts`
- `frontend/src/pages/Events/useEventFarmerOffers.ts`
- `frontend/src/pages/Events/EventDetailPage.tsx`
- `frontend/src/pages/Events/detail/EventHero.tsx`
- `frontend/src/pages/Events/detail/EventDescription.tsx`
- `frontend/src/pages/Events/detail/EventLocation.tsx`
- `frontend/src/pages/Events/detail/EventFarmerOffers.tsx`
- `frontend/src/pages/Events/detail/EventDetail.module.css` — klasy, których NIE ma
  `OfferDetail.module.css`: `datestamp` (kartka z kalendarza), `program` (lista harmonogramu),
  kafel hero/zdjęcia. Klasy **wspólne ze stylem oferty** (`sectionCard`, `sectionLabel`, `descText`,
  `mapBox`, `facts`) re-używamy importem z `../../Offers/detail/OfferDetail.module.css`.

> Re-użycie CSS oferty: `OfferDetail.module.css` ma `sectionCard`, `sectionLabel`, `descText`,
> `mapBox`, `facts` (potwierdzone), ale NIE ma `program`/`datestamp` — te dochodzą w `EventDetail.module.css`.

**Frontend — zmiana:**
- `frontend/src/api/events.ts` — `getPublicEvent`
- `frontend/src/types/models.ts` — `PublicEventDetail`
- `frontend/src/core/router.tsx` — trasa `/wydarzenia/:slugId`
- `frontend/src/core/locale/locale.ts` — klucz `eventDetail.*`
- `frontend/src/pages/Account/events/MyEventsList.tsx` — przycisk „Podgląd"

## 9. Walidacja wykonania

- **Backend:** `tsc -b`; ręczny `curl`: `GET /api/public/events/<widoczne_id>` → 200 z lokalizacją
  organizatora; `GET /api/public/events/<ukryte_id>` → 404; nieistniejące → 404.
- **Frontend:** `tsc -b`, `npm run lint`, `npm test` (test `slug.ts`), `npm run build` — PASS.
- **Wizualnie (autor):** „Podgląd" z panelu otwiera stronę; hero z datą; opis + harmonogram
  (timed/loose) w stylu oferty; mapa + „Wyznacz trasę" działają; oferty organizatora w siatce z
  linkiem do profilu; zły slug → URL podmieniony na kanoniczny; ukryte wydarzenie → 404.

## 10. Uwagi

- Endpoint jest **publiczny** (brak `requireAuth`) — nie ujawnia ukrytych wydarzeń (`hidden_at`).
- Lokalizacja pochodzi z profilu organizatora — jeśli rolnik nie ustawił lokalizacji, sekcja mapy
  po prostu się nie pokaże (jak w ofertach bez współrzędnych).
- Git: commit po stronie autora (Claude nie commituje).
