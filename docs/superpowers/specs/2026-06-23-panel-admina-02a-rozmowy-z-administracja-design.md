# Panel admina — Moduł 2A: Rozmowy z administracją (spec)

**Data:** 2026-06-23
**Plan ogólny:** `docs/superpowers/plans/2026-06-22-panel-admina-plan-ogolny.md`
**Spec parasolowy:** `docs/superpowers/specs/2026-06-22-panel-admina-design.md`
**Status:** zaakceptowany w brainstormingu (2026-06-23), przed planem implementacji.

---

## Kontekst i geneza

Punkt 2 planu ogólnego („Moderacja treści") rozrósł się w brainstormingu do trzech
niezależnych kawałków. Decyzją autora dzielimy go na osobne cykle spec→plan→implementacja:

- **A — Rozmowy z administracją** *(ten dokument)* — dwukierunkowy kanał wiadomości
  administracja ↔ użytkownik. Realizuje część „indywidualnie do użytkownika" z Punktu 3
  planu (broadcast do grup zostaje na później).
- **C — Przeglądarka + edycja ofert/wydarzeń** — listy wszystkich treści, edycja przez
  admina, a po edycji powiadomienie właściciela **przez kanał z modułu A**.
- **B — Zgłoszenia treści** — użytkownik zgłasza ofertę/wydarzenie/opinię, admin obsługuje
  kolejkę zgłoszeń (akcja zgłoszenia zwykle kończy się działaniem z C + wiadomością z A).

**Kolejność:** A → C → B (C i B zależą od kanału rozmów z A).

**Dlaczego osobny kanał, a nie reużycie `conversations`.** Istniejący model „Wiadomości"
jest sztywno związany z parą **klient↔rolnik**: kolumny `customer_id`/`farmer_id`,
`UNIQUE (customer_id, farmer_id)`, ścieżki `send_message` zakładające nadawca=klient /
cel=rolnik, oraz guard `forbidAdmin` celowo blokujący admina. Administracja to konto
systemowe i odbiorcą może być **dowolna rola**, więc nie mieści się w tym modelu.
Decyzja (brainstorming): **osobna tabela admin-rozmów** — izolacja, zero ryzyka regresji
w działającym, przetestowanym module wiadomości. Koszt: front scala dwa źródła w jednej
zakładce „Wiadomości".

---

## 1. Zakres

### Wchodzi
- Dwukierunkowy kanał rozmów **administracja ↔ użytkownik** (odbiorcą może być klient i rolnik).
- Rozmowę **zawsze inicjuje admin**; użytkownik może wyłącznie **odpisywać** w istniejącym wątku
  (brak akcji „napisz do administracji" po stronie użytkownika).
- **Jeden wspólny wątek „Administracja" na użytkownika**; obsługuje go każdy admin
  (wspólna skrzynka administracji).
- Skrzynka użytkownika (zakładka „Wiadomości") pokazuje wątek administracji **wyróżniony**,
  obok rozmów z rolnikami/klientami.
- Panel admina: zakładka „Wiadomości" (lista wątków + widok wątku + odpowiedź) oraz akcja
  „Napisz" przy użytkowniku w liście z Punktu 1.
- Po stronie admina przy każdej wiadomości administracji widać **`display_name`** konkretnego
  admina-autora; użytkownik widzi zawsze zbiorcze „Administracja".

### NIE wchodzi (świadomie — do innych modułów)
- Automatyczne powiadomienia po edycji oferty/wydarzenia → **moduł C** (użyje tego kanału).
- Zgłoszenia treści → **moduł B**.
- Broadcast do grup (wszyscy / tylko klienci / tylko rolnicy) → pełny **Punkt 3** planu.
- Wzmianki / tokeny ofert (`[[offer:ID]]`) w treści wiadomości administracji (YAGNI na teraz).

---

## 2. Model danych

Dwie nowe tabele (surowy SQL, dopisane do `backend/db/schema.sql`,
utf8mb4_unicode_ci, InnoDB — zgodnie z resztą schematu).

```sql
CREATE TABLE admin_conversations (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id            BIGINT UNSIGNED NOT NULL,    -- druga strona = administracja (instytucja, bez kolumny)
  last_message_at    DATETIME        NULL,
  user_last_read_at  DATETIME        NULL,        -- nieprzeczytane u użytkownika
  admin_last_read_at DATETIME        NULL,        -- nieprzeczytane po stronie administracji (WSPÓLNE dla wszystkich adminów)
  created_at         TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  -- CASCADE: gdy użytkownik usuwa konto, wątek z administracją znika (inaczej niż peer-rozmowy
  -- z SET NULL — tam druga osoba żyje dalej; tu „administracja" to instytucja, nie osoba).
  -- Ślad akcji admina przeżywa w audit_log.
  CONSTRAINT fk_admin_conv_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE CASCADE,
  UNIQUE KEY uq_admin_conv_user (user_id),         -- jeden wątek z administracją na użytkownika
  KEY idx_admin_conv_last (last_message_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE admin_messages (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_conversation_id BIGINT UNSIGNED NOT NULL,
  from_admin            TINYINT(1)      NOT NULL,   -- 1 = od administracji, 0 = od użytkownika
  sender_admin_id       BIGINT UNSIGNED NULL,       -- który admin pisał (NULL: wiadomość usera albo admin usunięty)
  body                  VARCHAR(2100)   NOT NULL,
  created_at            TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_admin_msg_conv FOREIGN KEY (admin_conversation_id)
      REFERENCES admin_conversations (id) ON DELETE CASCADE,
  -- SET NULL: autorstwo admina znika po usunięciu jego konta, wiadomość zostaje (jak messages.sender_id).
  CONSTRAINT fk_admin_msg_sender FOREIGN KEY (sender_admin_id)
      REFERENCES users (id) ON DELETE SET NULL,
  KEY idx_admin_msg_conv_created (admin_conversation_id, created_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

**Decyzje zatwierdzone w brainstormingu:**
- `admin_last_read_at` **wspólne** — przeczytanie przez jednego admina oznacza wątek jako
  przeczytany dla całej administracji (spójne z modelem wspólnej skrzynki).
- `user_id ON DELETE CASCADE` — usunięcie konta kasuje wątek (patrz komentarz w SQL).

**Kierunek wiadomości.** `from_admin` jawnie koduje kto pisał (nie wnioskujemy z roli ani
z `sender_admin_id`, bo dla wiadomości użytkownika `sender_admin_id` jest NULL). Tożsamość
użytkownika bierzemy z `admin_conversations.user_id`.

**Migracja dev.** Po stworzeniu tabel w `schema.sql` autor odpala je na bazie
`prosto_z_pola_dev` (świeży `schema.sql` zakłada je sam; istniejąca baza wymaga `CREATE TABLE`).

---

## 3. Backend

Surowy SQL przez pulę `mysql2`, **query-per-file** w `backend/src/query/admin_messages/`,
arrow functions, testy w `__test/`. Każda wysyłka admina → `writeAudit`.

### 3.1 Nowa akcja audytu
- Dodać do ENUM `audit_log.action` oraz do `AuditAction` w `backend/src/lib/audit.ts`
  wartość **`admin_message`**. Wymaga `ALTER TABLE audit_log MODIFY action ENUM(...)` na dev
  (analogicznie do akcji z Punktu 1).

### 3.2 Endpointy — strona admina (router `admin_api`, guard `requireAdmin`)
- `GET /api/admin/conversations` — lista wątków: `user_id`, nick użytkownika, fragment
  ostatniej wiadomości, `last_message_at`, znacznik nieprzeczytanych (po `admin_last_read_at`).
  Paginacja kursorowa wg wzoru `list_users`.
- `GET /api/admin/conversations/:userId/messages` — wiadomości wątku (chronologicznie);
  przy wiadomościach administracji dołączony `display_name` autora (JOIN po `sender_admin_id`).
- `POST /api/admin/conversations/:userId/messages` — wyślij wiadomość: **find-or-create**
  wątku po `user_id` (INSERT ... ON DUPLICATE KEY jak w `send_message`), wstaw `admin_messages`
  (`from_admin=1`, `sender_admin_id=req.user.id`), zaktualizuj `last_message_at`,
  zapisz audyt `admin_message`. Walidacja odbiorcy: użytkownik istnieje i **nie jest adminem**
  (administracja nie pisze do administracji).
- `POST /api/admin/conversations/:userId/read` — ustaw `admin_last_read_at = NOW()`.

### 3.3 Endpointy — strona użytkownika (router `messages_api`)
- Odpowiedź w wątku administracji: **tylko jeśli wątek istnieje** (użytkownik nie tworzy go
  sam). Wstaw `admin_messages` (`from_admin=0`, `sender_admin_id=NULL`), zaktualizuj
  `last_message_at`. Bez wpisu audytu (zwykła odpowiedź użytkownika).
- Oznaczenie przeczytanego przez użytkownika: `user_last_read_at = NOW()`.

### 3.4 Scalanie skrzynki użytkownika
- Listę konwersacji użytkownika rozszerzamy o wątek administracji (jeśli istnieje):
  dokładamy go do wyniku `list_conversations`, **sortowanie wspólne** po `last_message_at`.
- Globalny licznik nieprzeczytanych (`unread_count`) = nieprzeczytane peer + administracja.
- Decyzja implementacyjna (do planu): scalić w warstwie zapytań/serwisu po stronie backendu,
  zwracając jednolitą listę z polem rozróżniającym typ wątku (`peer` / `admin`), żeby front
  nie scalał dwóch wywołań.

### 3.5 RODO
- `delete_account` — `ON DELETE CASCADE` sprząta `admin_conversations` (+ `admin_messages`)
  automatycznie. W planie: test potwierdzający posprzątanie i brak kolizji z istniejącą
  kolejnością operacji w `delete_account`.

---

## 4. Frontend — skrzynka użytkownika

- W istniejącej zakładce „Wiadomości" wątek **„Administracja"** pojawia się na liście rozmów
  obok rozmów z rolnikami/klientami, sortowany wspólnie po dacie ostatniej wiadomości.
- **Wyróżnienie:** zamiast nicku/awatara rozmówcy — etykieta „Administracja" + badge w kolorze
  `forest` i ikona (np. `ShieldCheck` z lucide). Nadawcą wszystkich wiadomości administracji
  jest „Administracja" — użytkownik **nigdy** nie widzi nicku konkretnego admina.
- Widok wątku: standardowy (bańki wiadomości + pole odpowiedzi). Użytkownik tylko odpisuje.
- Wskaźnik nieprzeczytanych na zakładce „Wiadomości" obejmuje wątek administracji.
- Logika w hooku, widok w komponencie (CLAUDE.md). Reużycie istniejących komponentów skrzynki,
  gdzie się da. i18n: teksty użytkownika pod istniejącym kluczem modułu wiadomości.

---

## 5. Frontend — panel admina

- Nowa zakładka **`/admin/wiadomosci`** (aktywacja istniejącego placeholdera `soon` w nawigacji
  admina — `nav.ts`, ikona `Mail`):
  lista wątków po użytkowniku (nick, fragment ostatniej wiadomości, data, znacznik
  nieprzeczytanych) + widok wątku z polem odpowiedzi.
- **Autorstwo:** przy każdej wiadomości administracji pokazujemy `display_name` admina-autora
  (kto odpowiada). Po stronie admina autorstwo widoczne, po stronie użytkownika nie.
- **Rozpoczęcie wątku:** akcja „Napisz" przy użytkowniku w liście z Punktu 1 (pozycja w menu „⋮"
  wiersza `AdminUserRow`) → otwiera/tworzy wątek i przenosi do widoku rozmowy. Akcja niedostępna
  dla kont admina (administracja nie pisze do administracji).
- Modale (np. potwierdzenia) w `forestModalHeaderStyles`; i18n pod `admin.*`.
- Logika w hookach (`useAdminConversations`, `useAdminThread` lub podobne), widok w komponentach.

---

## 6. Testy

### Backend (Vitest, `__test/`)
- find-or-create: jeden wątek na użytkownika (`UNIQUE`), powtórna wysyłka nie tworzy duplikatu.
- wysyłka admina (`from_admin=1`, `sender_admin_id` ustawiony) i odpowiedź użytkownika
  (`from_admin=0`, `sender_admin_id=NULL`).
- użytkownik **nie może** utworzyć wątku ani pisać bez istniejącego wątku.
- administracja nie może pisać do konta admina (walidacja odbiorcy).
- liczniki nieprzeczytanych: wspólny `admin_last_read_at` (przeczytanie przez jednego admina
  zeruje unread administracji), `user_last_read_at` po stronie użytkownika.
- scalanie skrzynki: wątek administracji dołączony do listy + `unread_count` = peer + admin.
- audyt `admin_message` przy wysyłce admina.
- `delete_account`: CASCADE sprząta wątek i wiadomości.

### Frontend (Vitest, `__test/`)
- hook skrzynki użytkownika: wątek administracji wyróżniony, scalony do listy, unread liczony.
- hook panelu admina: lista wątków, wysyłka, oznaczanie przeczytanych, akcja „Napisz".

---

## 7. Zgodność z konwencjami (CLAUDE.md)
- Arrow functions; query-per-file; testy w `__test/`; logika w hookach, widok w komponentach.
- Modale w `forestModalHeaderStyles`; i18n pod `admin.*` (panel) / istniejący klucz wiadomości
  (skrzynka użytkownika).
- Surowy SQL przez pulę `mysql2` (bez ORM).
- **Commity robi autor ręcznie** — ten spec i implementacja nie są commitowane przez Claude.

## 8. Otwarte do rozstrzygnięcia w planie implementacji
- Dokładny kształt zunifikowanej listy skrzynki (pole typu wątku, format fragmentu ostatniej
  wiadomości) i czy reużyć istniejące komponenty wątku 1:1.
- Czy odpowiedź użytkownika w wątku administracji ma jakikolwiek limit/anty-spam (na teraz: brak,
  poza walidacją długości `body`).
- Czy wskaźnik nieprzeczytanych w nawigacji admina pokazujemy globalnie czy tylko na zakładce.
