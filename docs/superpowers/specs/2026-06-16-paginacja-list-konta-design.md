# Paginacja kursorowa list konta — projekt

**Data:** 2026-06-16
**Kontekst:** punkt 5 długu technicznego (`docs/dlug-techniczny.md`) — listy konta pobierają
pełne zbiory bez limitu. Cel: paginacja po ~15 rekordów na stronę dla czterech list.

## Zakres — cztery listy

| Endpoint | Zapytanie | Sort | Czyje dane |
|---|---|---|---|
| `GET /api/reservations/mine` | `list_customer_reservations` | `created_at DESC, id DESC` | własne (klient) |
| `GET /api/reservations/incoming` | `list_farmer_reservations` | `created_at DESC, id DESC` | własne (rolnik) |
| `GET /api/reviews/about-me` | `list_reviews_about` | `updated_at DESC, id DESC` | o użytkowniku |
| `GET /api/reviews/mine` | `list_reviews_by` | `updated_at DESC, id DESC` | własne |

Poza zakresem: `GET /api/reviews/for-farmer/:id` (jedna opinia), `GET /api/reservations/code/:code`
(jedna rezerwacja), katalog publiczny (ma już `LIMIT 60`).

## Decyzje projektowe

- **Kursor, nie offset.** Odporny na nowe rekordy między stronami (brak duplikatów/przeskoków),
  korzysta z indeksów złożonych dodanych w pkt 1 długu (`idx_reservations_customer_created`,
  `idx_reservations_offer_created`, `idx_reviews_farmer_updated`). Offset odrzucony.
- **Kursor nieprzezroczysty.** Serwer zwraca `nextCursor`, klient TYLKO go odsyła — nigdy nie
  buduje ani nie dekoduje. Konieczne, bo opinie sortują się po `updated_at`, którego model
  `Review` na froncie nie ma. Front operuje wyłącznie na `nextCursor`.
- **Rozmiar strony 15** (domyślny), klamrowany na serwerze do 1–50.
- **`<Pagination>` Mantine NIE używany.** To komponent numerowany (wymaga znanej liczby stron
  i skoku na stronę N) — niezgodny z kursorem (sekwencyjnym, bez `COUNT`). UI = przycisk
  „Pokaż więcej", budowany przez skill `frontend-design`.

## Backend

1. **`lib/cursor.ts`** (nowy) — `encodeCursor(sortValue: string, id: number): string` (base64url
   z `${sortValue}|${id}`) i `decodeCursor(raw: string): { value: string; id: number } | null`
   (null dla zepsutego wejścia → traktujemy jak brak kursora = pierwsza strona). Test jednostkowy
   w `lib/__test/cursor.test.ts`.
2. **Cztery zapytania** dostają `(cursor?: { value: string; id: number } | null, limit = 15)`:
   - dokładają do `WHERE` warunek krotki `(sortcol, id) < (:cursorValue, :cursorId)` (tylko gdy
     kursor podany),
   - pobierają `limit + 1` rekordów: jeśli wróciło `limit + 1` → jest następna strona; nadmiarowy
     wiersz odrzucamy, a `nextCursor` liczymy z OSTATNIEGO zatrzymanego rekordu (jego sortcol+id).
   - zwracają `{ items, nextCursor: string | null }`.
3. **Cztery trasy** czytają `?cursor=` i `?limit=`, dekodują kursor (`decodeCursor`), wołają
   zapytanie i zwracają `ok('', { items, nextCursor })`. Zmiana kształtu danych w kopercie:
   z `T[]` na `{ items: T[]; nextCursor: string | null }`.

## Frontend

4. **`Page<T> = { items: T[]; nextCursor: string | null }`** (wspólny typ). Cztery funkcje API
   przyjmują `(cursor?: string, limit?: number)` i zwracają `Page<T>`.
5. **`usePaginatedList<T>(fetchPage, { pageSize, enabled })`** (nowy, reużywalny hook):
   - stan: `items`, `loading` (pierwsza strona), `loadingMore`, `hasMore`, kursor,
   - akcje: `loadMore()` (dokleja następną stronę), `patch(updater)` (optymistyczna podmiana
     w załadowanych rekordach — zastępuje dzisiejsze `patchStatus`),
   - `enabled: false` → nie pobiera (lista, której klient nie ma, np. `incoming`).
6. **`useReservations` / `useReviews`** składają po DWIE instancje `usePaginatedList`
   (incoming+mine / aboutMe+byMe). Akcje statusów wołają `patch` na właściwej instancji.
7. **`ReservationsPage` / `ReviewsPage`** — pod każdą listą przycisk „Pokaż więcej"
   (widoczny gdy `hasMore`, ze stanem `loadingMore`). Wygląd: `frontend-design`.
8. **`OverviewPage`** — `useReservations({ pageSize: 6 })`: pobiera 6, pokazuje 5, link
   „Zobacz wszystkie" gdy jest więcej (`items.length > 5 || hasMore`). Bez „Pokaż więcej".
9. **i18n** — klucze `…loadMore` = „Pokaż więcej" pod kluczami głównymi modułów.

## Testy / weryfikacja

- Test jednostkowy `cursor.ts` (`__test`) — round-trip encode/decode, odporność na zepsute wejście.
- Paginacja zapytań — weryfikacja behawioralna na bazie dev: zasiać >15 rekordów, sprawdzić, że
  strony nie dublują/gubią rekordów i `nextCursor` kończy się na `null`.
- `tsc` (backend + front), `eslint`, `vite build`, istniejące 72 testy backendu — zielone.

## Ryzyka / uwagi

- Indeksy złożone nie zawierają `id` (np. `(customer_id, created_at)`), więc przy remisie na
  `created_at` (ten sam timestamp) sortowanie po `id` w obrębie remisu może wymagać drobnego
  filesort. Przy wolumenach MVP pomijalne; ewentualne `(…, created_at, id)` to przyszła optymalizacja.
- Zmiana kształtu odpowiedzi API (tablica → `{ items, nextCursor }`) dotyka tylko naszego frontu.
