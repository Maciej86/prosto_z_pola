# Lokalizacja rolnika — mapa, pinezka, geokodowanie — Design

> Data: 2026-06-14. Moduł nawigacji panelu rolnika: **Lokalizacja** (`/konto/lokalizacja`).
> **Reguła repo: Claude NIE commituje.** Autor commituje ręcznie po review.

## Cel

Rolnik wskazuje na mapie **położenie swojego pola/gospodarstwa** (jedno miejsce na rolnika),
żeby klienci mogli do niego trafić. Wpisuje adres → geokodowanie przesuwa mapę → dopina
pinezkę przeciągnięciem; podaje opcjonalny „dojazd" (np. „wjazd przy lipie"). Oferty rolnika
**dziedziczą** tę lokalizację (przez JOIN przy wyświetlaniu).

**Poza MVP (osobne, późniejsze kroki):** publiczne pokazanie lokalizacji u klienta (mapa na
ofercie), filtr „w okolicy" / sortowanie po odległości, rozmycie dokładnej pozycji. Tu
przygotowujemy magazyn i panel rolnika.

## Zakres i decyzje (zatwierdzone)

- **Model: per-rolnik.** Lokalizacja trzymana na `users` (nowe kolumny); oferty dziedziczą
  przez JOIN. Kolumny lokalizacji na `offers` (`address`/`directions`/`lat`/`lng`) zostają
  **nieużywane** w tym modelu (ewentualne sprzątnięcie w osobnym kroku — NIE ruszamy ich teraz).
- **Stos mapy: Leaflet + OpenStreetMap** (`react-leaflet`, darmowe kafelki, bez klucza API).
- **Wskazanie miejsca: wyszukiwarka adresu + przeciągana pinezka.** Geokodowanie przez
  **backend-proxy do Nominatim** (OSM) — żeby dołożyć wymagany `User-Agent`/kontakt, ograniczyć
  do PL i nie wystawiać limitów w przeglądarce. Wyszukiwanie odpalane **jawnym przyciskiem**
  „Szukaj" (oszczędza limit Nominatim ~1 req/s).
- **Prywatność:** trzymamy dokładne `lat/lng` (rolnik sam je ustawia). Rozmycie = poza MVP.

## Zmiany w schemacie (`db/schema.sql` + dev DB)

Tabela `users` — nowe kolumny (po `bio`):
```sql
loc_lat        DECIMAL(9,6) NULL,
loc_lng        DECIMAL(9,6) NULL,
loc_address    VARCHAR(255) NULL,   -- adres tekstowy (z wyszukiwarki lub ręczny)
loc_directions VARCHAR(255) NULL,   -- wskazówki dojazdu, np. „wjazd przy lipie"
```
ALTER na dev DB:
```sql
ALTER TABLE users
  ADD COLUMN loc_lat DECIMAL(9,6) NULL AFTER bio,
  ADD COLUMN loc_lng DECIMAL(9,6) NULL AFTER loc_lat,
  ADD COLUMN loc_address VARCHAR(255) NULL AFTER loc_lng,
  ADD COLUMN loc_directions VARCHAR(255) NULL AFTER loc_address;
```
Bez zmian w enumach. Indeks geo na `users` NIE jest potrzebny w MVP (brak zapytań „w okolicy"
po rolnikach — dodamy przy publicznym katalogu).

## Backend

Nowy router **`location_api.ts`** (`requireAuth + requireFarmer` — pole ma tylko rolnik),
montowany pod `/api/location`. Warstwa zapytań: `query/users/{get_location,update_location}.ts`.
Helper geokodowania: `lib/geocode.ts`.

### `GET /api/location`
Zwraca lokalizację zalogowanego rolnika: `{ lat: number|null, lng: number|null, address: string|null, directions: string|null }`.

### `PATCH /api/location`
Body: `{ lat, lng, address, directions }`.
- Walidacja (zod, `updateLocationSchema`):
  - `lat`: `number` w zakresie −90..90, `nullable`.
  - `lng`: `number` w zakresie −180..180, `nullable`.
  - **Spójność:** albo oba `lat` i `lng` ustawione, albo oba `null` (nie da się zapisać „połowy"
    współrzędnych) — `superRefine`/`refine` → `api.location.coordsRequired`.
  - `address`: `string` ≤255, `nullable`/`optional`.
  - `directions`: `string` ≤255, `nullable`/`optional`.
- `update_location(userId, {lat,lng,address,directions})` → UPDATE `users`. Audyt `update`/`user`.
- Zwraca zapisaną lokalizację (jak `GET`).

### `GET /api/location/geocode?q=<query>`
Proxy do Nominatim (server-side, `global fetch`):
- Walidacja `q`: niepuste, ≤200 znaków.
- Żądanie: `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=pl&limit=5&addressdetails=1&q=<q>`
  z nagłówkiem `User-Agent: ProstoZPola/1.0 (kontakt: <email z env>)` (polityka Nominatim wymaga
  identyfikacji). Timeout (np. 5 s, `AbortController`).
