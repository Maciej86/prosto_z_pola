# Publiczna strona wydarzeń `/wydarzenia` — projekt

Data: 2026-06-20

## Cel

Dziś publiczna lista wydarzeń (`/wydarzenia`) to placeholder. Budujemy pełnoprawny
katalog wydarzeń **wszystkich** rolników — analogiczny do katalogu ofert (`/`), ale
z wymiarami właściwymi dla wydarzeń: status czasowy, zakres dat, odległość. Dodatkowo
wyszukiwarka na stronie gospodarstwa po przełączeniu na zakładkę *Wydarzenia* ma
kierować do katalogu wydarzeń zamiast do katalogu ofert.

Powielamy sprawdzony wzorzec katalogu ofert (`pages/Offers/`), reużywając maksimum
istniejących klocków (hero, siatka CSS, geolokalizacja, paginacja kursorowa).

## Zakres (i czego NIE robimy)

W zakresie:
- Backend: nowy endpoint `GET /api/public/events` + zapytanie listujące wszystkie
  widoczne wydarzenia z filtrami (fraza, status, zakres dat, odległość) i paginacją.
- Frontend: strona `/wydarzenia` (hero z wyszukiwarką + panel filtrów + siatka + „Pokaż więcej").
- Refactor: `FarmerEventCard` → wspólny `components/EventCard/EventCard.tsx` z propem `showOrganizer`.
- Strona gospodarstwa: wyszukiwarka respektuje aktywną zakładkę (oferty → `/`, wydarzenia → `/wydarzenia`).
- i18n: nowy klucz główny `events.*`.

Poza zakresem (YAGNI):
- Brak kategorii/typów wydarzeń.
- Brak sortownika — porządek stały wg daty (trwające/nadchodzące rosnąco, zakończone na dole).
- Strona główna `/` zostaje katalogiem ofert (osobna strona, bez segmentu oferty/wydarzenia).

## Ustalenia (decyzje autora)

- **Status:** checkboxy (wielokrotny wybór), domyślnie zaznaczone *Obecne* + *Nadchodzące*,
  *Zakończone* wyłączone (trzeba włączyć, by je zobaczyć).
- **Sortowanie:** brak sortownika; stały porządek wg daty.
- **Strona:** osobna `/wydarzenia` (placeholder już w routerze).
- **Datepicker:** zakres od–do (`DatePickerInput type="range"`), oba końce opcjonalne.
- **Presety dat:** chipy „Dziś" (od=do=dzisiaj) i „Najbliższe 7 dni" (dziś → dziś+6).
  Rezygnujemy z literalnego „weekendu" — sztywne sb–nd nie zna świąt, a długi weekend
  bywa 3–4-dniowy; „Najbliższe 7 dni" zawsze obejmuje nadchodzący weekend (też długi),
  bez kalendarza świąt.

## Komplet filtrów katalogu wydarzeń

| Filtr | Param URL | Pytanie | Punkt odniesienia | Domyślnie |
|---|---|---|---|---|
| Fraza | `q` | „o czym / czyje?" | tytuł, opis, organizator | puste |
| Status | `status` | „kiedy względem teraz?" | `NOW()` | `ongoing,upcoming` |
| Zakres dat | `from`, `to` | „w jakim oknie kalendarza?" | `event_date` | puste |
| Odległość | `lat`, `lng`, `km` | „jak blisko mnie?" | lokalizacja organizatora | brak punktu |

Wszystkie wymiary łączą się przez `AND`. Status i data są komplementarne, nie redundantne:
status to skrót względem „teraz" (dla większości użytkowników), data to precyzyjne okno
kalendarza (dla planujących). Przeszłe okno dat + domyślny status *Nadchodzące* → pusty
wynik; obsługujemy to czytelnym komunikatem „brak wydarzeń dla wybranych filtrów"
(bez magicznego nadpisywania statusu).

---

## Warstwa 1 — Backend

### Nowe pliki

**`backend/src/query/events/event_catalog_select.ts`** — czysta, testowalna logika
parsowania i budowy WHERE (wzorzec `offers/offer_catalog_select.ts`, ale prostszy):

- `EventCatalogFilters` — `{ q, statuses, point, km, from, to }`.
- `parseEventCatalogQuery(query)` — normalizacja/allowlisty:
  - `q`: trim, max 100 znaków, `'' → null`.
  - `statuses`: podzbiór `['ongoing','upcoming','ended']` (z `status` rozdzielanego przecinkami);
    pusty/niepoprawny → domyślnie `['ongoing','upcoming']`.
  - `point`: `lat`/`lng` jak w ofertach (zakresy −90..90 / −180..180, oba obecne).
  - `km`: `10|25|50|100`; `100` lub brak punktu → `null` (bez limitu).
  - `from`/`to`: format `YYYY-MM-DD` (walidacja przez `dayjs`/regex); niepoprawny → `null`.
    Jeśli `from > to`, zamieniamy miejscami (defensywnie).
- `buildEventFilterWhere(f)` — fragmenty `AND`:
  - fraza: `(e.title LIKE :q OR e.description LIKE :q OR COALESCE(NULLIF(u.farm_name,''), u.display_name) LIKE :q)`.
  - status: `OR` po przedziałach (patrz niżej).
  - data: `e.event_date >= :from` / `e.event_date <= :to` (każdy niezależnie).
  - odległość: `${SORT_DIST} <= :km` na lokalizacji organizatora (Haversine na `u.loc_lat/loc_lng`).

**Status liczony z dat (SQL)** — granice spójne z `eventStatus.ts` / `list_public_farmer_events.ts`:
- początek = `TIMESTAMP(e.event_date, COALESCE(e.time_from, '00:00:00'))`,
- koniec = `TIMESTAMP(e.event_date, COALESCE(e.time_to, '23:59:59'))`,
- `upcoming` = `NOW() < początek`, `ended` = `NOW() > koniec`, `ongoing` = pomiędzy.

Granicę „koniec dnia" definiujemy raz jako stałą i reużywamy w statusie, dystansie sortu
oraz `SORT_KEY` (poniżej), żeby nie rozjechały się reguły.

**`backend/src/query/events/list_public_events.ts`** — zapytanie + paginacja:
- `JOIN users u ON u.id = e.organizer_id`, `WHERE e.hidden_at IS NULL` + WHERE filtrów.
- SELECT jak w `list_public_farmer_events.ts` (te same aliasy: `eventDate`, `timeFrom`,
  `timeTo`, `organizerId`, `organizerName`, `coverUrl`, `attendeeCount`) → ten sam
  `mapEventRow` i kształt `EventListItem`/`MyEvent`. Bez osobnego fetcha zdjęć
  (wydarzenie ma jedno `cover_url`).
- **Porządek:** `ORDER BY ${SORT_KEY} ASC, e.id ASC` — reużywamy `SORT_KEY`
  z `list_public_farmer_events.ts` (trwające/nadchodzące rosnąco po dacie, zakończone
  zepchnięte sztuczną datą `'9999-12-31'`). `SORT_KEY` warto wynieść do `event_select.ts`,
  żeby był współdzielony przez oba zapytania.
- **Kursor:** keyset po `(sortKey, id)` — identycznie jak `list_public_farmer_events.ts`.
- Limit z `clampLimit` (domyślnie 15, jak oferty), wzorzec `limit+1` → `hasMore`.

### Endpoint

**`backend/src/routes/public_api.ts`** — nowa trasa (przy `/offers`, **bez** auth):

```
GET /api/public/events?q=&status=&from=&to=&lat=&lng=&km=&cursor=&limit=
→ Page<EventListItem>
```

Schemat handlera 1:1 z `GET /api/public/offers`: `parseEventCatalogQuery(req.query)`,
`decodeCursor`, `limit = Number(req.query.limit) || 15`, `try/catch` → `fail('api.server.error')`.

### Testy (backend)

`event_catalog_select` w `query/events/__test/` — parsowanie statusu (domyślne/allowlist),
zakresu dat (poprawny/niepoprawny/odwrócony), punktu i km (km bez punktu → null), budowa WHERE.

---

## Warstwa 2 — Frontend (katalog `/wydarzenia`)

Nadpisujemy placeholder `pages/Events/EventsPage.tsx`. Pliki bliźniacze do `pages/Offers/`:

| Nowy plik | Odpowiednik (Offers) | Rola |
|---|---|---|
| `EventsPage.tsx` (rewrite) | `OffersPage.tsx` | widok: hero + filtry + siatka + „Pokaż więcej" |
| `useEventCatalog.ts` | `useCatalog.ts` | logika: URL ↔ filtry + paginacja (`usePaginatedList`) |
| `eventCatalogParams.ts` | `catalogParams.ts` | parsowanie URL ↔ query-string (`q,status,from,to,lat,lng,loc,km`) |
| `EventsFilters.tsx` | `OffersFilters.tsx` | panel: checkboxy statusu + zakres dat + promień |
| `eventFilterDraft.ts` | `filterDraft.ts` | bufor roboczy filtrów (zmiany naraz, „Zastosuj") |
| `eventDatePresets.ts` | — (nowość) | czyste helpery presetów dat (policz zakres z „dziś", dopasuj `from/to → presetId`) |

### Reużycie wprost (bez kopiowania)

- `HeroSearchBar` — pole „fraza + miejscowość" z autouzupełnianiem. Na `/wydarzenia`
  **aktualizuje filtry w miejscu** (jak na `/oferty`), nie nawiguje.
- `useGeoPoint` — podpowiedzi miejscowości (geokoder) + GPS + promień. Bez zmian.
- `OffersPage.module.css` — `.hero`, `.blob`, `.heroInner`, `.cards` (siatka), `.browse`,
  `.aside`/brak, `.resultsBar`, `.select`, drawer mobilny. **Siatka 1:1 z ofertami.**
- `LoadMoreButton`, `usePaginatedList`.

### `EventsFilters` — różnice względem `OffersFilters`

Zamiast kategorii/odbioru/sortu:
- **Status** — 3 checkboxy (*Obecne*, *Nadchodzące*, *Zakończone*); domyślnie Obecne+Nadchodzące.
- **Zakres dat** — `DatePickerInput type="range"` (`@mantine/dates`, już w projekcie:
  `DatesProvider` w `main.tsx`, `DatePickerInput` używany w `EventForm.tsx`). Oba końce
  opcjonalne; wartość ↔ URL `from`/`to` (`YYYY-MM-DD`). Locale polskie z `DatesProvider`.
- **Presety dat** — chipy nad kalendarzem: „Dziś", „Najbliższe 7 dni". Klik ustawia
  `from`/`to` w buforze filtrów (patrz niżej). Nie wprowadzają nowego parametru URL —
  zapisują się jako konkretne `from`/`to` (link współdzielny).
- **Odległość** — ten sam blok promienia co w ofertach; aktywny dopiero po wskazaniu
  miejscowości (gdy `point` ustawiony).
- Brak sortownika.

Mobilny drawer filtrów i przycisk „Zastosuj/Wyczyść" jak w ofertach (bufor `eventFilterDraft`).

### Presety dat — stan wyliczany, nie przechowywany

`eventDatePresets.ts` (czyste, testowalne funkcje):
- `presetRange(id, today)` → `{ from, to }` dla `id ∈ {'today','next7'}`:
  - `today`: `from = to = dziś`,
  - `next7`: `from = dziś`, `to = dziś + 6` (obejmuje nadchodzący weekend, też długi).
- `matchPreset(from, to, today)` → `presetId | null` — który preset (jeśli którykolwiek)
  daje dokładnie taki zakres dla „dziś".

Zasada: **aktywność chipa jest derywowana** przez `matchPreset(draft.from, draft.to, dziś)` —
nigdzie nie trzymamy „wybranego presetu". Stąd zachowania wychodzą same:
- klik w preset → ustawia `from`/`to` w buforze; chip podświetlony, bo zakres teraz pasuje,
- ręczna zmiana daty w kalendarzu → zakres przestaje pasować → chip gaśnie automatycznie,
- klik w aktywny preset ponownie → czyści `from`/`to` (toggle off).

„Dziś" liczone przez `dayjs()` w komponencie (kod frontu — bez ograniczeń `Date.now`).

### `useEventCatalog`

Analog `useCatalog`: czyta filtry z URL (`applied`), `apply(next)` przepisuje URL
(bez reloadu), `usePaginatedList` paginuje `getPublicEvents(applied, cursor)`. Zwraca
`{ applied, items, loading, loadingMore, hasMore, error, apply, loadMore }`.

### API (frontend)

**`frontend/src/api/events.ts`** — dodać `getPublicEvents(filters, cursor?)`:
buduje query-string z `eventCatalogParams` i woła `GET /api/public/events`. Zwraca
`Page<MyEvent>`. Wzorzec `getPublicOffers` z `api/offers.ts`.

---

## Warstwa 3 — Wspólna karta wydarzenia

`FarmerEventCard` jest dziś w `pages/Farmer/`, a użyje jej też katalog `/wydarzenia`.
Aby nie importować komponentu „Farmer" do „Events":

- **Przenosimy** `pages/Farmer/FarmerEventCard.tsx` → `components/EventCard/EventCard.tsx`
  (wspólny komponent, jak `OfferCard`). Aktualizujemy import w `FarmerPage.tsx` (1 linia)
  oraz nazwę komponentu.
- **Dodajemy prop `showOrganizer?: boolean`:**
  - katalog `/wydarzenia` (`showOrganizer`): podtytuł = **nazwa organizatora**
    (`event.organizerName`) — różni rolnicy, to istotna informacja,
  - strona gospodarstwa (domyślnie `false`): podtytuł = **liczba uczestników** (jak teraz).

Wygląd kafla bez zmian (`OfferCard` ze slotami `tag`/`subtitle`/`meta`).

---

## Warstwa 4 — Strona gospodarstwa: wyszukiwarka respektuje zakładkę

Dziś `useFarmerSearch.go()` zawsze nawiguje do `/`. Zmiana: gdy aktywna zakładka to
*Wydarzenia*, ta sama wyszukiwarka (fraza/miejscowość/GPS) nawiguje do **`/wydarzenia`**
z tymi samymi parametrami (`q`, `lat`, `lng`, `loc`, `km`).

Realizacja: `useFarmerSearch` dostaje aktualną zakładkę (np. `tab` z `FarmerPage`,
przekazany jako argument/akcesor), a `go()` wybiera bazę `'/wydarzenia'` vs `'/'`.
Geokodowanie, podpowiedzi i GPS bez zmian.

Uwaga: parametr `loc` jest tylko etykietą wyświetlaną; `useEventCatalog` musi czytać
te same parametry co katalog ofert (`q,lat,lng,loc,km`), by przejście było płynne.

---

## i18n

Nowy klucz główny `events.*` w `src/core/locale/locale.ts`:
- `events.hero.*` (eyebrow, tytuł, hinty),
- `events.filters.status.*` (etykiety 3 checkboxów), `events.filters.dateRange.*`,
- `events.results.countSuffix`, `events.empty`, `events.error`.

Statusy na kafelku reużywają istniejących `account.events.status.*` (przez wspólny
`EventCard`). Bez tekstów na sztywno w JSX.

---

## Routing

`/wydarzenia` już zarejestrowane w `core/router.tsx` (placeholder `EventsPage`). Po
przepisaniu komponentu trasa działa bez zmian w routerze. `/wydarzenia/:slugId`
(szczegóły) pozostaje bez zmian.

---

## Plan testów (skrót)

- Backend: testy `event_catalog_select` (parsowanie + WHERE), jak wyżej.
- Frontend: testy jednostkowe `eventCatalogParams` (URL ↔ filtry, w tym `from/to/status`)
  oraz `eventDatePresets` (`presetRange` dla obu presetów, `matchPreset` trafia/nie trafia,
  granica `dziś+6`).
- Weryfikacja autora w przeglądarce (zgodnie z konwencją projektu): `/wydarzenia`
  filtry + wyszukiwarka, przełączenie zakładki na stronie gospodarstwa → `/wydarzenia`.
- Bramki: `tsc -b`, eslint, build (front), testy backendu.

## Uwaga procesowa

Zgodnie z `CLAUDE.md` autor commituje ręcznie po review — **nie commitujemy** tego
dokumentu ani kodu. Plik zostaje w drzewie roboczym do wglądu.
