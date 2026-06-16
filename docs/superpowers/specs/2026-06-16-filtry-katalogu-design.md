# Filtry i paginacja publicznego katalogu ofert

**Data:** 2026-06-16
**Status:** zatwierdzony do planu implementacji
**Dotyczy:** strona główna (`/`) — publiczny katalog ofert

## Cel

Uruchomić realne filtrowanie, sortowanie, wyszukiwanie tekstowe i paginację
publicznego katalogu ofert. Dziś panel filtrów i kontrolki w hero są wyłącznie
prezentacją — żadnej logiki. Filtry mają być **zazębiające się**, dzielić się
linkiem (stan w URL), a lista doładowywać przyciskiem „Pokaż więcej".

## Kluczowe decyzje (z brainstormingu)

1. **Wszystko po stronie backendu.** Filtrowanie, sortowanie i paginacja
   wykonuje SQL. Powód: paginacja jest serwerowa, a filtrowanie po stronie
   klienta i paginacja serwerowa wykluczają się — klient widziałby tylko
   wycinek danych (a filtr odległości w ogóle wymagałby pobrania wszystkich
   ofert). Robimy filtry + paginację za jednym razem.
2. **Stan filtrów w URL** (query params) jest źródłem prawdy. Daje
   współdzielenie linków i „synchronizację z URL" za darmo.
3. **Zazębianie:** wewnątrz jednej grupy = LUB, między grupami = ORAZ.
   Np. „(owoce LUB warzywa) ORAZ (gotowe do odbioru)".
4. **Filtr odległości potrzebuje punktu odniesienia.** Źródła punktu (wpadają
   w to samo miejsce): wpisana miejscowość (geokodowana), przycisk GPS,
   prefill zapisanej lokalizacji zalogowanego. Brak punktu → odległość i sort
   „Najbliżej" nieaktywne.
5. **Sortowanie:** `newest` (domyślne), `cheapest`, `nearest`. „Najlepiej
   oceniane" **usunięte** z tej iteracji — `PublicOffer` nie niesie oceny
   rolnika (wymagałoby zmiany payloadu), a ocena dotyczy rolnika, nie produktu
   (mylące). Wróci później z jednoznaczną etykietą.
6. **Paginacja:** kursor keyset, przycisk „Pokaż więcej" — identyczny wygląd
   i animacja jak przy rezerwacjach panelu (wspólny `LoadMoreButton`).
7. **Kategorie w URL/API po `slug`** (`cat=czeresnie`), nie po id — czytelny,
   współdzielny link.
8. **Jawne wyzwalanie filtrów przyciskiem „Filtruj"** (nie „na bieżąco") —
   patrz sekcja „Wyzwalanie filtrów".

## Wyzwalanie filtrów (model: stan roboczy → zatwierdzenie)

Filtry **nie** stosują się natychmiast po kliknięciu. Powód (świadoma decyzja):
unikamy sztormu requestów i wyścigów odpowiedzi przy szybkim przełączaniu,
zyskujemy przewidywalność i spójność desktop/mobile.

- **Panel filtrów** (kategorie, odbiór, odległość/`km`) trzyma **lokalny stan
  roboczy** (pending). Przełączanie kontrolek **nie** dotyka URL ani nie odpala
  zapytań. Dopiero **„Filtruj"** zatwierdza pending → zapis do URL → `fetchPage`
  się zmienia → ładuje stronę 1.
- **Przycisk „Filtruj" jest nieaktywny, dopóki w panelu nie zaznaczono żadnego
  filtra** — aktywuje się, gdy wybrane jest ≥1 kryterium (kategoria / odbiór /
  odległość). Zapobiega zatwierdzaniu „pustego" filtra.
- **Pasek hero** (`q` + miejscowość) ma **własny** przycisk „Szukaj" —
  zatwierdza frazę i geokoduje miejscowość. Przycisk GPS ustawia punkt od razu.
  (Górna wyszukiwarka i lewy rail filtrów to dwa osobne, znane użytkownikom
  mechanizmy zatwierdzania.)
