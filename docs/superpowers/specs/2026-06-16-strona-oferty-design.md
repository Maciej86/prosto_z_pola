# Strona pojedynczej oferty (`/oferta/:id`)

**Data:** 2026-06-16
**Status:** zatwierdzony do planu implementacji
**Dotyczy:** publiczny widok szczegółów oferty + modal profilu sprzedawcy

## Cel

Zbudować publiczną stronę pojedynczej oferty na podstawie szablonu
`theme/oferta.html`, na komponentach Mantine, z reużyciem istniejącej logiki
rezerwacji i reputacji. Dziś `pages/Offers/OfferPage.tsx` to placeholder.

## Kluczowe decyzje (z brainstormingu)

1. **Rezerwacja: reużywamy istniejący `ReserveModal` + `useReserve`.** CTA
   „Zarezerwuj odbiór" otwiera ten sam modal co w katalogu. Strona pokazuje
   ceny/odbiór jako informację; wybór sposobu i ilości dzieje się w modalu.
2. **Adres w modalu profilu = adres gospodarstwa** (`users.loc_address`), nie
   adres konkretnej oferty.
3. **Szczegóły oferty to NADZBIÓR `PublicOffer`** — dzięki temu
   `reserve.open(detail)` działa bez adaptacji (`useReserve.open` przyjmuje
   `PublicOffer`).
4. **Modal profilu budujemy skillem `frontend-design`** (na etapie implementacji).
5. **Reputacja kciukowa** (`thumbs_up`/`thumbs_down`) zamiast gwiazdek z szablonu
   (gwiazdek nie mamy). Komponent `ThumbsScore` reużyty.

## Co USUWAMY z szablonu (wg ustaleń)

- Pigułki kategorii nad tytułem (`offer-tags`).
- „Cena w sklepie" + pigułka rabatu (`price__compare`).
- Nota „Płatność gotówką lub BLIK przy odbiorze. Bez zaliczek." (`buy-note`).
- Z listy faktów: „Odmiana" i „Zbiór" (brak w schemacie) — lista pokazuje tylko
  pola, które mamy.
- Z karty sprzedawcy: gwiazdkowa ocena „⭐ 4,9 (212 ocen)" → reputacja kciukowa;
  „odpowiada w ~30 min" → pomijamy (brak danych).

## Co ZOSTAJE

Galeria · tytuł + „Gospodarstwo X · lokalizacja" · dwie ceny (zależnie od oferty)
· sposób odbioru + CTA → `ReserveModal` · opis (gdy jest) · „Gdzie odebrać"
(mapa + adres + „Wyznacz trasę") · karta „O sprzedawcy" + „Napisz wiadomość"
(placeholder) + „Zobacz profil" (modal). Nawigacja: wspólny `Layout`.

## Backend

### Nowy endpoint — `GET /api/public/offers/:id`

Publiczny (bez logowania), montowany w `public_api.ts`. Walidacja: `:id` →
liczba całkowita; nie-liczba lub brak/nieaktywna oferta → **404**
`fail('api.offer.notFound')`. Tylko oferty `status='active'`.

**Odpowiedź — `PublicOfferDetailRow`** (koperta `ok`):

```ts
interface PublicOfferDetailRow {
  // --- pola jak w PublicOffer (zasilają ReserveModal) ---
  id: number;
  title: string;
  description: string | null;
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  unitForms: UnitForms;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  farmName: string | null;
  publishedAt: string | null;
  photos: string[];
  // --- dodatki oferty ---
  address: string | null;
  directions: string | null;
  lat: number | null;
  lng: number | null;
  minPurchase: number | null;
  quantityAvailable: number | null;
  packageAmount: number | null;
  // --- sprzedawca (karta + modal) ---
  seller: {
    displayName: string;
    farmName: string | null;
    avatarUrl: string | null;
    bio: string | null;
    thumbsUp: number;
    thumbsDown: number;
    locAddress: string | null;
    memberSince: number;   // rok z users.created_at
    activeOffers: number;  // COUNT ofert active tego sprzedawcy
  };
}
```

### Query — `backend/src/query/offers/get_public_offer.ts`

Jedno zapytanie: JOIN `offers o` → `categories c` → `units u` → `users s`
(sprzedawca), `WHERE o.id = :id AND o.status = 'active'`. Dodatkowo podzapytanie
`(SELECT COUNT(*) FROM offers WHERE seller_id = s.id AND status='active')` jako
`activeOffers`. Zdjęcia dociągamy `fetch_photos_by_offer([id])` (reużycie).
DECIMAL z mysql2 → `Number()`/`null`. Brak wiersza → `null` (route zwraca 404).
Mapowanie pól sprzedawcy do zagnieżdżonego obiektu `seller`. `memberSince` =
rok z `created_at`.

### Procent reputacji

Liczony **na froncie** z `thumbsUp`/`thumbsDown` (są w payloadzie) — mały util
`reputationPercent(up, down): number | null` w `pages/Offers/detail/`
(`up+down===0 → null`, inaczej `Math.round(up/(up+down)*100)`). Backend nie liczy
procentu (brak duplikacji; front i tak ma surowe liczniki). Brak testu
jednostkowego — front weryfikujemy `tsc`/`build` (projekt nie ma runnera testów
frontu). Backendowy `get_public_offer` to zapytanie DB (jak `list_public_offers`)
— bez testu jednostkowego, sprawdzany smoke-testem.

### Klucz i18n błędu

`api.offer.notFound` w słowniku tłumaczeń backendu (jeśli istnieje centralny —
dopisać; front i tak mapuje klucz).

## Frontend

### API

`src/api/offers.ts`: `getPublicOffer = (id: number) =>
apiGet<PublicOfferDetail>('/api/public/offers/' + id)`. Typ `PublicOfferDetail`
w `types/models.ts` (kształt jak wyżej; `PublicOfferDetail` może `extends
PublicOffer` + dodatki + `seller`).

### Hook — `src/pages/Offers/useOffer.ts`

`useOffer(id)` → `{ offer, loading, notFound }`. Pobiera `getPublicOffer(id)`;
`ApiError` 404 → `notFound=true`; inny błąd → notyfikacja. Guard `cancelled`.
Logika w hooku, komponent tylko prezentacja (CLAUDE.md).

### Widok — `src/pages/Offers/OfferPage.tsx`

Zastępuje placeholder. Konsumuje `useOffer(id)` + `useReserve()`. Renderuje
układ (Mantine `Grid`/`Stack`/`Card`) z pod-komponentów. Stany: `loading` →
loader; `notFound` → komunikat „Nie znaleziono oferty" + link do katalogu;
inaczej treść. Na końcu montuje `<ReserveModal ... />` spięty z `useReserve`
(jak w `OffersPage`). CTA „Zarezerwuj odbiór" → `reserve.open(offer)`.

### Pod-komponenty (prezentacyjne, `pages/Offers/detail/`)

- **`OfferGallery`** — duże zdjęcie + miniatury (stan aktywnej miniatury lokalnie;
  fallback gdy `photos` puste: placeholder z ikoną kategorii).
- **`OfferHeader`** — tytuł + „Gospodarstwo {farmName} · {address/locAddress}".
- **`OfferPricing`** — dwie ceny zależnie od oferty: gdy `pickupCrate` →
  „skrzynka {priceCrate}/{unit}", gdy `pickupSelfHarvest` → „samozbiór
  {priceSelfHarvest}/{unit}". Pokazujemy tylko dostępne warianty; brak ceny w
  wariancie → „cena u rolnika".
- **`OfferPickup`** — informacyjne kafelki sposobów odbioru (bez wyboru — wybór
  jest w `ReserveModal`) + przycisk „Zarezerwuj odbiór".
- **`OfferDescription`** — `description` (prose) gdy niepuste + lista faktów z
  dostępnych pól (min. zakup, dostępność, ilość w opakowaniu); cała sekcja
  znika gdy brak opisu i brak faktów.
- **`OfferLocation`** — mapa read-only z pinezką (`lat`/`lng`) + adres oferty
  (`address`, `directions`) + przycisk „Wyznacz trasę" (link do Google/OSM maps
  `https://www.google.com/maps/dir/?api=1&destination=lat,lng`, target=_blank).
  Reużycie istniejącego komponentu mapy (read-only) z modułu rezerwacji/lokalizacji
  (np. `ReservationMap`); jeśli wymaga uogólnienia — wydzielić mały
  `components/OfferMiniMap`. Gdy brak `lat/lng` → sekcja pokazuje tylko adres
  tekstowy (bez mapy).
