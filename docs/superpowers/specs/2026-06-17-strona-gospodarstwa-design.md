# Strona gospodarstwa (publiczny profil rolnika + jego oferty)

Data: 2026-06-17
Status: zatwierdzony projekt → do planu implementacji

## Cel

Na stronie pojedynczej oferty, w sekcji o rolniku, „Zobacz profil" ma prowadzić do
**dedykowanej strony gospodarstwa** zamiast otwierać modal. Strona pokazuje informacje
o gospodarstwie oraz **wszystkie aktywne oferty** danego rolnika. Wygląda podobnie do
publicznego katalogu, ale jest jednoznacznie opisana jako strona jednego gospodarstwa.

## Decyzje produktowe (ustalone w brainstormingu)

1. **Szukajka na stronie gospodarstwa działa globalnie** — submit nawiguje do pełnego
   katalogu `/?q=...` (opuszcza kontekst gospodarstwa). Szukajka to skrót do globalnego
   katalogu, nie filtr lokalny.
2. **Filtry ukryte.** W miejscu panelu filtrów (lewy `aside`) pokazujemy panel
   gospodarstwa: dane sprzedawcy (jak w obecnym modalu) **plus łapki ↑/↓**.
3. **„Zobacz profil" → nawigacja do strony gospodarstwa.** Modal `SellerProfileModal`
   zostaje usunięty (treść żyje teraz na stronie). „Napisz wiadomość" bez zmian.
