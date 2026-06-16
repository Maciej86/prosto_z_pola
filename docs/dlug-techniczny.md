# Dług techniczny — do poprawy później

Punkty wyłapane podczas code review zmian (rezerwacje + opinie + maile + odmiana jednostek,
2026-06-16). Świadomie odłożone — nie blokują MVP, ale warto je domknąć. Pogrupowane wg priorytetu.

---

## 1. Indeks złożony pod listowanie opinii  ·  ✅ ZROBIONE (2026-06-16)

**Było:** tabela `reviews` miała indeks tylko na `farmer_id` (`idx_reviews_farmer`); analogicznie
`reservations` miała jednokolumnowe `idx_reservations_offer`/`idx_reservations_customer`. Zapytania
list (`WHERE … = X ORDER BY updated_at|created_at DESC`) sortowały w pamięci (*filesort*).

**Zrobione:** jednokolumnowe indeksy zastąpione złożonymi (kolumna FK zostaje pierwsza, więc FK dalej
obsłużone — bez redundancji):
- `reviews`: `idx_reviews_farmer_updated (farmer_id, updated_at)`
- `reservations`: `idx_reservations_offer_created (offer_id, created_at)`,
  `idx_reservations_customer_created (customer_id, created_at)`

Zmiana w `backend/db/schema.sql` (źródło prawdy dla świeżych baz) + zaaplikowana na dev-bazie
(`ADD` nowych przed `DROP` starych — FK ani razu bez indeksu). `EXPLAIN` potwierdza użycie indeksu
z `Backward index scan` i brak `filesort`.

**Świadomie pominięte:** `list_reviews_by` (`WHERE author_id … ORDER BY updated_at`) wciąż robi
filesort — ale `author_id` jest pierwszą kolumną unikalnego `uq_reviews_pair`, więc lookup jest
pokryty, a przy małej tabeli sort kilku wierszy nie jest wart czwartego indeksu.

---

## 2. Odmiana jednostek trzymana w kodzie, nie w bazie  ·  ✅ ZROBIONE (2026-06-16)

**Było:** polskie formy odmiany jednostek (1 pęczek / 2 pęczki / 5 pęczków) były zaszyte jako mapa
po `slug` w DWÓCH plikach: `frontend/src/core/format/units.ts` i `backend/src/lib/units-pl.ts`.

**Zrobione:** formy przeniesione do tabeli `units` (kolumny `name_one` / `name_few` / `name_many`,
NOT NULL). Podział: w bazie żyją DANE (formy), w kodzie zostaje REGUŁA językowa
(`Intl.PluralRules('pl')` wybiera 1 z 3 form). Mapy `UNIT_FORMS` usunięte z obu plików;
`unitNoun`/`formatQuantity`/`formatQuantityPl` przyjmują teraz `UnitForms { one, few, many }`.

Formy podróżują z wierszem tą samą drogą co `unitName`/`unitSlug` (przez JOIN do `units`):
`reservation_select` (→ `Reservation.unitForms`), `list_public_offers` (→ `PublicOffer.unitForms`),
zapytanie maila w `notify.ts`. `list_units` zwraca `forms` (gotowe pod przyszły panel admina).
Schemat + seed w `schema.sql`; kolumny dodane i wypełnione na dev-bazie. tsc/eslint/build zielone,
72 testy backendu przechodzą.

**Do zrobienia w panelu admina (gdy powstanie):** UI do edycji `name_one/few/many` przy dodawaniu
jednostki — kod już czyta formy z bazy, więc dodanie jednostki nie wymaga zmian w kodzie/redeployu.

---

## 3. Krucha kolejność montowania routerów (`offersApi`)  ·  ✅ ZROBIONE (2026-06-16)

**Było:** `offersApi` na szerokim `/api` miał router-level `requireFarmer`, który odpalał się dla
KAŻDEJ ścieżki pod `/api` — więc węższe routery musiały być montowane PRZED nim, inaczej klienci
dostawaliby 403. Niejawna pułapka kolejności.

**Zrobione:** strażnik zdjęty z poziomu routera; w `offers_api.ts` zdefiniowana stała
`const farmerOnly = [requireAuth, requireFarmer]` i rozwinięta spreadem na każdą z 9 tras
(`offersApi.get('/units', ...farmerOnly, handler)` itd.). `offersApi` nie blokuje już ścieżek
spoza własnych tras — kolejność montowania przestała mieć znaczenie dla poprawności (komentarz
w `server.ts` zaktualizowany; offersApi zostaje ostatni już tylko porządkowo).

