# Spec — wyszukiwarka ofert „dwujako" (fraza + miejscowość z autouzupełnianiem)

**Data:** 2026-06-17
**Status:** zatwierdzony do implementacji

## Cel

Pasek wyszukiwania na stronie ofert ma działać dwujako, z dwoma niezależnymi polami:

- **`q` (co)** — fraza tekstowa. Sama → wszystkie oferty pasujące frazą.
- **`loc` (gdzie)** — **autouzupełnianie miejscowości**: użytkownik wpisuje, pojawia
  się lista podpowiedzi z geokodera, wybiera miejscowość z listy → oferty z jej
  okolicy (promień). Sama → wszystkie oferty z tej okolicy.
- **Oba naraz** → łączone przez „i" (np. „jabłka" + „Nowy Tomyśl" = jabłka z okolicy
  Nowego Tomyśla).

## Decyzje (ustalone w brainstormingu)

1. **Miejscowość = autouzupełnianie + wybór z listy.** Wpisanie tekstu pokazuje
   podpowiedzi geokodera; wybór pozycji ustala dokładny punkt (lat/lng) i etykietę.
2. **Filtr „z miejscowości" = promień wokół punktu** (Haversine na `users.loc_lat/lng`
   rolnika — mechanizm już istnieje i jest naprawiony).
3. **Domyślny promień po wyborze = 10 km.** Dodajemy `10` do opcji suwaka odległości
   (5/10/25/50/100) i do listy dozwolonych wartości `km`. Użytkownik może zmienić
   promień suwakiem w panelu bocznym.
4. **Zmiana wyłącznie frontowa** — backend już łączy `q` (LIKE) z filtrem odległości
   (`point && km`). Nic w SQL/API się nie zmienia.

## Kontekst (stan obecny)

- `HeroSearchBar.tsx` ma już dwa pola tekstowe (`q`, `loc`).
- `useGeoPoint.ts` przy submit geokoduje `loc` i bierze **pierwszy** wynik
  (`results[0]`) jako punkt — bez pokazywania listy. Ustawia `lat/lng/loc` w URL,
  ale **nie ustawia `km`**, więc „sama miejscowość" dziś nie filtruje (jest tylko
  punktem odniesienia).
- `catalogParams.ts`: `km` jest ważne tylko gdy jest punkt i `km ∈ [5,25,50,100]`.
  `buildOffersQuery` zapisuje `q`, `lat`, `lng`, `loc`, `km` do URL.
- Backend (`offer_catalog_select.ts`): `buildWhere` łączy frazę (`q`) i filtr
  odległości (`SORT_DIST <= :km` gdy `point && km`) przez AND. Haversine liczy na
  `s.loc_lat/s.loc_lng` (bieżąca lokalizacja rolnika).

**Wniosek:** wystarczy, by front (a) pozwolił wybrać miejsce z listy i (b) ustawił
domyślny `km` przy wyborze — reszta (AND `q` + odległość) już działa.

## Architektura (tylko frontend)

### 1. Pole miejscowości → combobox z podpowiedziami

`HeroSearchBar.tsx`: pole `loc` zamieniamy na **Mantine `Combobox`** (prymityw, pełna
kontrola) z polem tekstowym i rozwijaną listą:

- Przy zmianie tekstu: debounce ~300 ms, od **2 znaków**, wołanie `geocodePublic(tekst)`.
- Lista pokazuje `result.label` (etykiety z geokodera). Stany: ładowanie (loader w
  dropdownie), brak wyników (`browse.hero.locationEmpty`).
- **Wybór pozycji** → `onSelectPlace(result)` (przekazuje cały `GeocodeResult`).
- Ikona 📍 i przycisk „×" (czyszczenie) — jak teraz.

### 2. Logika w hooku (`useGeoPoint.ts`, rozszerzony)

Hook zarządza punktem i podpowiedziami. Nowe/zmienione odpowiedzialności:

- `suggest(text: string)` — debounced; zapisuje `suggestions: GeocodeResult[]` i
  `suggLoading: boolean` (do dropdownu). Pusty/za krótki tekst → czyści listę.
- `selectPlace(r: GeocodeResult)` — `apply({ lat: String(r.lat), lng: String(r.lng),
  loc: r.label, km: String(applied.km ?? DEFAULT_KM) })`. Ustawienie `km` powoduje
  realne przefiltrowanie do okolicy. Jeśli użytkownik miał już wybrany promień
  (`applied.km`), zachowujemy go; inaczej `DEFAULT_KM = 10`.
