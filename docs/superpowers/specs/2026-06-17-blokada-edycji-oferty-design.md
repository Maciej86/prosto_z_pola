# Spec — blokada edycji oferty z aktywnymi rezerwacjami + „ostatnia operacja" w karcie rezerwacji

**Data:** 2026-06-17
**Status:** zatwierdzony do implementacji

## Cel

Dwie powiązane zmiany wokół cyklu życia rezerwacji:

- **A. Blokada edycji oferty (rolnik):** dopóki oferta ma rezerwację „w toku"
  (status `pending` lub `confirmed`), nie można jej edytować. Formularz edycji
  pokazuje powód i jest wyłączony; backend odrzuca zapis (autorytatywnie).
- **B. „Ostatnia operacja" w karcie rezerwacji (klient i rolnik):** karta pokazuje
  zdarzenie + datę ostatniej zmiany statusu, np. „Odebrano – 20.06.2026".
- **C. Zamrożona cena na rezerwacji (snapshot):** rezerwacja zapamiętuje cenę z chwili
  złożenia. Późniejsza podwyżka w ofercie NIE zmienia ceny na istniejących
  rezerwacjach. Np. rezerwacja z września ma 2,00 zł, z października 2,50 zł — choć to
  ta sama oferta. Karta pokazuje cenę jednostkową + sumę.

## Decyzje (ustalone w brainstormingu)

1. **Statusy blokujące edycję:** `pending` (czeka na rolnika) i `confirmed`
   (potwierdzona, czeka na odbiór). **Nie blokują:** `fulfilled` (odebrana),
   `rejected` (odrzucona), `cancelled` (wycofana przez klienta).
2. **Komunikat blokady (rolnik):** sam tekst-powód, bez daty/nazwiska — np.
   „Oferta ma rezerwacje bez zatwierdzonego odbioru — nie można jej teraz edytować.".
3. **„Ostatnia operacja" (B):** widoczna w OBU perspektywach karty (klient i rolnik).
   Format: etykieta zdarzenia (czas przeszły) + data `updated_at`. Dla `pending`
   `updated_at` ≈ `created_at`.

## Część A — Blokada edycji

### Backend

- **Nowe zapytanie** `backend/src/query/offers/offer_has_active_reservations.ts`:
  - `SELECT EXISTS(SELECT 1 FROM reservations WHERE offer_id = :offerId AND status IN ('pending','confirmed')) AS blocked`.
  - Zwraca `boolean`. Funkcja strzałkowa.
- **`update_offer.ts`** — przed `UPDATE` woła `offer_has_active_reservations(offerId)`;
  jeśli `true` → `return fail('api.offers.lockedByReservations')`. (Chroni też przed
  wyścigiem: rezerwacja mogła wpaść między wczytaniem formularza a zapisem.)
- **`get_my_offer.ts`** — zwraca dodatkowo `editable: boolean` (= NIE ma aktywnych
  rezerwacji). Reużywa `offer_has_active_reservations`. Pole dodane do `OfferDetailRow`.
- **i18n backendu (klucze błędów)** — `api.offers.lockedByReservations` (mapowane na
  komunikat frontu).

### Frontend

- **Typ** `OfferDetail` (`src/types/models.ts`) zyskuje `editable: boolean`.
- **`OfferForm` / strona edycji:** gdy `editable === false`:
  - na górze formularza **Alert** (kolor honey/ostrzegawczy) z tekstem
    `offers.form.lockedByReservations`,
  - wszystkie pola i przycisk „Zapisz" **wyłączone** (`disabled`),
  - (defensywnie) gdyby zapis i tak poszedł i backend zwrócił
    `api.offers.lockedByReservations` → toast z tym komunikatem.
- **i18n frontu:**
  - `offers.form.lockedByReservations` = „Oferta ma rezerwacje bez zatwierdzonego
    odbioru — nie można jej teraz edytować."
  - mapowanie klucza błędu API `api.offers.lockedByReservations` na ten sam tekst
    (jak inne `api.*` komunikaty).

**Zakres blokady — TYLKO edycja pól (`update_offer`).** Świadoma decyzja:

