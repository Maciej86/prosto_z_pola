# Mapa (OpenStreetMap) — ograniczenia i ścieżka do produkcji

Moduł Lokalizacja rolnika (`/konto/lokalizacja`) używa **dwóch darmowych usług OSM**.
Żadna nie działa na klucz API — to usługi społecznościowe Fundacji OSM oparte na
regulaminie użycia (i możliwości zablokowania IP). Klucze API pojawiają się dopiero
u komercyjnych dostawców, na których można się przesiąść.

## 1. Nominatim — geokodowanie (backend-proxy, `backend/src/lib/geocode.ts`)

Endpoint: `nominatim.openstreetmap.org`. Polityka:
https://operations.osmfoundation.org/policies/nominatim/

- **Max 1 zapytanie/sekundę** (twardy limit).
- **Wymagany identyfikujący `User-Agent`** z kontaktem — już mamy: `ProstoZPola/1.0 (+APP_URL)`.
- **Zakaz autocomplete „na każdą literę"** → dlatego jawny przycisk „Szukaj" (świadoma decyzja).
- **Należy cache'ować wyniki**, brak masowego/wsadowego geokodowania.
- **Brak SLA** — przy nadużyciu blokują IP.

Status: OK dla MVP/dev. Wąskie gardło dopiero przy realnym ruchu (wielu rolników naraz).

## 2. Tile server — kafelki mapy (frontend, `FieldMapPicker.tsx` → `TileLayer`)

Endpoint: `tile.openstreetmap.org`. Polityka:
https://operations.osmfoundation.org/policies/tiles/

- Zasób do **eksperymentów i małego ruchu**, **nie do produkcji**.
- **„Heavy use" i dystrybucja aplikacji opartej o te kafelki — zabronione.**
- Wymagana **atrybucja** (mamy w `attribution`).
- Mogą **zablokować** bez ostrzeżenia.

Status: OK do dev/prezentacji. **Do publicznej aplikacji technicznie niezgodne z regulaminem**
i ryzykowne (mapa może przestać się ładować). To jest pilniejszy problem niż Nominatim.

## Czy klucz API pomoże?

- **Nie dla samego OSM** — `tile.openstreetmap.org` ani `nominatim.openstreetmap.org` nie mają kluczy.
- **Tak — po przejściu na komercyjnego dostawcę** (te same dane OSM, hostowane profesjonalnie,
  darmowy tier + klucz API, legalne w produkcji):

| Dostawca      | Kafelki | Geokodowanie | Darmowy tier (orientacyjnie) | Uwagi              |
|---------------|---------|--------------|------------------------------|--------------------|
| **MapTiler**  | ✅      | ✅           | ~100k ładowań map / mies.    | EU, dobre pod RODO |
| **Stadia Maps**| ✅     | ✅           | hojny darmowy tier           | EU, oparte o OSM   |
| **Geoapify**  | ✅      | ✅           | ~3k req/dzień                | proste             |
| **LocationIQ**| (mapy)  | ✅ (Nominatim)| ~5k req/dzień               | API zgodne z Nominatim |
| **Thunderforest**| ✅   | —            | ~150k kafelków/mies.         | ładne style        |

(Limity bywają zmieniane — sprawdzić u dostawcy przed wyborem.)

## Rekomendacja

- **Teraz (MVP/dev):** zostawić jak jest, respektując limity (jawny przycisk, `User-Agent`, atrybucja).
- **Przed publicznym startem:** przejść na dostawcę z kluczem API — **przynajmniej dla kafelków**
  (to one łamią regulamin w produkcji), docelowo też dla geokodowania. Dla EU/RODO: **MapTiler** lub **Stadia Maps**.

## Migracja (tania — zaprojektowane czysto)

- **Kafelki:** zmiana `url`/`attribution` w `TileLayer`. Wynieść URL do `VITE_TILE_URL` w `.env`
  (klucz poza kodem).
- **Geokodowanie:** podmiana endpointu i mapowania w `lib/geocode.ts`. Klucz w backend `.env`
  jako `GEOCODE_API_KEY` — i tak proxujemy przez serwer, więc klucz nie wycieknie do przeglądarki.