- **Sortowanie** stosuje się **natychmiast** — to nie filtr, lecz zmiana
  kolejności tego samego zbioru (jeden klik, znikome ryzyko wyścigu).
- **„Wyczyść"** czyści filtry panelu i **od razu stosuje** (powrót do pełnego
  katalogu), zostawiając frazę i miejscowość z hero.
- **Mobilna szuflada:** przycisk „Filtruj" pełni rolę „Pokaż wyniki" i zamyka
  szufladę po zatwierdzeniu.
- URL aktualizuje się **tylko przy zatwierdzeniu** → współdzielony link niesie
  zawsze stan zastosowany (nie roboczy).

Wyścigi: model jawny mocno je ogranicza, a istniejący `usePaginatedList`
i tak czyści poprzedni efekt przy zmianie `fetchPage` (spóźniona strona 1
ignorowana). Domykamy analogicznie wiszące „Pokaż więcej" przy zmianie filtrów.

## Architektura i przepływ danych

```
URL (?q&cat&pickup&lat&lng&km&sort)
   │  (źródło prawdy filtrów)
   ▼
fetchPage(cursor?)  ── memoizowany po serializacji filtrów ──┐
   │                                                          │
   ▼                                                          │
GET /api/public/offers?...&cursor=...   ◄─ „Pokaż więcej" ────┘
   │
   ▼
{ items: PublicOffer[], nextCursor: string | null }
   │
   ▼
usePaginatedList → lista + LoadMoreButton
```

Zmiana filtra ⇒ nowy `fetchPage` (zmiana referencji) ⇒ `usePaginatedList`
przeładowuje **stronę 1**. „Pokaż więcej" ⇒ ten sam `fetchPage` z kursorem ⇒
doklejenie kolejnej strony. Kategorie do panelu filtrów nadal osobnym,
niepaginowanym zapytaniem (`GET /api/public/categories`).

## Kontrakt API — `GET /api/public/offers`

Trasa już istnieje (publiczna, bez logowania). Rozszerzamy ją o query params
i paginację.

