# Spec: Moduł „Wiadomości" + wspólny modal logowania

Data: 2026-06-17
Status: zatwierdzony do planowania

## Cel

Umożliwić zalogowanym użytkownikom prywatną korespondencję klient ↔ rolnik:
- z **poziomu oferty** (przycisk „Napisz wiadomość" w `SellerCard`),
- z **panelu** (`/konto/wiadomosci`) — lista czatów + widok rozmowy.

Przy okazji: zamienić dotychczasowe przekierowanie anonima na logowanie (rezerwacja)
na **wspólny modal „Nie jesteś zalogowany"** i użyć go także dla wiadomości.

## Zasady produktu (kontekst)

- Pisać mogą **tylko zalogowani**. Anonim → modal `AuthRequiredModal`.
- **Jeden wątek na parę osób** (niezależnie od liczby ofert). Wejście z różnych ofert
  tego samego rolnika trafia do tego samego czatu.
- Brak numerów telefonu — kontakt wyłącznie w aplikacji.
- MVP: bez maili o nowej wiadomości (tylko in-app), bez edycji/usuwania wiadomości,
  bez załączników, bez formatowania, bez WebSocketów, bez rozmów grupowych.

---

## 1. Model danych (MySQL, surowy SQL — bez ORM)

Dwie nowe tabele w `backend/db/schema.sql`, wzorowane na `reservations`.

### `conversations`
- `id` BIGINT UNSIGNED PK AI
- `customer_id` BIGINT UNSIGNED NOT NULL — inicjator (osoba pisząca do sprzedawcy)
- `farmer_id` BIGINT UNSIGNED NOT NULL — sprzedawca, z którego oferty wyszedł kontakt
- `last_message_at` DATETIME NULL — do sortowania listy
- `customer_last_read_at` DATETIME NULL
- `farmer_last_read_at` DATETIME NULL
- `created_at`, `updated_at` TIMESTAMP
- FK `customer_id` → users(id) ON DELETE CASCADE
- FK `farmer_id` → users(id) ON DELETE CASCADE
- `UNIQUE (customer_id, farmer_id)` — gwarantuje **jeden wątek na parę**
- `CHECK (customer_id <> farmer_id)` — nie piszemy do siebie
- `KEY (customer_id, last_message_at)`, `KEY (farmer_id, last_message_at)` — listy obu stron

**Nieprzeczytane**: wiadomości z `created_at` nowszym niż mój `*_last_read_at`,
których `sender_id` to nie ja. To wystarcza do licznika i wyróżnienia czatu — bez
pola „przeczytane" na każdej wiadomości.

> Edge case świadomie pominięty: rolnik piszący do innego rolnika trafia w slot
> `customer_id`; u odbiorcy zostanie opisany etykietą „klient". Nietypowe, nieszkodliwe.

### `messages`
- `id` BIGINT UNSIGNED PK AI
- `conversation_id` BIGINT UNSIGNED NOT NULL → conversations(id) ON DELETE CASCADE
- `sender_id` BIGINT UNSIGNED NOT NULL → users(id) ON DELETE CASCADE
- `body` VARCHAR(2000) NOT NULL — **czysty tekst**, bez formatowania
- `created_at` TIMESTAMP
- `KEY (conversation_id, created_at)` — historia + paginacja kursorowa

### Wzmianki ofert
Token tekstowy w `body`: `[[offer:123]]`. Wstawiany:
- automatycznie przy pierwszej wiadomości z oferty,
- ręcznie przez `@` w panelu.

Renderowanie: parsujemy `body`, zbieramy ID ofert, jednym zapytaniem pobieramy
tytuły, zamieniamy token na link do `/oferta/:id` z aktualnym tytułem.
Oferta usunięta / brak tytułu → tekst zastępczy `messages.mention.unavailable`.
Token jest walidowany przy zapisie (tylko liczba); brak innej składni → brak
ryzyka wstrzyknięcia markupu.

---

## 2. Backend (Express)

Nowa trasa `backend/src/routes/messages_api.ts`, montowana w `server.ts`, cała za
`requireAuth`. Zapytania w `backend/src/query/messages/*` (jak `query/reservations/*`).

| Metoda | Ścieżka | Wejście | Działanie |
|---|---|---|---|
| POST | `/api/messages` | `{ offerId, body }` **lub** `{ conversationId, body }` | Wyślij. Z oferty: znajdź/utwórz wątek ze sprzedawcą + **doklej** `[[offer:ID]]`. Z panelu: dopisz do istniejącego wątku. Aktualizuje `last_message_at`. |
| GET | `/api/messages/conversations` | — | Moja lista: druga strona (nick/farm_name/avatar), podgląd ostatniej wiadomości, `unreadCount`, `lastMessageAt`. Sort: **nieprzeczytane najpierw**, potem `last_message_at` malejąco. |
| GET | `/api/messages/conversations/:id` | `?cursor=` | Historia (paginacja kursorowa jak rezerwacje). **Oznacza przeczytane** (ustawia mój `*_last_read_at = NOW()`). Tylko uczestnik wątku. |
| GET | `/api/messages/unread-count` | — | `{ count }` do plakietki w nawigacji. |
| GET | `/api/messages/mentionable-offers` | `?conversationId=` | Aktywne oferty `farmer_id` z wątku (id + tytuł) do podpowiedzi `@`. |

- Autoryzacja: każdy endpoint sprawdza, że bieżący user jest uczestnikiem wątku
  (`customer_id` lub `farmer_id`), inaczej 403/404.
- Walidacja `body`: niepusty po `trim`, ≤ 2000 znaków (schemat w `config/schemas.ts`).
- Audit log: wysłanie wiadomości jako `create` na `entity_type='message'` (spójnie
  z resztą; bez treści w snapshot — minimalizacja danych).
- Świeżość bez WebSocketów: **polling** po stronie frontu (sekcja 3).

---

## 3. Frontend (React + Mantine + TS)

### Strona oferty
- `SellerCard.tsx`: ożywić istniejący wyłączony przycisk „Napisz wiadomość"
  (`offer.seller.message`); usunąć tooltip „wkrótce".
- Nowy `pages/Offers/MessageModal.tsx` — nagłówek „Do: rolnik XXX", `Textarea`
  (bez formatowania), przyciski „Wyślij" / „Zamknij". Link do oferty doklejany
  automatycznie, więc `@` w tym modalu nie jest potrzebne.
- Hook `useStartMessage.ts` — wysyłka `{ offerId, body }`, toast po sukcesie.

### Wspólny modal logowania (dotyczy też rezerwacji)
- `components/AuthRequiredModal/AuthRequiredModal.tsx` — tytuł „Nie jesteś
  zalogowany", treść, trzy przyciski: **Zaloguj** (`/logowanie`),
  **Załóż konto** (`/rejestracja`), **Anuluj** (zamknij). Klucz i18n `auth.required.*`.
- Hook `useAuthGate.ts` — `{ opened, requireAuth(action), close }`: gdy zalogowany
  wykonuje `action`, gdy nie — otwiera modal.
- `useReserve.ts`: zamiast `navigate('/logowanie')` + notyfikacji (linie 44–48)
  użyć `useAuthGate`. Ten sam modal podpięty pod „Zarezerwuj odbiór" i „Napisz wiadomość".

### Panel — nawigacja
- `pages/Account/nav.ts`: nowa pozycja `Wiadomości` (`/konto/wiadomosci`, ikona
  `MessageCircle`/`Mail` z lucide) dla **obu ról**, z **plakietką nieprzeczytanych**.
- `core/router.tsx`: trasy dzieci `wiadomosci` (lista) i `wiadomosci/:id` (rozmowa)
  pod `/konto`.

### Panel — widoki (`pages/Account/messages/`)
- `MessagesPage.tsx` — lista boksów „Czat z rolnikiem XXX" / „Czat z klientem YYY".
  Nieprzeczytane **wyróżnione i na górze**. Stany puste/ładowanie jak w innych listach.
- `ConversationView.tsx` — rozmowa. Desktop: dwie kolumny (lista + rozmowa).
  Telefon: pełny ekran z „wstecz".
- `MessageBubble.tsx` — moje po prawej, rozmówcy po lewej; czas formatowany jak
  w reszcie aplikacji; render wzmianek ofert jako link.
- `MessageComposer.tsx` — `Textarea` + obsługa `@` (popover z ofertami rolnika →
  wstawia token `[[offer:ID]]`, w polu widać czytelną nazwę).
- Hooki: `useConversations.ts`, `useConversation.ts` (z **pollingiem ~5 s** gdy
  otwarta), `useUnreadCount.ts` (**polling ~30 s**, zasila plakietkę), `useOfferMentions.ts`.

### Konwencje
- Logika w hookach, komponenty tylko prezentują (CLAUDE.md).
- i18n: jeden klucz główny **`messages.*`** w `core/locale/locale.ts` (+ `auth.required.*`).
- Funkcje strzałkowe; testy w `__test/` współlokowane.
- Warstwa wizualna listy i czatu: skill **frontend-design**.
- API frontu w `api/messages.ts` (jak `api/reservations.ts`).

---

## 4. Poza zakresem (MVP)
Maile o nowej wiadomości, edycja/usuwanie wiadomości, załączniki/zdjęcia,
formatowanie tekstu, WebSockety, rozmowy grupowe, plakietka w dolnym pasku mobile
(do rozważenia później).

## 5. Testy (zakres)
- Backend: walidacja `body`, znajdź/utwórz wątek (idempotencja pary), autoryzacja
  uczestnika, liczenie nieprzeczytanych, doklejenie `[[offer:ID]]` z oferty.
- Frontend: parser wzmianek (token → link / „niedostępna"), sort listy
  (nieprzeczytane na górze), `useAuthGate` (zalogowany vs anonim).