- Mapuje odpowiedź na `[{ label: string, lat: number, lng: number }]` (`label` = `display_name`).
- Błąd/timeout/nie-200 → `502` `api.location.geocodeFailed` (front pokaże komunikat, nie wywala UI).
- **Uwaga polityka:** wołane tylko na jawny przycisk „Szukaj" (front), nie per literę.

### `query/users/*` + `lib/geocode.ts`
- `get_location(userId)` → `{ lat, lng, address, directions }` (DECIMAL z mysql2 → `Number()`/null).
- `update_location(userId, fields)` → UPDATE czterech kolumn.
- `lib/geocode.ts` `geocodeAddress(q): Promise<GeocodeResult[]>` — fetch + map + obsługa błędów; testowalny (mock `fetch`).

## Frontend

Katalog `Account/location/`:
- Zależności: `leaflet`, `react-leaflet`, `@types/leaflet`. Import `leaflet/dist/leaflet.css` w `main.tsx`.
  **Fix ikony markera** (znany problem z bundlerami — domyślne ikony nie ładują się): ustawić
  jawnie `L.Icon` z URL-i z pakietu (`leaflet/dist/images/marker-icon*.png`) lub własny prosty
  marker (np. `divIcon`). Zrobić raz w module mapy.
- **`LocationPage`** (widok): pole adresu + przycisk „Szukaj" → lista wyników (po kliknięciu
  ustawia środek mapy + pinezkę); **mapa** z przeciąganą pinezką (klik na mapie też stawia);
  pole „Dojazd" (`directions`); współrzędne podglądowo (read-only); przycisk „Zapisz". Gdy brak
  zapisanej lokalizacji — mapa wystartowana na rozsądnym centrum PL (np. 52.0, 19.0, zoom ~6).
- **`FieldMapPicker`** (komponent mapy): `MapContainer` + `TileLayer` (OSM) + przeciągany `Marker`;
  prop `value: {lat,lng} | null`, `onChange`. Obsługa `useMapEvents` (klik → onChange) i
  `marker.on('dragend')`. Programowe wyśrodkowanie po wyborze wyniku (komponent pomocniczy z `useMap`).
- Hook **`useLocation`** (logika): `getLocation` (load), stan pinezki + pól, `geocode(q)` (lista
  wyników), `save` (`updateLocation`). Obsługa błędów przez `notifications` + `useTk`.
- `api/location.ts`: `getLocation`, `updateLocation`, `geocode`.
- i18n `account.location.*` (rozszerzyć istniejące `title`/`lead`): etykiety pól, „Szukaj",
  „Zapisz", puste wyniki, komunikaty błędów; `api.location.*`.

## Bezpieczeństwo i polityka

- Wszystko za `requireAuth + requireFarmer`; operacje na `req.user.id`.
- Geokodowanie tylko przez backend z poprawnym `User-Agent` (polityka Nominatim); ograniczone do
  PL; jawny przycisk „Szukaj" (brak floodu). `q` walidowane (długość).
- Zapis: walidacja zakresów współrzędnych (anty-śmieci), długości pól; sanity „oba albo żadne".
- Brak ujawniania cudzych danych (zawsze własny `userId`).

## Testy

- **Backend (Vitest):** `updateLocationSchema` (zakresy lat/lng; „oba albo żadne"; długości);
  `geocodeAddress` (mock `fetch` — poprawne mapowanie `display_name`/lat/lng; błąd → wyjątek/[]).
- **E2E (curl, autor):** `GET/PATCH /api/location` (zapis i odczyt), `GET /api/location/geocode?q=Kraków`
  (zwraca wyniki PL).
- **Front:** `tsc`/`eslint`/`vite build`; weryfikacja w przeglądarce (autor): wyszukanie adresu,
  przeciągnięcie pinezki, zapis, ponowne wejście (pinezka wczytana).

## Znane krawędzie / poza zakresem

- Publiczny widok lokalizacji (mapa na ofercie u klienta) + filtr „w okolicy"/sortowanie po
  odległości (`idx_offers_geo`) — osobny krok przy publicznym katalogu.
- Rozmycie/przybliżona okolica (prywatność) — przyszłe rozszerzenie.
- Reverse-geocoding po przeciągnięciu pinezki (auto-uzupełnianie adresu) — pominięte; adres = to,
  co rolnik wpisał/wybrał. Przeciągnięcie zmienia tylko `lat/lng`.
- Wymuszanie ustawienia lokalizacji przed publikacją oferty — nie egzekwujemy w MVP (oferta bez
  lokalizacji rolnika po prostu nie pokaże mapy).
- Limit/cache Nominatim po stronie serwera — w MVP polegamy na jawnym przycisku „Szukaj"; przy
  wzroście ruchu dołożymy throttling/cache.