| Param    | Wartości                          | Rola                                            |
|----------|-----------------------------------|-------------------------------------------------|
| `q`      | tekst                             | szukaj w tytule/opisie/nazwie gospodarstwa/kategorii |
| `cat`    | slugi po przecinku                | kategorie (LUB w grupie)                        |
| `pickup` | `crate` i/lub `self` po przecinku | sposób odbioru (LUB w grupie)                   |
| `lat`    | float                             | szerokość punktu odniesienia                    |
| `lng`    | float                             | długość punktu odniesienia                      |
| `km`     | `5` \| `25` \| `50` \| `100`      | promień; `100` = bez górnego limitu („100+")    |
| `sort`   | `newest` \| `cheapest` \| `nearest` | sortowanie (domyślnie `newest`)               |
| `cursor` | nieprzezroczysty (base64url)      | następna strona (brak = strona 1)               |
| `limit`  | int (domyślnie 15, z clampem)     | rozmiar strony                                  |

**Odpowiedź:** `{ items: PublicOffer[], nextCursor: string | null }` w kopercie
`ok()` (jak istniejące `Page<T>`).

### Nowy endpoint — `GET /api/public/geocode?q=`

Geokodowanie miejscowości musi działać dla **anonima** (odległość dla każdego),
a istniejący `/api/location/geocode` jest za `requireAuth`. Dokładamy publiczny
odpowiednik pod `publicApi`, **reużywający** `lib/geocode.ts` (`geocodeAddress`,
proxy do Nominatim PL) — ta sama walidacja `q` (≤200 znaków) i kształt wyniku
`GeocodeResult[]`. Front katalogu woła ten endpoint zamiast wersji za logowaniem.

**Walidacja wejścia (backend):**
- `sort` spoza whitelisty → `newest`; `km` spoza zbioru → brak filtra odległości;
  `pickup`/`cat` — nieznane wartości pomijane.
- `lat`/`lng` parsowane do float; brak poprawnego punktu ⇒ `km` ignorowane
  **oraz** `sort=nearest` → fallback `newest`. (Front i tak blokuje te
  kontrolki bez punktu — zachowania są spójne.)
- `limit` clampowany (jak `clampLimit` w rezerwacjach).

## Filtrowanie i sortowanie w SQL

Bazujemy na istniejącym `list_public_offers` (`WHERE o.status='active'`,
JOIN-y do `categories`/`units`/`users`, zdjęcia jednym zapytaniem `IN`).

- **`q`** → `WHERE (o.title LIKE :q OR o.description LIKE :q OR farmName LIKE :q
  OR c.name LIKE :q)` (case-insensitive, `%term%`).
- **Kategorie** → `c.slug IN (:slugs)`.
- **Odbiór** → `(o.pickup_crate = 1 OR o.pickup_self_harvest = 1)` zależnie od
  zaznaczonych wartości (jedna lub obie).
- **Odległość** → wzór haversine na `o.lat/o.lng` i `:lat/:lng`
  (promień Ziemi 6371 km, z `LEAST(1, …)` przeciw błędom domeny `ACOS`):
  - filtr: dystans `<= :km` (gdy `km` < 100; `100` = bez limitu),
  - oferty bez współrzędnych (`lat`/`lng` NULL) **wypadają**, gdy odległość
    aktywna (nie da się dowieść, że są w promieniu),
  - opcjonalna optymalizacja: wstępny bounding-box po `idx_offers_geo` przed
    haversine (może wejść w tej iteracji lub później — nie zmienia kontraktu).
- **Cena (`cheapest`)** → po **niższej** z `price_crate`/`price_self_harvest`;
  oferty bez żadnej ceny na końcu.

### Kursor zależny od sortu (najtrudniejszy element)

Keyset musi pasować do `ORDER BY`, więc „wartość" w kursorze zależy od sortu:

| `sort`    | `ORDER BY`                          | wartość kursora        |
|-----------|-------------------------------------|------------------------|
| `newest`  | `o.published_at DESC, o.id DESC`    | `published_at`         |
| `cheapest`| `effective_price ASC, o.id ASC`     | cena efektywna         |
| `nearest` | `dist ASC, o.id ASC`                | dystans (km)           |

Wzorujemy się na `reservation_select.ts`: nowy `offer_select.ts` z
`buildOfferPage(rows, limit)` i `offerCursorWhere(sort, cursor)` budującym
warunek keyset właściwy dla danego sortu. Wzorzec pobierania `LIMIT n+1`
i wykrywania `nextCursor` jak w istniejących listach. `lib/cursor.ts`
(`encodeCursor`/`decodeCursor`) reużywamy — `value` to string, więc cena/dystans
kodujemy jako string.

## Front

- **`api/offers`:** `getPublicOffers` zmienia sygnaturę na
  `(filters, cursor?) => Promise<Page<PublicOffer>>`. `getPublicCategories`
  bez zmian.
- **Hook:** zamiast jednorazowego `useOffers` — `usePaginatedList` z
  `fetchPage` budowanym z URL (memoizacja po serializacji filtrów). Osobny hook
  `useGeoPoint()` zarządza punktem odniesienia (geokod miejscowości przez nowy
  publiczny `GET /api/public/geocode`, GPS przez `navigator.geolocation`,
  prefill zapisanej lokalizacji zalogowanego z `/api/location`), zapisując
  `lat/lng/loc` do URL. Stan filtrów czytany/zapisywany przez `useSearchParams`.
- **`LoadMoreButton`** przeniesiony z `pages/Account/shared` do wspólnego
  miejsca (`components/`), bo używają go teraz panel i katalog publiczny.
  Importy w panelu zaktualizowane. Wygląd/animacja bez zmian.
- **`OffersFilters`** — kontrolki sterowane **lokalnym stanem roboczym**
  (pending), nie URL. Segment odległości nieaktywny + podpowiedź gdy brak
  punktu. Przycisk **„Filtruj"** zatwierdza pending do URL (na mobile pełni rolę
  „Pokaż wyniki" i zamyka szufladę). „Wyczyść" czyści filtry panelu i od razu
  stosuje (powrót do pełnego katalogu), zostawia frazę i miejscowość z hero.
  Pending inicjowany z bieżącego URL przy wejściu (link współdzielony →
  kontrolki odzwierciedlają zastosowane filtry). Przycisk „Filtruj" disabled,
  gdy w pending nie zaznaczono żadnego filtra (≥1 kryterium → aktywny).
- **Hero** — pola `q` i miejscowość sterowane; „Szukaj" zatwierdza frazę i
  geokoduje miejscowość (zapis do URL od razu); przycisk „📍 użyj mojej
  lokalizacji" (GPS) ustawia punkt natychmiast.
- **Sort `<select>`** — sterowany, stosuje się **natychmiast** (zapis do URL bez
  „Filtruj"); bez opcji „Najlepiej oceniane"; „Najbliżej" zablokowane bez punktu.
- **Stany:** licznik „X ofert" pokazuje liczbę po filtrach; osobny komunikat
  pustego wyniku po filtrach („Brak ofert dla wybranych filtrów — poluzuj
  kryteria") odróżniony od pustego katalogu.

## Współdzielenie linków

URL koduje pełny zestaw filtrów, np.:

```
/?cat=czeresnie&loc=Kraków&lat=50.06&lng=19.94&km=25&sort=nearest
```

- Odbiorca odtwarza identyczny widok (strona 1 wyników).
- Punkt odniesienia jest „zamrożony" w linku (`lat/lng` nadawcy) — odbiorca
  widzi oferty blisko **tego** punktu, nie blisko siebie. Pożądane dla
  „zobacz, ile czereśni w naszej okolicy".
- **Kursor nie trafia do URL** — link niesie filtry, nie głębokość scrolla.

## i18n

- Usunąć `browse.results.sort.topRated`.
- Dodać: etykietę przycisku „Filtruj" (`browse.filters.apply`; na mobile może
  brzmieć „Pokaż wyniki"), podpowiedź braku lokalizacji (segment odległości),
  etykietę przycisku GPS, komunikat pustego wyniku po filtrach
  (`browse.emptyFiltered`).
- Etykieta „Pokaż więcej" dla katalogu (reużyć istniejącą lub dodać
  `browse.loadMore`).

## Testy

**Backend:**
- `offerCursorWhere` / `buildOfferPage` — keyset dla 3 sortów (granice stron,
  brak duplikatów/przeskoków na styku stron).
- Filtr odległości — haversine: punkt wewnątrz / na granicy / poza promieniem;
  oferty z NULL współrzędnych wypadają przy aktywnej odległości.
- Zazębianie grup (LUB w grupie, ORAZ między grupami).
- Walidacja query params — whitelist `sort`/`km`/`pickup`, fallbacki bez punktu.

**Front:**
- Budowa `fetchPage`/serializacji filtrów z URL (zmiana filtra ⇒ reset do
  strony 1) — w zakresie czystej logiki hooka, jeśli da się odizolować.

## Poza zakresem (świadomie)

- Sort „Najlepiej oceniane" (wymaga oceny rolnika w payloadzie + przemyślanej
  etykiety) — osobna iteracja.
- Reverse-geocoding punktu GPS (brak endpointu) — etykieta „Twoja lokalizacja".
- Zmiana modelu danych ofert (kolumny już wystarczają: `lat`, `lng`,
  `idx_offers_geo`).