- `submitText(text: string)` — fallback dla Enter/„Szukaj" **bez** wyboru z listy:
  geokoduje, bierze pierwszy wynik i wywołuje tę samą logikę co `selectPlace`
  (z domyślnym `km`). Brak wyników → `browse.hero.locationNotFound` (jak dziś).
- `clearLocation()` — usuwa `lat/lng/loc` **oraz `km`** i `sort=nearest` (dziś `km`
  nie był czyszczony — teraz jest, bo promień jest związany z wyborem miejsca).
- **Prefill** zapisanej lokalizacji zalogowanego (istniejący) — bez zmian: ustawia
  tylko punkt + `loc` (etykietę), **bez `km`** (referencja, nie auto-filtr).

`DEFAULT_KM = 10` — stała w module.

### 3. Dozwolone wartości promienia

- `catalogParams.ts`: lista dozwolonych `km` z `[5, 25, 50, 100]` → `[5, 10, 25, 50, 100]`.
- `OffersFilters.tsx`: `DISTANCES` z `[5, 25, 50, 100]` → `[5, 10, 25, 50, 100]`
  (segmenty suwaka odległości). Dodać klucz i18n etykiety dla `10`
  (`browse.filters.distance.options.10`).

### 4. i18n

Nowe klucze pod `browse.hero` (oprócz istniejących):
- `locationSearching` — „Szukam miejscowości…" (stan ładowania dropdownu).
- `locationEmpty` — „Brak podpowiedzi" (pusta lista po geokodzie).

Plus `browse.filters.distance.options.10` = „10 km".

## Przepływ danych

1. Użytkownik wpisuje w pole miejscowości → `suggest()` (debounce) → `geocodePublic`
   → lista podpowiedzi w dropdownie.
2. Wybór pozycji → `selectPlace(r)` → URL dostaje `lat/lng/loc/km(=10 lub bieżący)`.
3. Zmiana URL → `useCatalog` przeładowuje stronę 1 → backend zwraca oferty pasujące
   `q` (jeśli jest) **i** w promieniu `km` od punktu.
4. Panel boczny: suwak odległości (teraz z 10 km) zmienia `km`; sekcja aktywna, bo
   jest punkt.
5. „×" przy miejscowości → czyści punkt + km + sort nearest → powrót do pełnej listy
   (z ewentualnie nadal aktywną frazą `q`).

## Obsługa błędów / przypadki brzegowe

- Geokoder nie zwraca nic (submit fallback) → toast `browse.hero.locationNotFound`.
- Tekst < 2 znaków → brak zapytania (nie spamujemy geokodera).
- Szybkie pisanie → debounce + odrzucenie spóźnionych odpowiedzi (flaga „mounted"/
  najnowsze zapytanie wygrywa), żeby starsza odpowiedź nie nadpisała listy.
- Wybór miejsca, gdy `q` puste → tylko filtr odległości (działa).
- Fraza bez miejscowości → tylko LIKE (działa).
- Promień bez punktu w URL (np. ręczne wpisanie `?km=10`) → `parseSearchParams`
  ignoruje `km` bez punktu (istniejący guard) — bez zmian.

## Reuse (nic nie duplikujemy)

- `geocodePublic` (endpoint geokodera, publiczny).
- Filtr odległości: `point + km`, Haversine na `s.loc_lat/lng` — bez zmian w backendzie.
- Panel filtrów + suwak odległości (`OffersFilters`) — tylko dodajemy 10 km.
- `usePaginatedList`/`useCatalog` — bez zmian (URL napędza fetch).

## Testy

- Backend: brak zmian → brak nowych testów.
- `catalogParams.ts`: jeśli istnieje test parsowania, dodać przypadek `km=10`
  akceptowane z punktem; bez punktu odrzucone. (Jeśli testu nie ma — pominąć,
  weryfikacja przez `tsc -b`/eslint.)
- Frontend komponenty: bez nowej infrastruktury testów; weryfikacja `tsc -b`, eslint
  i ręczny test w przeglądarce (autor): sama fraza / sama miejscowość / oba; lista
  podpowiedzi; domyślny promień 10 km; czyszczenie.

## Poza zakresem (YAGNI)

- Dopasowanie po nazwie miasta (tekstowe) — wybrano promień.
- Mapa/pinezka w pickerze miejscowości.
- Zmiany w backendzie i schemacie.
- Auto-filtrowanie po prefillu lokalizacji zalogowanego (zostaje referencją).
