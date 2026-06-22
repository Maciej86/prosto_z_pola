# Ulubione — projekt funkcji

Data: 2026-06-22
Status: zaakceptowany (do implementacji)

## Cel

Użytkownik (także niezalogowany) może oznaczać oferty i wydarzenia jako „ulubione"
klikając serduszko na karcie. Ulubione zapisujemy lokalnie (localStorage) — tylko ID.
Nowa strona `/ulubione` pokazuje wszystkie zapisane wpisy naraz: najpierw oferty,
pozioma kreska, potem wydarzenia. Bez wyszukiwarki, filtrów, sortowania i paginacji.

Założenie: użytkownik raczej nie ma dużej liczby ulubionych, więc rezygnujemy z paginacji.

## Decyzje produktowe (zebrane w brainstormingu)

0. **Dostępne dla wszystkich** — także bez konta i bez logowania. Funkcja w 100% po stronie
   przeglądarki (localStorage); trasa `/ulubione` i serduszko nie wymagają sesji ani roli.
1. **Zapis:** localStorage, tylko ID. Bez konta, bez backendowego stanu „ulubione".
2. **Serduszko = toggle.** Wypełnione gdy w ulubionych, kontur gdy nie. Drugie kliknięcie
   usuwa. Klik nie nawiguje do szczegółów.
3. **Pobieranie danych na stronie /ulubione:** batch endpoint (jeden request na oferty,
   jeden na wydarzenia) — nie pojedyncze requesty per ID.
4. **Rozróżnienie stanów wpisu** (kluczowe — patrz tabela niżej).
5. **Layout strony** = jak katalog ofert/wydarzeń (te same karty, ten sam grid,
   desktop 4 w rzędzie), tylko bez paska wyszukiwarki/filtrów/sortowania/paginacji.

## Rozróżnienie stanów wpisu