- **`SellerCard`** — avatar (`avatarUrl`, fallback inicjał/ikona) · `farmName` +
  nick · krótki podpis (`bio` skrócony lub „gospodarstwo") · meta: `ThumbsScore`
  (reputacja) + „{activeOffers} aktywnych ofert". Przyciski „Napisz wiadomość"
  (disabled / placeholder, np. tooltip „wkrótce") i „Zobacz profil"
  (`onClick` → otwiera `SellerProfileModal`).
- **`SellerProfileModal`** — **budowany skillem `frontend-design`**. Treść:
  zdjęcie profilowe, `farmName`/nick, adres gospodarstwa (`loc_address`),
  reputacja: `ThumbsScore` (up/down) + procent (`reputationPercent`) + liczba
  opinii (`up+down`), „O gospodarstwie" (`bio`). Mantine `Modal`. Bez „Napisz
  wiadomość".

### Reużycia

`ReserveModal`, `useReserve`, `ThumbsScore`, `Layout`, komponent mapy. Bez
duplikowania logiki rezerwacji/reputacji.

### i18n

Nowy klucz główny **`offer.*`** w `src/core/locale/locale.ts`: tytuły sekcji
(„O tej ofercie", „Gdzie odebrać", „O sprzedawcy"), etykiety (odbiór, ceny,
„Zarezerwuj odbiór", „Wyznacz trasę", „Napisz wiadomość", „Zobacz profil"),
fakty (min. zakup, dostępność, opakowanie), modal (adres, reputacja, procent,
„O gospodarstwie"), stany (ładowanie, nie znaleziono). Żadnych tekstów na
sztywno (CLAUDE.md).

## Weryfikacja

- **Backend:** `npx tsc --noEmit`, `npm test` (istniejące testy nadal zielone),
  smoke-test `curl /api/public/offers/<id>` (oferta aktywna → pełny JSON;
  nieistniejąca → 404).
- **Frontend:** `npx tsc -b`, `npx eslint src`, `npx vite build`.
- **E2E (autor):** strona renderuje się z realnej oferty, dwie ceny zależnie od
  wariantów, rezerwacja przez `ReserveModal`, mapa + „Wyznacz trasę", modal
  profilu (adres, avatar, reputacja %, kciuki, bio).

## Poza zakresem (świadomie)

- „Napisz wiadomość" (tylko placeholder — osobne zadanie).
- Galeria z prawdziwym lightboxem/zoomem (na razie miniatury + główne zdjęcie).
- Ulubione (ikona ♥ z szablonu) — nie wdrażamy teraz.
- Reverse-geocoding / dokładny kafelek mapy poza istniejącym dostawcą OSM.