4. **Sortowanie ofert zostaje** (najnowsze / najtańsze; bez „najbliżej" — jeden rolnik).
5. **Przycisk „Napisz wiadomość" w panelu gospodarstwa** — otwiera ten sam `MessageModal`.
6. **Adres URL:** `/gospodarstwo/<slug>-<id>` (slug-najpierw, np. `/gospodarstwo/zielone-pole-42`).
   - Wyszukiwanie **wyłącznie po końcowym `<id>`**; slug jest dekoracyjny (SEO/czytelność).
   - Slug generowany z `farm_name` (polskie znaki → ASCII, spacje → `-`, reszta wycięta).
   - Gdy `farm_name` puste lub slug wyszedłby pusty → URL `/gospodarstwo/<id>` (strona działa).
   - **Brak** własnego slugu w ustawieniach (świadomie odrzucone — YAGNI; droga do
     vanity-URL zostaje otwarta na później jako osobna funkcja).

## Architektura

### Backend (`backend/src`)

**B1. `sellerId` w danych sprzedawcy.**
- `query/offers/get_public_offer.ts` — dodać `s.id AS sellerId` do SELECT sprzedawcy.
- Typ `OfferSeller` (`frontend/src/types/models.ts`) — dodać `sellerId: number`.
- Cel: strona oferty buduje link `/gospodarstwo/<slug>-<sellerId>`.

**B2. Filtr `seller` w katalogu (reużycie listy ofert).**
- `GET /api/public/offers` — dodać opcjonalny parametr `?seller=<id>`.
- `query/offers/list_public_offers.ts` — gdy `seller` podany, dołożyć warunek
  `o.seller_id = :seller`. Reszta bez zmian (kursorowa paginacja, sortowanie, kształt
  `PublicOffer`). Brak nowego endpointu listy — zero duplikacji.

**B3. Profil gospodarstwa — nowy endpoint.**
- `GET /api/public/farmers/:id` → publiczne dane rolnika w kształcie `OfferSeller`
  (nick, `farm_name`, avatar, bio, `thumbs_up`/`thumbs_down`, `loc_address`,
  `memberSince`, liczba aktywnych ofert).
- Nowa funkcja zapytania `query/farmers/get_public_farmer.ts`.
- Potrzebny, bo strona musi działać z bezpośredniego linku (nie tylko z oferty).
- Walidacja: id nieistniejące lub `role != 'farmer'` → 404.

**B4. Wiadomość do rolnika bez oferty.**
- Model konwersacji jest kluczowany parą `(customer_id, farmer_id)`; oferta tylko
  zasiewa token `[[offer:id]]` w treści. Wiadomość bez oferty jest więc spójna.
- `query/messages/send_message.ts` — dodać `resolveFromFarmer(conn, farmerId, senderId)`:
  analogiczny do `resolveFromOffer`, ale **bez** tokenu oferty i bez sprawdzania oferty.
  Waliduje: cel istnieje, `role = 'farmer'`, `farmerId != senderId`.
- `config/schemas.ts` — `sendMessageSchema`: dodać wariant `{ farmerId, body }`
  (dokładnie jeden z trzech: `offerId` / `conversationId` / `farmerId`).
- Frontend `api/messages.ts` — `sendMessageToFarmer(farmerId, body)`.

### Frontend (`frontend/src`)

**F1. Trasa.** `core/router.tsx` — dodać `{ path: '/gospodarstwo/:slugId', element: <FarmerPage /> }`.
- `:slugId` ma postać `<slug>-<id>` lub samo `<id>`. ID wyciągamy regexem `/(\d+)$/`.
- Helper `slugify(name)` (np. `pages/Farmer/slug.ts`): ASCII-fold polskich znaków,
  lowercase, spacje → `-`, wycięcie pozostałych znaków, redukcja wielokrotnych `-`.
- Helper `farmerPath(id, farmName)` budujący kanoniczny URL (używany na stronie oferty).

**F2. Hook `useFarmer(id)`** (`pages/Farmer/useFarmer.ts`) — cała logika:
- `getPublicFarmer(id)` → profil do panelu (stan `notFound` przy 404);
- `getPublicOffers({ seller: id, sort })` → oferty (reuse), z `loadMore`/`hasMore`;
- stany `loading`, `error`, `notFound`, sterowanie sortowaniem.

**F3. Komponent `FarmerPage`** (`pages/Farmer/FarmerPage.tsx`) — tylko widok, layout
  klonuje `OffersPage` (`.browse` = `.aside` + `<section>`):
- **Hero** → nagłówek gospodarstwa: tytuł „Oferty gospodarstwa **{farmName}**" + podtytuł
  wskazujący, że to strona jednego rolnika. Szukajka zostaje, submit → `/?q=...` (globalnie).
- **`.aside`** → `FarmerSidebar` z treścią obecnego modalu sprzedawcy: avatar, nick,
  `farm_name`, reputacja %, **`ThumbsScore` (łapki ↑/↓)**, liczba opinii + „Czytaj opinie",
  adres, bio. Plus przycisk „Napisz wiadomość".
- **`<section>`** → pasek (licznik + sort: najnowsze/najtańsze) + siatka `OfferCard`
  + „Pokaż więcej" (`LoadMoreButton`).

**F4. `FarmerSidebar`** (`pages/Farmer/FarmerSidebar.tsx`) — reużywa `ThumbsScore`
  i `reputationPercent`. Zero duplikacji logiki reputacji.

**F5. Refaktor sekcji sprzedawcy na stronie oferty.**
- `pages/Offers/OfferPage.tsx` / `SellerCard.tsx` — „Zobacz profil" zamiast otwierać modal
  nawiguje do `farmerPath(seller.sellerId, seller.farmName)`.
- Usunąć `SellerProfileModal.tsx` + `SellerProfileModal.module.css` i powiązany stan.
- „Napisz wiadomość" bez zmian.

**F6. i18n.** Nowy klucz główny `farmer.*` w `core/locale/locale.ts`:
- `farmer.title` („Oferty gospodarstwa {{farm}}"), `farmer.subtitle`,
- etykiety panelu (stronowe; reputacyjne mogą reużywać `offer.seller.*` przez ten sam tekst),
- `farmer.notFound`, `farmer.empty` (rolnik bez aktywnych ofert),
- pasek wyników/sort dla strony gospodarstwa.
- Żadnych tekstów na sztywno w JSX.

**F7. Stany brzegowe:**
- 404 z `/farmers/:id` → widok „nie znaleziono gospodarstwa".
- Rolnik bez aktywnych ofert → panel widoczny, siatka pusta z `farmer.empty`.
- „Napisz wiadomość" gdy niezalogowany → `AuthRequiredModal` (jak przy rezerwacji).

## Czego NIE robimy (YAGNI)

- Brak lokalnej szukajki/filtrów na stronie gospodarstwa.
- Brak osobnego endpointu listy ofert rolnika (reuse katalogu przez `?seller=`).
- Brak własnego slugu w ustawieniach / vanity-URL bez ID.
- Nie ruszamy modelu opinii ani rezerwacji.

## Konwencje (zgodność z CLAUDE.md)

- Funkcje strzałkowe; widok oddzielony od logiki (hook `useFarmer`).
- i18n obowiązkowe, klucz główny `farmer.*`.
- Modale (`MessageModal`, `AuthRequiredModal`) — wspólny zielony nagłówek (już zgodne).
- Testy w `__test/` obok kodu (slugify, `resolveFromFarmer`/schema, `get_public_farmer`).