**Weryfikacja behawioralna:** `/api/units` bez tokenu → 401 (strażnik chroni), `/api/nieistnieje`
→ 404 fall-through (wcześniej router-guard zwracałby 401). tsc + 72 testy zielone.

---

## 4. Audyt bez e-maila aktora dla rezerwacji/opinii (i ofert)  ·  ✅ ZROBIONE (2026-06-16)

**Było:** token JWT niesie tylko `{ sub, role }` — bez e-maila, więc zdarzenia audytu z tras, gdzie
e-mail nie był znany (oferty, rezerwacje, opinie, lokalizacja) zapisywały `user_email = null`. Po
`ON DELETE SET NULL` na `user_id` traciły całą atrybucję.

**Zrobione (wariant „dociąganie w writeAudit", nie e-mail w tokenie):** w `writeAudit` dodany guard —
gdy `userEmail == null && userId != null`, dociągamy aktualny e-mail z `users` (jeden SELECT po PK).
Wszystkie miejsca `userEmail: null` (oferty/rezerwacje/opinie/lokalizacja) dostają atrybucję BEZ
zmian w nich. Akcje systemowe (cron, `userId: null`) zostają bez e-maila. Wybrano ten wariant zamiast
e-maila w tokenie ze względu na minimalizację danych RODO (e-mail nie wchodzi do JWT w pamięci frontu)
i mały, lokalny zasięg.

**Weryfikacja:** sonda `writeAudit` — `userId=21, userEmail=null` → wpis dostał `tester@…`;
`userId=null` → `user_email` został null. tsc + 72 testy zielone. (Anonimizacja e-maila przy usuwaniu
konta to osobny temat — tu nieruszana; `account_delete` nadal podaje e-mail jawnie przed usunięciem.)

---

## 5. Nadmiarowe zapytania na ścieżkach zapisu/odczytu  ·  częściowo ZROBIONE (2026-06-16)

- **`notify.ts`** — ⏸️ ZOSTAWIONE świadomie. Analiza: wołacze mają w scope tylko IDENTYFIKATORY
  (`offerId/sellerId/customerId`), a nie dane wyświetlane (e-maile, nazwy, tytuł, jednostka+formy),
  więc SELECT z JOIN-ami jest w zasadzie niezbędny. Przekazanie 3 ID nic nie oszczędza; jedyne
  realnie zbędne to `verdict`/`comment` w `notifyNewReview` — nie warte poszerzania kontraktu notify.
- **`get_reservation_by_code.ts`** — ✅ ZROBIONE. `mapReservationRows` dostał opcję `withPhotos`;
  strona skanu woła z `withPhotos:false` (potwierdzono: front używa `offerPhoto` tylko w kartach list,
  nie na skanie). Bez zbędnego round-tripa po zdjęcie.
- **Limit/paginacja list** — ✅ ZROBIONE. Paginacja KURSOROWA (15/stronę) dla 4 list
  (`/api/reservations/mine|incoming`, `/api/reviews/about-me|mine`): kursor nieprzezroczysty
  `(sortValue,id)`, zapytania pobierają `limit+1` (wykrycie kolejnej strony), zwracają
  `{ items, nextCursor }`. Front: reużywalny hook `usePaginatedList`, przycisk „Pokaż więcej"
  (frontend-design), Przegląd `pageSize:6` (pokazuje 5 + link). Spec/plan w `docs/superpowers/`.
  Weryfikacja: granica kursora przetestowana behawioralnie (strona=1, brak duplikatów, sameOrder),
  `tsc -b` + `eslint` + `vite build` + 75 testów backendu zielone.
  UWAGA procesowa: front sprawdzaj `tsc -b` (root `tsconfig.json` to solucja z `references` — `tsc
  --noEmit` NIE typuje `src`); `vite build` nie typuje.

---

## 6. Drobiazgi UX  ·  ✅ ZROBIONE (2026-06-16)

- **`ReserveModal`** — ✅ Stan ilości zmieniony z `number` na `number | ''` (`useReserve.ts`):
  wyczyszczenie pola zostawia je puste (`onChange` mapuje nie-liczbę na `''`, nie na `1`).
  Walidacja przez type-guard `isPos(q): q is number = typeof q === 'number' && q > 0` — `canSubmit`
  i payload `createReservation` wysyłają ilość tylko dla dodatniej liczby, inaczej `null`. Klient
  może swobodnie skasować i wpisać nową wartość. tsc -b + eslint zielone. (Zachowanie w przeglądarce
  do potwierdzenia przez autora.)