- **Ukrycie (archiwizacja) i twarde usunięcie oferty są ZAWSZE dozwolone**,
  niezależnie od rezerwacji. Powód produktowy: ktoś mógł podjechać do rolnika bez
  kodu QR i wykupić cały zapas — rolnik musi móc natychmiast zdjąć/ukryć ofertę.
  Trasy `archive`/`restore`/`delete` NIE dostają guardu rezerwacji (twarde usunięcie
  i tak kasuje rezerwacje kaskadą FK — to akceptowane).
- Szkice nie mają rezerwacji → zawsze edytowalne.

## Część B — „Ostatnia operacja" w karcie rezerwacji

### Backend

- **`reservation_select.ts`** — do `RESERVATION_SELECT` dodać `r.updated_at AS updatedAt`;
  do `ReservationDbRow` i `ReservationRow` dodać `updatedAt: string` (mapowane jak
  `createdAt`). (Kolumna `updated_at` już istnieje — `ON UPDATE CURRENT_TIMESTAMP`.)

### Frontend

- **Typ** `Reservation` (`src/types/models.ts`) zyskuje `updatedAt: string`.
- **`ReservationCard.tsx`** (obie perspektywy): w nagłówku karty, w miejscu obecnej
  daty `formatDate(r.createdAt)`, pokazujemy **zdarzenie + datę ostatniej operacji**:
  `{t(lastOpKey)} – {formatDate(r.updatedAt)}`, gdzie `lastOpKey` zależy od statusu.
  Kolorowy Badge statusu zostaje (sygnał wizualny / „kwit z targu").
- **i18n** — nowy zestaw `account.reservations.lastOp`:
  - `pending: "Zarezerwowano"`
  - `confirmed: "Potwierdzono"`
  - `fulfilled: "Odebrano"`
  - `rejected: "Odrzucono"`
  - `cancelled: "Anulowano"`

  Przykład renderu: „Odebrano – 20.06.2026".

## Część C — Zamrożona cena na rezerwacji (snapshot)

### Baza

- **Migracja** (i `schema.sql`): do `reservations` dodać dwie kolumny snapshotu
  ceny jednostkowej (mirror cen oferty):
  ```sql
  ALTER TABLE reservations
    ADD COLUMN price_crate        DECIMAL(10,2) NULL AFTER qty_self_harvest,
    ADD COLUMN price_self_harvest DECIMAL(10,2) NULL AFTER price_crate;
  ```
  Stare rezerwacje (sprzed migracji) mają `NULL` → karta po prostu nie pokazuje dla
  nich ceny (łagodnie). Dotyczy bazy dev — odtworzenie ze `schema.sql` / re-seed też
  je doda.

### Backend

- **`create_reservation.ts`:**
  - rozszerzyć SELECT oferty o `price_crate, price_self_harvest`;
  - w INSERT zapisać snapshot TYLKO dla zarezerwowanych sposobów:
    `price_crate = (qtyCrate != null ? offer.price_crate : null)`,
    `price_self_harvest = (qtySelfHarvest != null ? offer.price_self_harvest : null)`.
- **`reservation_select.ts`:** dodać `price_crate AS priceCrate, price_self_harvest AS
  priceSelfHarvest`; w `ReservationRow` pola `priceCrate: number | null`,
  `priceSelfHarvest: number | null` (DECIMAL→`Number()` jak inne ceny).

### Frontend

- **Typ** `Reservation` zyskuje `priceCrate: number | null`, `priceSelfHarvest: number | null`.
- **`ReservationCard.tsx`** — w istniejącej rozpisce sposobów (`breakdown`: 🧺 skrzynka /
  🍂 samozbiór, każdy z `qty`) dla pozycji z ceną dokładamy:
  - cenę jednostkową, np. „2,00 zł/{jednostka}",
  - sumę pozycji = `qty × cena`, np. „= 10,00 zł".
  - na dole **suma łączna** wszystkich pozycji (gdy są dwa sposoby).
  - gdy snapshot ceny `null` (stara rezerwacja / brak ceny) → pokazujemy samą ilość,
    bez ceny (jak dziś).
- Format ceny: po polsku, przecinek, „zł" (jak `fmt` w `OfferPricing`). Jednostka z
  `unitForms`/`unitName` (już w karcie).
- **i18n:** ewentualny klucz `account.reservations.total` = „Razem" (suma łączna);
  format „/jednostka" budujemy z istniejących form jednostki.

**Uwaga (świadome ograniczenie):** snapshotujemy tylko CENĘ. Etykieta jednostki nadal
pochodzi z bieżącej oferty (`unit_id`) — gdyby rolnik po zakończeniu rezerwacji zmienił
jednostkę oferty, etykieta mogłaby się rozjechać. To rzadki przypadek i poza zakresem
(YAGNI); cena pozostaje poprawna.

## Przepływ danych

**A:** Rolnik otwiera edycję → `get_my_offer` zwraca `editable`. `false` → Alert +
wyłączony formularz. Próba zapisu (gdyby) → `update_offer` sprawdza
`offer_has_active_reservations` → `fail('api.offers.lockedByReservations')` → toast.

**B:** Lista rezerwacji (klient/rolnik) → `reservation_select` zwraca `updatedAt` →
karta renderuje „{zdarzenie} – {data}".

**C:** Tworzenie rezerwacji → `create_reservation` kopiuje ceny oferty do
`reservations.price_*` (snapshot). Lista → `reservation_select` zwraca `priceCrate`/
`priceSelfHarvest` → karta liczy `qty × cena` i sumę. Późniejsza edycja oferty NIE
rusza już zapisanych rezerwacji.

## Obsługa błędów / przypadki brzegowe

- Rezerwacja zmienia status między wczytaniem a zapisem → backend i tak odrzuca
  (guard w `update_offer`), front pokazuje toast; po odświeżeniu `editable` aktualne.
- Oferta bez rezerwacji / szkic → `editable = true`, formularz normalny.
- `updated_at` dla `pending` = czas utworzenia (brak przejścia) → „Zarezerwowano – [data]".
- Oferta zarchiwizowana z aktywnymi rezerwacjami — poza zakresem (nie edytujemy tu
  logiki archiwum).

## Reuse

- `offer_has_active_reservations` współdzielone przez `update_offer` i `get_my_offer`.
- `ReservationCard` (istniejący, obie perspektywy), `formatDate`, etykiety statusów.
- `RESERVATION_STATUS_META` (Badge) bez zmian.
- `reservation_select` (jedno źródło SELECT dla list klienta i rolnika — `updatedAt`
  i ceny dodajemy raz, działają w obu).
- Snapshot ceny: rozszerzenie istniejącego `create_reservation` (bez nowej tabeli).

## Testy

- Backend: `offer_has_active_reservations` — logika to pojedyncze zapytanie DB; w repo
  brak harnessu DB dla zapytań → weryfikacja przez `tsc --noEmit` + ręczny test.
  (Jeśli pojawi się sens, można dodać test czystej logiki, ale tu jej brak.)
- Frontend: bez nowej infrastruktury testów; `tsc -b`, eslint, ręczny test (autor):
  edycja oferty z aktywną rezerwacją (blokada + Alert), edycja oferty bez rezerwacji
  (działa), karta rezerwacji pokazuje „zdarzenie + data" w obu perspektywach, oraz
  zamrożoną cenę (jednostkowa + suma).
- Migracja C: po `ALTER TABLE reservations` (autor) — nowa rezerwacja zapisuje ceny;
  po podniesieniu ceny oferty stara rezerwacja nadal pokazuje cenę sprzed zmiany.

## Poza zakresem (YAGNI)

- Edycja częściowa (np. tylko opis/zdjęcia przy aktywnych rezerwacjach) — blokujemy
  całość.
- Historia wszystkich operacji (audit timeline) w karcie — pokazujemy tylko ostatnią.

(Uwaga: blokada archiwizacji/usuwania to NIE „poza zakresem" tylko świadoma decyzja
„zawsze dozwolone" — patrz sekcja „Zakres blokady" w części A.)