| Co się stało | Stan w bazie | Co dostaje front | Render na /ulubione |
|---|---|---|---|
| Twarde usunięcie | wiersz znika z bazy | brak ID w odpowiedzi batcha | **kafelek informacyjny** „Ten wpis został usunięty" + przycisk ✕ (ręczne usunięcie z localStorage) |
| Oferta: ukryta ręcznie / wygasła (po `duration_days`) / wyprzedana | `status='archived'` (wiersz zostaje) | pełna karta + `status`, `archivedReason` | pełna karta z **nakładką**: blokada klików + tekst stanu + przycisk „Usuń z ulubionych" |
| Wydarzenie: ukryte | `hidden_at IS NOT NULL` (wiersz zostaje) | pełna karta + `hidden=true` | jw. (nakładka „Wydarzenie ukryte") |
| Wydarzenie: zakończone | wiersz zostaje, status liczony z daty | pełna karta + flaga zakończenia | jw. (nakładka „Wydarzenie zakończone") |
| Aktywne / dostępne | `status='active'` / `hidden_at IS NULL` i przyszłe | pełna karta | normalna, klikalna karta |

Bezpieczeństwo: batch zwraca **tylko to, co kiedyś było publiczne** — oferty
`status IN ('active','archived','finished')`, nigdy `draft`/`scheduled`. Użytkownik i tak
mógł dodać do ulubionych tylko coś, co widział publicznie.

## Architektura

### Frontend

**Hook `useFavorites`** (`frontend/src/hooks/useFavorites.ts`) — źródło prawdy o localStorage:
- Klucze: `pzp.fav.offers`, `pzp.fav.events` (JSON: tablica liczb, prefiks `pzp.` jak `anonToken.ts`).
- API hooka: `offerIds: number[]`, `eventIds: number[]`, `isFavorite(type, id): boolean`,
  `toggle(type, id): void`, `remove(type, id): void`.
- Kolejność: nowo dodane na początek tablicy.
- Nasłuch zdarzenia `storage` → synchronizacja między kartami przeglądarki.
- `type` to `'offer' | 'event'`.

**Serduszko w `OfferCard`** (`frontend/src/components/OfferCard/OfferCard.tsx`, ~245–254):
- Wpięcie logiki w istniejący przycisk z `Heart`.
- `fill="currentColor"` gdy ulubione, sam kontur gdy nie (stan z `useFavorites`).
- `onClick`: `e.preventDefault(); e.stopPropagation(); toggle(type, id)`.
- Nowe propsy `OfferCard`: `favType?: 'offer' | 'event'` i `favId?: number`
  (gdy podane → serduszko aktywne; gdy brak → zachowanie jak dziś / `inert`).
- `EventCard` (`frontend/src/components/EventCard/EventCard.tsx`) przekazuje `favType='event'` i `favId`.
  Karty ofert w katalogu przekazują `favType='offer'`.

**Nawigacja:**
- `Layout.tsx` — nowy `NavLink` do `/ulubione` między „Wydarzenia" a „Moje konto", tekst `nav.favorites`.
- `router.tsx` — nowa trasa publiczna `/ulubione` → `FavoritesPage` (wewnątrz `Layout`).

**Strona `/ulubione`:**
- Widok: `frontend/src/pages/Favorites/FavoritesPage.tsx` (tylko prezentacja).
- Logika: `frontend/src/pages/Favorites/useFavoritesPage.ts`:
  - czyta ID z `useFavorites`,
  - jeśli są ID ofert → `getPublicOffersBatch(offerIds)`; jeśli ID wydarzeń → `getPublicEventsBatch(eventIds)`,
  - wylicza różnicę (zapisane ID minus zwrócone ID) = lista „usuniętych" do kafelków info,
  - zwraca: `offers`, `events`, `deletedOfferIds`, `deletedEventIds`, `loading`, `error`.
- Render: sekcja Oferty (grid 4-kol. desktop) → `<Divider/>` → sekcja Wydarzenia (grid 4-kol.).
  Grid responsywny jak w katalogu. Pusta całość → komunikat „Nie masz jeszcze ulubionych".
- Karty w stanie wycofane/ukryte/zakończone renderowane z nakładką (komponent
  `FavoriteCardOverlay` lub prop na karcie) — blokada `pointer-events`, tekst stanu,
  przycisk „Usuń z ulubionych" (`remove(type, id)`).
- Kafelek „usunięto" — lekki komponent z tekstem i ✕ (`remove(type, id)`).

### Backend

**Endpointy** (router `backend/src/routes/public_api.ts`):
- `GET /api/public/offers/batch?ids=1,2,3`
- `GET /api/public/events/batch?ids=1,2,3`

Uwaga na kolejność tras: `/batch` musi być zdefiniowany **przed** `/:id`, żeby `:id`
nie przechwycił „batch". (Alternatywnie osobny prefiks — ale `/batch` przed `/:id` wystarcza.)

**Walidacja:** `ids` = CSV → tablica dodatnich int, limit ≤ 50, deduplikacja. Pusta/błędna → 400 lub pusta lista.

**Zapytania:**
- Oferty (`backend/src/query/offers/`): nowy `list_public_offers_by_ids.ts` —
  `WHERE id IN (?) AND status IN ('active','archived','finished')`. Zwraca kształt `PublicOffer`
  (jak `list_public_offers` — można współdzielić mapowanie wierszy + `fetch_photos_by_offer`)
  **plus** `status` i `archivedReason`. Zdjęcia batchem przez istniejący `fetch_photos_by_offer`.
- Wydarzenia (`backend/src/query/events/`): nowy `list_public_events_by_ids.ts` —
  `WHERE id IN (?)` (bez warunku `hidden_at`), zwraca kształt karty + `hidden` (z `hidden_at`)
  + wyliczony status zakończenia (jak w `event_select.ts`: ongoing/upcoming/ended).

**Odpowiedź:** standardowa koperta `ApiEnvelope<T>`, `data` = tablica rekordów.
Front sam liczy „usunięte" jako różnicę zbiorów ID.

### i18n

Nowy klucz główny `favorites.*` w `frontend/src/core/locale/locale.ts`:
- `favorites.title`, `favorites.empty`,
- `favorites.sections.offers`, `favorites.sections.events`,
- `favorites.overlay.offerWithdrawn`, `favorites.overlay.eventHidden`, `favorites.overlay.eventEnded`,
- `favorites.overlay.remove` („Usuń z ulubionych"),
- `favorites.deleted.label` („Ten wpis został usunięty"), `favorites.deleted.dismiss`.
- `nav.favorites` (np. „Ulubione").
- `browse.card.fav` → warianty: `browse.card.favAdd` / `browse.card.favRemove` (aria-label zależny od stanu).

## Komponenty / pliki (podsumowanie)

Nowe:
- `frontend/src/hooks/useFavorites.ts`
- `frontend/src/pages/Favorites/FavoritesPage.tsx`
- `frontend/src/pages/Favorites/useFavoritesPage.ts`
- `frontend/src/api/favorites.ts` (lub dopisać do `api/offers.ts` + `api/events.ts`): `getPublicOffersBatch`, `getPublicEventsBatch`
- `backend/src/query/offers/list_public_offers_by_ids.ts`
- `backend/src/query/events/list_public_events_by_ids.ts`

Zmieniane:
- `frontend/src/components/OfferCard/OfferCard.tsx` (+ `.module.css` dla nakładki/stanu serduszka)
- `frontend/src/components/EventCard/EventCard.tsx`
- `frontend/src/components/Layout/Layout.tsx`
- `frontend/src/core/router.tsx`
- `frontend/src/core/locale/locale.ts`
- `frontend/src/types/models.ts` (typy odpowiedzi batch + pola statusu)
- `backend/src/routes/public_api.ts`

## Testy

- `useFavorites` — dodawanie/usuwanie/toggle, kolejność (nowe na początek), parsowanie
  uszkodzonego JSON-a z localStorage (fallback do pustej listy), synchronizacja `storage`.
- Backend zapytania batch — filtr statusów ofert (draft/scheduled odrzucone), flagi
  hidden/ended wydarzeń, limit ≤ 50, deduplikacja, puste `ids`.
- (Wg konwencji projektu: testy w `__test/` współlokowane, Vitest.)

## Świadomie poza zakresem (YAGNI)

- Brak synchronizacji ulubionych z kontem / backendem.
- Brak wyszukiwarki, filtrów, sortowania, paginacji na stronie /ulubione.
- Brak licznika ulubionych w nawigacji (można dodać później).
