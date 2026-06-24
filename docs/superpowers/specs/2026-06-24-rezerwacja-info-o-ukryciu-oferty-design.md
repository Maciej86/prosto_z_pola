# Spec — Informacja o ukryciu oferty na rezerwacji klienta

**Data:** 2026-06-24
**Status:** zatwierdzony do implementacji
**Kontekst:** Panel admina / Moduł 2C-1 (moderacja ofert) + panel rolnika („Ukryj" ofertę)

## Problem

Gdy oferta zostaje ukryta — czy to **ręcznie przez rolnika** („Ukryj" = archiwizacja `manual`),
czy **przez administrację** (moderacja `moderate_hide`) — znika z publicznego katalogu, ale
klient, który ma na nią **aktywną rezerwację**, nie dostaje żadnej informacji. Jego rezerwacja
nadal istnieje, a on nie wie, że oferta zniknęła ani dlaczego.

Dwie sytuacje wymagają różnego komunikatu:

1. **Rolnik ukrył ofertę**, ale może trzymać towar pod już złożone rezerwacje. Klient powinien
   móc dopytać rolnika — stąd komunikat + przycisk do napisania wiadomości.
2. **Administracja ukryła ofertę** (naruszenie regulaminu). Tu nie ma sensu odsyłać do rolnika —
   komunikat jest czysto informacyjny.

## Zakres (decyzje z brainstormingu)

- **Które stany ukrycia:** tylko **świadome** ukrycie — ręczne „Ukryj" rolnika
  (`archived_reason = 'manual'`) oraz ukrycie przez admina (`moderated_by IS NOT NULL`).
  Auto-archiwizacja (oferta wygasła / wyprzedana, `archived_reason IN ('expired','sold_out')`)
  **nie** pokazuje komunikatu — to nie jest „ukrycie".
- **Na których rezerwacjach:** tylko **aktywne** (`pending`, `confirmed`) — tam, gdzie klient
  wciąż czeka na towar. Na `rejected`/`cancelled`/`fulfilled` ukrycie oferty jest już nieistotne.
- **Przycisk do wiadomości:** reużycie istniejącego modala pisania (`MessageModal` +
  `useStartMessage` → `sendMessageFromOffer`). Backend tworzy/odnajduje wątek klient↔rolnik
  i automatycznie docina link do oferty.
- **Perspektywa rolnika** na liście rezerwacji **nie** dostaje tej nakładki (patrz niżej).

Poza zakresem: zmiany w katalogu publicznym, zmiany w samym procesie ukrywania/moderacji,
powiadomienia push/mail, nakładka po stronie rolnika na rezerwacjach.

## Architektura

### Backend — wykrywanie (jeden nowy fakt na rezerwacji)

`ReservationRow` (wspólny kształt zwracany do frontu z `backend/src/query/reservations/reservation_select.ts`,
używany przez listę klienta, listę rolnika i podgląd po kodzie QR) dostaje **jedno nowe pole**:

```ts
offerHiddenBy: 'farmer' | 'admin' | null;
```

Do `RESERVATION_SELECT` dokładamy dwie kolumny oferty: `o.moderated_by`, `o.archived_reason`.
W `mapReservationRows` liczymy pole z **jasnym pierwszeństwem**:

```
offerHiddenBy =
  moderated_by !== null          → 'admin'      // admin ma pierwszeństwo
  : archived_reason === 'manual' → 'farmer'     // świadome „Ukryj" rolnika
  : null                                         // aktywna / auto-wygasła / wyprzedana
```

Uzasadnienie pierwszeństwa: gdyby oferta była i ręcznie zarchiwizowana, i zamoderowana,
ważniejsza (i prawdziwsza dla klienta) jest informacja o moderacji.

Backend zwraca **goły fakt** — nie filtruje po statusie rezerwacji ani perspektywie.
Reguły wyświetlania (tylko aktywne, tylko u klienta) trzyma front. Czysty rozdział:
backend = dane, front = prezentacja.

Zmiana dotyka wyłącznie `reservation_select.ts` (SELECT + interfejs `ReservationRow` +
`ReservationDbRow` + mapowanie). Wszystkie trzy źródła (lista klienta, lista rolnika,
skan QR) korzystają z tego wspólnego mapera, więc dostają pole automatycznie.

### Frontend — typ

`Reservation` (w `frontend/src/types/models.ts`) dostaje:

```ts
offerHiddenBy: 'farmer' | 'admin' | null;
```

### Frontend — widok (`ReservationCard`)

Warunek renderu nakładki:
`perspective === 'customer'` **i** status aktywny (`pending` | `confirmed`) **i** `offerHiddenBy !== null`.

Nakładka to `Alert color="tomato" variant="light"` na górze ciała karty — obok istniejącego
`blockedWarning`, ten sam wzór wizualny. Dwa warianty:

| `offerHiddenBy` | Treść | Akcja |
|---|---|---|
| `'farmer'` | „Oferta została ukryta przez rolnika. Potwierdź rezerwację w wiadomości." | przycisk **„Napisz do rolnika"** → otwiera `MessageModal` |
| `'admin'` | „Oferta została ukryta przez administrację z powodu naruszenia regulaminu." | brak przycisku |

Przycisk „Napisz do rolnika" reużywa istniejącej logiki: `useStartMessage(r.offerId)` (stan
modala, wysyłka przez `sendMessageFromOffer`) + `MessageModal` (czysty widok, odbiorca =
`r.farmName`). Po wysłaniu backend tworzy/odnajduje wątek klient↔rolnik i docina link do oferty.

Rozdział logika/widok (konwencja CLAUDE.md): stan pisania w hooku, `MessageModal` to widok.
Decyzja per-karta vs raz-na-liście — szczegół planu implementacji (funkcjonalnie bez różnicy;
istniejący `ReservationMapModal` jest już wpięty per-karta, więc to naturalny wzór).

### Perspektywa rolnika — świadomie pominięta

Rolnik na liście rezerwacji **nie** dostaje tej nakładki, bo:
- gdy **admin** ukrył ofertę rolnika — rolnik już widzi baner „do poprawy" w `OffersList`
  oraz dostaje wiadomość od administracji (kanał A);
- gdy **rolnik sam** ukrył ofertę — wie, że to zrobił.

## i18n

Nowe klucze pod istniejącym `account.reservations.*` (obok `account.reservations.blocked.*`),
np. `account.reservations.offerHidden.farmer.{body}`, `account.reservations.offerHidden.admin.{body}`,
`account.reservations.offerHidden.messageFarmer` (etykieta przycisku). Dokładny układ kluczy —
do ustalenia w planie, zgodnie z konwencją modułu. Żadnych tekstów na sztywno w JSX.

## Testy

- **Backend:** test mapowania `offerHiddenBy` w `reservation_select` (lub przez istniejące
  testy list rezerwacji): oferta aktywna → `null`; `archived_reason='manual'` + `moderated_by IS NULL`
  → `'farmer'`; `moderated_by IS NOT NULL` → `'admin'` (pierwszeństwo nawet przy `manual`);
  `archived_reason IN ('expired','sold_out')` → `null`.
- **Frontend:** test `ReservationCard` (lub czystej funkcji decydującej o nakładce): wariant
  `farmer` renderuje przycisk, wariant `admin` go nie renderuje, nakładka tylko dla
  `customer` + aktywnej rezerwacji (rolnik / nieaktywna → brak).

## Pliki (orientacyjnie)

**Backend:**
- `backend/src/query/reservations/reservation_select.ts` — SELECT (+`o.moderated_by`,
  `o.archived_reason`), interfejsy `ReservationRow`/`ReservationDbRow`, mapowanie `offerHiddenBy`.
- test mapowania (`backend/src/query/reservations/__test/…`).

**Frontend:**
- `frontend/src/types/models.ts` — pole `offerHiddenBy` w `Reservation`.
- `frontend/src/pages/Account/reservations/ReservationCard.tsx` — nakładka + reużycie
  `MessageModal`/`useStartMessage`.
- ewentualna czysta funkcja-helper decydująca o widoczności/wariancie nakładki (+test).
- `frontend/src/core/locale/locale.ts` — klucze i18n.

## Bez zmian w bazie

Wszystkie potrzebne kolumny (`offers.moderated_by`, `offers.archived_reason`) już istnieją.
Brak migracji.
