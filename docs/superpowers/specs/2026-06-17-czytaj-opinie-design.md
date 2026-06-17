# Spec — „Czytaj opinie" na publicznej stronie oferty

**Data:** 2026-06-17
**Status:** zatwierdzony do implementacji

## Cel

Przycisk „Czytaj opinie" w modalu profilu sprzedawcy (`SellerProfileModal`) ma
otwierać modal z listą opinii o tym sprzedawcy. Dziś przycisk jest placeholderem
bez akcji. Opinie są częścią reputacji społecznościowej (ostrzeganie klientów
przed oszustami), więc muszą być czytelne także dla **niezalogowanych**.

## Decyzje (ustalone w brainstormingu)

1. **Odczyt publiczny.** Anonim może czytać opinie. Spójne z tym, że liczniki
   kciuków już są publiczne. Pisanie opinii pozostaje tylko po zalogowaniu (bez
   zmian).
2. **Modal opinii na wierzchu profilu.** Po kliknięciu „Czytaj opinie" modal
   opinii nakłada się na modal profilu (wyższy `zIndex`). Zamknięcie opinii
   wraca do profilu sprzedawcy.
3. **Pełna wysokość na telefonie.** Maksymalna wysokość modala = wysokość
   ekranu; nagłówek przyklejony, lista opinii przewija się wewnątrz modala.
4. **YAGNI:** brak filtra pozytywne/negatywne w v1 — wszystkie opinie,
   najnowsze pierwsze (paginacja kursorowa jak w katalogu).

## Architektura

### Backend

Reużywamy istniejące `list_reviews_about(farmerId, cursor, limit)` —
publiczna oferta nie wystawia `sellerId`, więc rozwiązujemy go z oferty.

- **Nowe zapytanie** `backend/src/query/offers/list_reviews_for_offer.ts`:
  - `SELECT seller_id FROM offers WHERE id = :id AND status = 'active' LIMIT 1`.
  - Brak wiersza → zwraca `null` (oferta nieistniejąca/nieaktywna → 404 w trasie).
  - W przeciwnym razie zwraca `await list_reviews_about(sellerId, cursor, limit)`
    (typ `Page<ReviewRow>`).
  - Funkcja strzałkowa (konwencja repo).
- **Nowa trasa** w `backend/src/routes/public_api.ts`:
  - `GET /api/public/offers/:id/reviews` — bez auth (montowana w tym samym
    publicznym routerze co `GET /api/public/offers/:id`).
  - Walidacja `:id` jak w istniejącej trasie detalu (`Number.isInteger`); zły id
    → 404 `api.offer.notFound`.
  - `?cursor` (opcjonalny) + `?limit` (domyślnie 15) — parsowane jak w
    `reviews_api.ts` (`decodeCursor`, `Number(limit) || 15`).
  - `null` z zapytania → 404; inaczej `ok('', page)`.

Brak zmian w schemacie bazy. Brak nowych pól w payloadzie oferty.

### Frontend

- **Klient API** `frontend/src/api/offers.ts`:
  - `getPublicOfferReviews(offerId: number, cursor?: string): Promise<Page<Review>>`
    — GET `/public/offers/:id/reviews?cursor=…`, zwraca stronę opinii. Kształt
    `Page<Review>` jest już znany frontowi (używany na koncie rolnika).

- **Nowy komponent** `frontend/src/pages/Offers/detail/ReviewsModal.tsx` (widok)
  + `frontend/src/pages/Offers/detail/ReviewsModal.module.css`:
  - Propsy: `{ offerId: number; sellerName: string; opened: boolean; onClose: () => void }`.
  - Nagłówek w tym samym tonie co reszta modali (leśny gradient + miodowy tytuł)
    — tytuł „Opinie o {sellerName}".
  - Layout pełnej wysokości:
    - `styles.content`: `display:flex; flex-direction:column; maxHeight` na bazie
      `dvh` (wysokość ekranu z drobnym marginesem), `overflow:hidden`.
    - Nagłówek: `flex-shrink:0` (przyklejony).
    - Region listy: `overflow-y:auto; flex:1` — przewija się wewnątrz modala.
  - Treść: lista `ReviewCard` z `perspective="aboutMe"` (nagłówek karty = autor
    opinii). Stany: loader (pierwsza strona), pusto („Brak opinii"), `LoadMoreButton`
    na końcu listy (reużyty komponent).
  - Leniwe ładowanie: część z hookiem (`ReviewsModalBody`) renderowana dopiero
    gdy `opened === true`, więc `usePaginatedList` montuje się i pobiera pierwszą
    stronę dopiero po kliknięciu „Czytaj opinie" (a nie przy każdym otwarciu
    oferty). `fetchPage` = stabilny `useCallback` po `offerId`. Zamknięcie modala
    odmontowuje body; ponowne otwarcie pobiera świeżo.

