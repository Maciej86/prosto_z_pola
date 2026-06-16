# Statystyki reputacji w panelu rolnika — projekt

**Data:** 2026-06-16
**Cel:** Pokazać rolnikowi jego reputację (opinie) i skróty liczbowe: w nagłówku nawigacji,
w Przeglądzie (trzy boksy nad rezerwacjami) oraz nad listą opinii „o mnie" wraz z filtrem werdyktu
sprzężonym z paginacją „Pokaż więcej".

## Źródła danych (ustalone z kodu)

- Reputacja jest **gotowa** w `users.thumbs_up` / `users.thumbs_down` — `upsert_review` przelicza je
  w transakcji przy każdej opinii. Nie liczymy nic od nowa po stronie reputacji.
- `PublicUser` (token/sesja) NIE niesie liczników → potrzebny lekki endpoint statystyk.

## Backend

### 1. `GET /api/account/overview` (rolnik)
Trasa w `account_api` (już ma `requireAuth`; dokładamy `requireFarmer` per‑trasa). Zwraca:
```json
{ "activeOffers": 3, "pendingReservations": 2, "reviewsUp": 7, "reviewsDown": 1 }
```
- `activeOffers` = `COUNT(*) offers WHERE seller_id=me AND status='active'`
- `pendingReservations` = `COUNT(*) reservations r JOIN offers o ON o.id=r.offer_id WHERE o.seller_id=me AND r.status='pending'`
- `reviewsUp` / `reviewsDown` = `users.thumbs_up` / `thumbs_down` (jedno zapytanie po koncie).

Nowy plik zapytania `query/account/get_farmer_overview.ts` (jedna funkcja, zwraca obiekt).

### 2. Filtr opinii „o mnie"
`GET /api/reviews/about-me?filter=all|positive|negative&cursor=&limit=`. `list_reviews_about`
dostaje parametr `filter`; dokłada do `WHERE` `AND rv.rating='up'` / `'down'` (dla `all` — nic).
Kursor `(updated_at,id)` działa w obrębie przefiltrowanego zbioru bez zmian. Walidacja: nieznana
wartość → traktujemy jak `all`.

## Frontend

### 3. `AccountStatsProvider` (kontekst, `AccountLayout`)
Kontekst owijający `AppShell` w `AccountLayout`. Dla **rolnika** pobiera raz `GET /api/account/overview`
i udostępnia `{ activeOffers, pendingReservations, reviewsUp, reviewsDown, loading, refresh }`.
Dla klienta nie pobiera (stats = null). Hook `useAccountStats()`. Konsumenci: nagłówek, Przegląd,
Opinie — **jeden fetch, jedno źródło prawdy**. `refresh()` do odświeżenia po akcjach (np. potwierdzenie
rezerwacji zmienia `pendingReservations`).

### 4. Nagłówek (`AccountProfileHeader`)
Zamiast „—" przy ikonie łapki: `reviewsUp` (czyli `0`, albo liczba pozytywnych). Bierze z `useAccountStats`.

### 5. Przegląd (`OverviewPage`)
- Trzy boksy **przeniesione NAD** sekcję „najnowsze rezerwacje".
- Wypełnienie:
  - **Aktywne oferty** → `activeOffers`
  - **Rezerwacje** → `pendingReservations` (oczekujące)
  - **Reputacja** → duży **% pozytywnych** (`round(up/(up+down)*100)`); pod spodem `👍 up · 👎 down`.
- Gdy `up+down === 0`: reputacja pokazuje „—" / „brak opinii" (bez dzielenia przez zero); pozostałe
  boksy pokazują `0`.
- Wartości z `useAccountStats`; w stanie `loading` boksy mogą pokazać `—`.

### 6. Opinie (`ReviewsPage` / `useReviews`) — zakładka „o mnie"
- Nad listą „o mnie": pasek statystyk (**% pozytywnych** + `👍 up · 👎 down`) z `useAccountStats`,
  oraz obok `Select` (Mantine) z opcjami: „Pokaż wszystkie" / „Pokaż tylko pozytywne" /
  „Pokaż tylko negatywne".
- `useReviews` dostaje stan `aboutFilter: 'all'|'positive'|'negative'` + setter. `fetchAbout` zależy
  od filtra (useCallback) → zmiana filtra **re‑inicjuje** `usePaginatedList` (nowy `fetchPage` resetuje
  pierwszą stronę). „Pokaż więcej" doładowuje w obrębie filtra. Zakres: **tylko „o mnie"**; zakładka
  „przeze mnie" bez zmian. Klient (tylko „przeze mnie") — bez statystyk i filtra.

## i18n
Klucze pod `account.overview.cards.*` (już są etykiety) + nowe: reputacja („% pozytywnych", „brak opinii"),
statystyki nad opiniami, etykiety `Select` (`account.reviews.filter.*`).

## Testy / weryfikacja
- Backend: `tsc` + istniejące testy zielone; behawioralnie sprawdzić `overview` i filtr na koncie
  `jablka@`/`tester@` (mają opinie? jeśli nie — dosiać 1–2 opinie do sprawdzenia % i filtra).
- Front: `tsc -b` + `eslint src` + `npm run build` zielone.

## Ryzyka
- Potrójna konsumpcja statystyk rozwiązana kontekstem (jeden fetch) — bez react‑query.
- Filtr+kursor: zmiana filtra resetuje listę przez istniejący mechanizm `usePaginatedList`
  (zależność `fetchPage`), więc bez nowej logiki paginacji.
