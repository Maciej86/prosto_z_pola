# Spec: usuwanie konta — wiadomości, opinie, rezerwacje (RODO)

**Status:** projekt do review (kod jeszcze nie ruszany)
**Zakres:** zachowanie danych powiązanych z użytkownikiem przy `DELETE /api/account`.

## 1. Cel i zasada przewodnia

Po usunięciu konta:

- **treść wytworzona przez usuwającego się** (wiadomości, komentarz opinii) — **znika**
  (RODO; usuwamy też ewentualny adres/telefon wklejony w wolny tekst),
- **dane drugiej strony i wartość społeczna** (rozmowa partnera, ocena reputacyjna rolnika)
  — **zostają**, z autorem zanonimizowanym do „Użytkownik usunięty",
- gdy znika **ostatnia** powiązana strona — rekord kasuje się fizycznie (brak sierot).

Zasada: **dane osobowe i wolny tekst usuwanego → kasujemy; sygnał wspólny/społeczny → anonimizujemy i zostawiamy.**

Spójna decyzja w trzech obszarach:

| Dane | Klient usuwa konto | Rolnik usuwa konto |
|---|---|---|
| **Wiadomości** | treść jego wiadomości → tombstone, nadawca `NULL`; rozmowa zostaje drugiej stronie | jw. (symetrycznie) |
| **Opinie** | **kciuk zostaje**, autor `NULL`, **komentarz czyszczony** | opinie o nim → kasowane (kaskada) |
| **Rezerwacje** | kasowane (kaskada) — bez zmian | kasowane przez kasację ofert — bez zmian |

---

## 2. Stan obecny (punkt wyjścia)

`backend/src/query/users/delete_account.ts` robi tylko: anonimizację e-maila w `audit_log`
+ `DELETE FROM users`. Cała reszta dzieje się przez **kaskady FK** w `backend/db/schema.sql`:

- `messages.sender_id` → users **CASCADE** (schema.sql:217)
- `conversations.customer_id` / `farmer_id` → users **CASCADE** (oba)
- `reviews.author_id` → users **CASCADE** (schema.sql:237-238)
- `reviews.farmer_id` → users **CASCADE** (schema.sql:235-236)
- `reservations.customer_id` → users **CASCADE** (schema.sql:167-168)
- `reservations.offer_id` → offers **CASCADE** (165-166); `offers.seller_id` → users **CASCADE** (113-114)

Efekt: dziś **wszystko jest twardo kasowane**, bez anonimizacji.

### Bug pochodny (do naprawy w ramach tego speca)

Liczniki reputacji `users.thumbs_up` / `thumbs_down` są **zdenormalizowane** (schema.sql:28-30)
i przeliczane **tylko** w `upsert_review.ts:66-73`. Gdy dziś klient kasuje konto, jego opinie
znikają kaskadą, ale liczniki rolników **nie są przeliczane** → dryf reputacji.
Wybór anonimizacji opinii (sekcja 4) **rozwiązuje ten bug u źródła** — wiersz opinii zostaje,
więc kciuk dalej się liczy poprawnie.

---

## 3. Wiadomości (wariant 1 + nudge)

### 3.1 Schema (`backend/db/schema.sql`)

**`messages`:**
- `sender_id` → **NULL** (dziś `NOT NULL`),
- `fk_messages_sender`: `ON DELETE CASCADE` → **`ON DELETE SET NULL`**.

**`conversations`:**
- `customer_id`, `farmer_id` → **NULL** (dziś `NOT NULL`),
- oba FK: `ON DELETE CASCADE` → **`ON DELETE SET NULL`**.

> Niuans MySQL działający na korzyść: `UNIQUE uq_conversations_pair (customer_id, farmer_id)`
> dopuszcza wiele wierszy, gdy któraś kolumna jest `NULL`; `CHECK (customer_id <> farmer_id)`
> z `NULL` przechodzi.

ALTER-y (dla produkcji; dev odtwarza ze `schema.sql`).