- **`SellerProfileModal`**: nowy prop `onReadReviews: () => void`; podpięty pod
  istniejący przycisk „Czytaj opinie" (`onClick`).

- **`OfferPage`** (kontener): nowy stan `reviewsOpen`.
  - `SellerCard` → `onViewProfile` otwiera profil (bez zmian).
  - `SellerProfileModal` dostaje `onReadReviews={() => setReviewsOpen(true)}`.
  - `ReviewsModal` renderowany obok profilu, z wyższym `zIndex` (na wierzchu);
    `opened={reviewsOpen}`, `onClose={() => setReviewsOpen(false)}`,
    `offerId={offer.id}`, `sellerName={offer.seller.farmName ?? offer.seller.displayName}`.
  - Profil pozostaje otwarty pod spodem → zamknięcie opinii wraca do profilu.

### i18n

Nowe klucze pod modułem `offer`:

```
offer.reviews.title    = "Opinie o {{name}}"
offer.reviews.empty    = "Brak opinii"
```

„Pokaż więcej" reużyte z istniejącego `browse.loadMore`.

## Przepływ danych

1. Klient otwiera ofertę → `SellerCard` → „Zobacz profil" → `SellerProfileModal`.
2. „Czytaj opinie" → `OfferPage.setReviewsOpen(true)` → `ReviewsModal` montuje
   body → `usePaginatedList` woła `getPublicOfferReviews(offerId)`.
3. Backend: trasa → `list_reviews_for_offer(offerId, cursor, limit)` → seller_id
   aktywnej oferty → `list_reviews_about` → strona opinii.
4. Lista renderuje `ReviewCard`; „Pokaż więcej" dociąga kolejne strony kursorem.
5. Zamknięcie opinii → `reviewsOpen=false` → wraca profil pod spodem.

## Obsługa błędów / przypadki brzegowe

- Oferta nieaktywna/usunięta między wejściem a kliknięciem → 404 → `usePaginatedList`
  pokazuje błąd (toast `api.server.error`) lub pusty stan; akceptowalne (rzadkie).
- Brak opinii → pusty stan „Brak opinii" (nie błąd).
- Niepoprawny `:id` w URL trasy → 404 (walidacja jak w detalu).
- Stos dwóch modali (profil + opinie) → dwie nakładki Mantine; opinie wyżej.
  Zamknięcie opinii odsłania profil.

## Reuse (nic nie duplikujemy)

- `list_reviews_about` (backend, zapytanie + paginacja kursorowa).
- `ReviewCard`, `Review` (typ), `usePaginatedList`, `LoadMoreButton` (frontend).
- Wzorzec nagłówka modala z gradientem (jak `ReserveModal` / `SellerProfileModal`).

## Testy

- Backend: test zapytania `list_reviews_for_offer` w `query/offers/__test/`:
  aktywna oferta → strona opinii; oferta nieaktywna/nieistniejąca → `null`.
  (Mirror istniejących testów zapytań opinii.)
- Frontend: bez nowej infrastruktury testów komponentów; weryfikacja `tsc -b`,
  eslint oraz ręczny test w przeglądarce (autor).

## Poza zakresem

- Filtr werdyktu (pozytywne/negatywne) — jest na koncie rolnika; tu dopiero gdy
  zajdzie potrzeba.
- Oprogramowanie przycisku „Napisz wiadomość" (osobny temat).