> **Uwagi MySQL (dwie pułapki):**
> 1. Nie łącz `DROP FOREIGN KEY` i `ADD CONSTRAINT` o tej samej nazwie w jednym `ALTER TABLE`
>    — błąd `1826 Duplicate foreign key constraint name`. Rozbij na osobne instrukcje.
> 2. Kolumna użyta w `CHECK` nie może mieć FK `ON DELETE SET NULL` — błąd `3823`. Dlatego
>    usuwamy `chk_conversations_not_self` i `chk_reviews_not_self` (invariant „nie pisz/oceniaj
>    siebie" pilnuje aplikacja: `send_message`, `upsert_review`).

```sql
-- messages
ALTER TABLE messages DROP FOREIGN KEY fk_messages_sender;
ALTER TABLE messages MODIFY sender_id BIGINT UNSIGNED NULL;
ALTER TABLE messages
  ADD CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id)
      REFERENCES users (id) ON DELETE SET NULL;

-- conversations (DROP CHECK przed dodaniem FK SET NULL — błąd 3823)
ALTER TABLE conversations DROP CHECK chk_conversations_not_self;
ALTER TABLE conversations DROP FOREIGN KEY fk_conversations_customer;
ALTER TABLE conversations DROP FOREIGN KEY fk_conversations_farmer;
ALTER TABLE conversations MODIFY customer_id BIGINT UNSIGNED NULL;
ALTER TABLE conversations MODIFY farmer_id   BIGINT UNSIGNED NULL;
ALTER TABLE conversations
  ADD CONSTRAINT fk_conversations_customer FOREIGN KEY (customer_id)
      REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE conversations
  ADD CONSTRAINT fk_conversations_farmer FOREIGN KEY (farmer_id)
      REFERENCES users (id) ON DELETE SET NULL;
```

### 3.2 `delete_account.ts` — kroki (w transakcji, PRZED `DELETE FROM users`)

```sql
-- 1) Rozmowy, w których DRUGA strona już nie istnieje → skasuj (kaskada usunie ich wiadomości)
DELETE FROM conversations
 WHERE (customer_id = :userId AND farmer_id   IS NULL)
    OR (farmer_id   = :userId AND customer_id IS NULL);

-- 2) Wyczyść treść i odepnij nadawcę (RODO) — MUSI być przed DELETE users
UPDATE messages SET body = '', sender_id = NULL WHERE sender_id = :userId;

-- 3) W rozmowach z żyjącą drugą stroną → odepnij tylko naszą stronę (rozmowa zostaje)
UPDATE conversations SET customer_id = NULL WHERE customer_id = :userId;
UPDATE conversations SET farmer_id   = NULL WHERE farmer_id   = :userId;
```

> `body = ''` — placeholder tekstowy trzymamy w i18n, nie w bazie; front rozpoznaje tombstone
> po `senderId === null`.

### 3.3 Backend — odczyt

- **Krytyczne:** w `list_conversations.ts` / `get_conversation_meta.ts` JOIN na `users`
  po drugiej stronie zmienić na **`LEFT JOIN`** (inaczej rozmowa zniknie ocalałej osobie);
  brak nazwy → zwracać `null`.
- `MessageRow.senderId`: `number` → **`number | null`**.

### 3.4 Frontend

- `types/models.ts`: `Message.senderId: number | null`.
- `MessageBubble.tsx`: gdy `senderId === null` → wyszarzony, kursywny bąbelek
  `t('messages.thread.deletedMessage')` zamiast `renderMessageBody(...)`.
- `ConversationView.tsx`: `otherName` fallback na `t('messages.thread.deletedUser')`.
- `MessageComposer.tsx`: **nudge** nad textareą (mały, wyszarzony, trwały).
- `ConversationsList.tsx` / `ConversationListItem.tsx`: nazwa „Użytkownik usunięty",
  podgląd ostatniej wiadomości → „Wiadomość usunięta" dla tombstone.

### 3.5 i18n (`locale.ts`, klucz `messages`)

```
messages.thread.nudge:          "Nie podawaj numeru telefonu ani adresu — odbiór potwierdzasz kodem QR."
messages.thread.deletedMessage: "Wiadomość usunięta"
messages.thread.deletedUser:    "Użytkownik usunięty"
```

---

## 4. Opinie (anonimizacja autora; kciuk zostaje, komentarz znika)

Konwencja branżowa (Allegro/Amazon/Airbnb/Google): recenzja autora, który skasował konto,
**zostaje jako anonimowa** — ocena dalej się liczy. Spójne z celem produktu (reputacja
„ostrzega przed oszustami") i z decyzją o wiadomościach.

### 4.1 Schema (`backend/db/schema.sql`, tabela `reviews`)

- `author_id` → **NULL** (dziś `NOT NULL`),
- `fk_reviews_author`: `ON DELETE CASCADE` → **`ON DELETE SET NULL`**.
- `farmer_id` i `fk_reviews_farmer` — **bez zmian** (gdy rolnik znika, opinie o nim kasujemy).

> Uwaga na klucz unikalny opinii (para autor–rolnik, jeśli istnieje): po `SET NULL` wiele
> wierszy `(NULL, farmerX)` współistnieje (ta sama własność MySQL co przy konwersacjach).
> **Do potwierdzenia przy implementacji:** nazwa i kolumny tego unique key.

ALTER (osobne instrukcje + DROP CHECK — patrz uwagi `1826`/`3823` w sekcji 3.1):

```sql
ALTER TABLE reviews DROP CHECK chk_reviews_not_self;
ALTER TABLE reviews DROP FOREIGN KEY fk_reviews_author;
ALTER TABLE reviews MODIFY author_id BIGINT UNSIGNED NULL;
ALTER TABLE reviews
  ADD CONSTRAINT fk_reviews_author FOREIGN KEY (author_id)
      REFERENCES users (id) ON DELETE SET NULL;
```

### 4.2 `delete_account.ts` — krok dla opinii (w tej samej transakcji, PRZED `DELETE FROM users`)

```sql
-- Wyczyść komentarz autora (RODO, wolny tekst) i odepnij autora; kciuk (rating) zostaje
UPDATE reviews SET comment = NULL, author_id = NULL WHERE author_id = :userId;
```

> `comment` jest `NULL`-owalny (VARCHAR(500) NULL) — ustawiamy `NULL`, nie `''`.
> Dzięki temu, że wiersz opinii **zostaje**, liczniki `thumbs_up/down` rolnika pozostają
> poprawne — **nie trzeba ich przeliczać**. (To naprawia bug dryfu z sekcji 2.)

### 4.3 Backend — odczyt opinii

- Wszędzie, gdzie zapytanie ciągnie **nazwę autora** opinii przez JOIN na `users(author_id)`
  → zmienić na **`LEFT JOIN`**; brak nazwy → `null`.
  **Do potwierdzenia przy implementacji:** które pliki w `backend/src/query/reviews/*`
  (lista opinii o rolniku / na profilu) robią ten JOIN i czy jest INNER.
- Typ odpowiedzi opinii: `authorId: number | null`, `authorName: string | null`,
  `comment: string | null`.

### 4.4 Frontend — wyświetlanie opinii

- Komponent listy/karty opinii (do potwierdzenia ścieżka, np. profil rolnika):
  - `authorId === null` lub brak nazwy → `t('reviews.deletedAuthor')` („Użytkownik usunięty"),
  - pusty/`null` `comment` → nie renderować bloku komentarza (sam kciuk + data).

### 4.5 i18n (`locale.ts`, klucz modułu opinii — do potwierdzenia nazwa klucza)

```
reviews.deletedAuthor: "Użytkownik usunięty"
```

---

## 5. Rezerwacje — bez zmian (kasowanie)

Pozostawiamy obecne kaskady. Uzasadnienie: aplikacja **nie prowadzi płatności** (CLAUDE.md),
brak wymogów księgowo-podatkowych, rezerwacja jest ulotną deklaracją odbioru offline.
Brak powodu, by trzymać rezerwacje po stronie, która zniknęła; kasowanie jest najczystsze
pod RODO.

- Klient usuwa → `reservations.customer_id` CASCADE kasuje jego rezerwacje.
- Rolnik usuwa → kasacja ofert (offers.seller_id CASCADE) → `reservations.offer_id` CASCADE.

**Opcjonalnie, na później (poza tym specem):** powiadomić drugą stronę, gdy znika
*potwierdzona, przyszła* rezerwacja. Niegroźne bez płatności, więc polish.

---

## 6. Kolejność operacji w `delete_account.ts` (całość)

Wszystko w jednej transakcji, PRZED dotychczasowym `DELETE FROM users`:

1. `DELETE FROM conversations` gdzie druga strona już `NULL` (sekcja 3.2 krok 1).
2. `UPDATE messages` — czyszczenie treści + `sender_id = NULL` (3.2 krok 2).
3. `UPDATE conversations` — odpięcie naszej strony (3.2 krok 3).
4. `UPDATE reviews` — czyszczenie komentarza + `author_id = NULL` (4.2).
5. (istniejące) anonimizacja `audit_log.user_email`.
6. (istniejące) `DELETE FROM users` — kaskadowo sprząta rezerwacje, oferty, zdjęcia, tokeny.

Zaktualizować komentarz nagłówkowy w `delete_account.ts` (dziś twierdzi, że kaskada usuwa
wiadomości/opinie — to już nieprawda).

---

## 7. Przypadki brzegowe

- **Obie strony rozmowy usuwają konto:** druga kasacja trafia w krok 1 → rozmowa + tombstone'y
  znikają fizycznie. Brak sierot.
- **Opinia po anonimizacji autora a potem kasacja rolnika:** `reviews.farmer_id` CASCADE
  i tak usunie opinię — czysto.
- **Wzmianki `[[offer:ID]]`** w ocalałych wiadomościach: istniejący fallback
  „oferta niedostępna" działa bez zmian.
- **Pusta `body`/`comment`:** dozwolone tylko dla tombstone/anonimizacji; walidacja nowych
  wiadomości i opinii bez zmian (dalej wymagają treści wg dotychczasowych reguł).

---

## 8. Lista zmian (checklista implementacyjna)

**Schema (`backend/db/schema.sql`):**
- [ ] `messages.sender_id` NULL + FK SET NULL
- [ ] `conversations.customer_id`/`farmer_id` NULL + oba FK SET NULL
- [ ] `reviews.author_id` NULL + FK SET NULL
- [ ] ALTER-y do dokumentu migracyjnego/prod

**Backend:**
- [ ] `delete_account.ts` — kroki 1–4 + aktualizacja komentarza
- [ ] `list_conversations.ts` / `get_conversation_meta.ts` — LEFT JOIN + null name
- [ ] query opinii (lista/profil) — LEFT JOIN na autorze + null name *(potwierdzić pliki)*
- [ ] `MessageRow.senderId: number | null`; typ opinii `authorId/authorName/comment` nullable

**Frontend:**
- [ ] `Message.senderId` nullable; typ opinii nullable
- [ ] `MessageBubble` — tombstone
- [ ] `ConversationView` / listy — fallback „Użytkownik usunięty", podgląd tombstone
- [ ] `MessageComposer` — nudge
- [ ] komponent opinii — fallback autora + ukrycie pustego komentarza *(potwierdzić ścieżkę)*
- [ ] i18n: `messages.thread.{nudge,deletedMessage,deletedUser}`, `reviews.deletedAuthor`

**Rezerwacje:** bez zmian.

---

## 9. Pytania otwarte

1. Tombstone wiadomości: wyszarzone „Wiadomość usunięta" (domyślne, 1a) vs całkowite ukrycie
   wierszy (1b). Spec zakłada 1a.
2. Nudge: trwały tekst pod inputem (domyślne) vs jednorazowy zamykany baner.
3. Aktywne wykrywanie PII (regex telefon/e-mail) — proponowane **na później**.
4. Powiadomienie o znikającej potwierdzonej rezerwacji — **na później**.
5. Ulotność wiadomości/opinii (auto-kasowanie po czasie) — **poza tym specem**.
