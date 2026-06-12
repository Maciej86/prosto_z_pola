# Backend — Prosto z Pola

API aplikacji: **Express + mysql2 (surowy SQL, bez ORM) + TypeScript**, baza **MySQL 8**.
Domyślnie działa na `http://localhost:4000`.

> Ten plik opisuje **stan folderów** i **schemat bazy**. Aktualizuj go przy każdej
> zmianie struktury katalogów lub schematu (`db/schema.sql`).

## Uruchamianie

```bash
cp .env.example .env                       # uzupełnij dane do MySQL
mysql -u root -p prosto_z_pola_dev < db/schema.sql   # schemat (jednorazowo)
npm install
npm run dev                                # tsx watch — auto-reload
```

| Skrypt | Działanie |
|---|---|
| `npm run dev` | serwer w trybie watch (`tsx watch`) |
| `npm run build` | kompilacja TS → `dist/` |
| `npm start` | uruchomienie zbudowanej wersji (`node dist/server.js`) |
| `npm run db:ping` | szybki test połączenia z bazą |

## Struktura folderów

```
backend/
├── db/
│   └── schema.sql          # schemat bazy (8 tabel) + seed kategorii
├── logs/                   # logi winstona (poza gitem); patrz „Logi”
│   ├── access/             #   log dostępu HTTP   — plik na dobę, 14 dni
│   ├── error/              #   tylko błędy        — plik na dobę, 14 dni
│   └── combined/           #   wszystko (info+)   — plik na dobę, 14 dni
└── src/
    ├── server.ts           # punkt wejścia: Express, montowanie routerów, backstop 500
    ├── config/
    │   ├── env.ts          # walidacja i odczyt zmiennych środowiskowych (.env)
    │   └── schemas.ts      # schematy ZOD (register/login/verify/resend) + reguła hasła
    ├── db/
    │   ├── pool.ts         # pula połączeń mysql2 (namedPlaceholders)
    │   └── ping.ts         # skrypt testu połączenia
    ├── lib/
    │   ├── logger.ts          # winston (access/error/combined, rotacja dzienna 14 dni)
    │   ├── response.ts        # ok() / fail() — koperta { message, error, data }
    │   ├── validation.ts      # validationFields() — błędy ZOD → data.fields
    │   ├── audit.ts           # writeAudit() — zapis zdarzeń do tabeli audit_log
    │   ├── jwt.ts             # sign/verify access tokenu (JWT)
    │   ├── tokens.ts          # createToken() (raw+hash) + hashToken()
    │   ├── single-use-token.ts# issue/consume jednorazowych tokenów (verify, reset)
    │   ├── password.ts        # dummyPasswordHash (obrona timingowa /login)
    │   ├── user.ts            # wspólny typ PublicUser + UserRole
    │   ├── auth-cookie.ts     # set/clear ciasteczka refresh (httpOnly, SameSite, path)
    │   ├── mailer.ts          # transport SMTP (nodemailer) — sendMail()
    │   ├── emails/            # buildLinkEmail (wspólny layout + nota bezpieczeństwa) + szablony
    │   └── __test/            # testy jednostkowe lib — konwencja: testy w __test/
    ├── middleware/
    │   └── access-log.ts      # log każdego żądania HTTP do folderu access/
    ├── routes/                # routery feature'owe (jeden plik na feature)
    │   └── auth_api.ts        #   register / verify / resend / login / refresh / logout / forgot / reset
    └── query/                 # zapytania do bazy (jeden plik = jedno zapytanie), grupowane per feature
        └── auth/              # wszystko wokół konta: rejestracja, sesje, weryfikacja, reset hasła
            ├── create_user.ts              # INSERT users + audit; ZWRACA kopertę
            ├── find_user_for_login.ts      # SELECT konta do logowania (z hashem hasła)
            ├── find_unverified_user.ts     # konto niezweryfikowane po e‑mailu (resend)
            ├── find_user_by_email.ts       # konto po e‑mailu (forgot password)
            ├── issue_refresh_token.ts      # INSERT refresh (hash) z TTL + ip/ua
            ├── rotate_refresh_token.ts     # rotacja: unieważnij stary + wstaw nowy (transakcja)
            ├── revoke_refresh_token.ts     # logout: unieważnij sesję (przez revoke_all_user_sessions)
            ├── revoke_all_user_sessions.ts # unieważnij WSZYSTKIE sesje usera (race-safe, FOR UPDATE)
            ├── verify_email_token.ts       # potwierdzenie adresu (consumeSingleUseToken)
            └── reset_password_with_token.ts# reset hasła + revoke sesji (consumeSingleUseToken)
```

> **Testy:** pliki `*.test.ts` trzymamy w folderach `__test/` współlokowanych obok kodu
> (np. `src/lib/__test/jwt.test.ts`). Uruchomienie: `npm test` (vitest).

**Konwencja (wzór: `register/backend-app`):** płaski układ `routes/` + `query/`.
- **`routes/<feature>_api.ts`** — router. Handler: waliduje body schematem ZOD (inline),
  hashuje hasło, woła funkcję z `query/`, odsyła zwróconą kopertę. Eksport nazwany
  (np. `export const authApi = router`), montowany w `server.ts` z prefiksem.
- **`query/<feature>/<akcja>.ts`** — jedna funkcja = jedno zapytanie. Robi SQL i **sama
  zwraca kopertę** `{ message, error, data }` (`ok()`/`fail()`); `try/catch` z `logger`.
  Bez osobnych warstw service/controller/repository.

## Endpointy

| Metoda | Ścieżka | Opis | Kody |
|---|---|---|---|
| `GET` | `/health` | serwer + baza żyją | `200` / `503` |
| `POST` | `/api/auth/register` | rejestracja konta (rolnik/klient) + wysyłka maila weryfikacyjnego | `200` (+ flaga `error`) / `400` |
| `POST` | `/api/auth/verify` | potwierdzenie adresu e‑mail tokenem z linku (`{ token }`) | `200` / `400` |
| `POST` | `/api/auth/resend-verification` | ponowna wysyłka linku (`{ email }`; odpowiedź zawsze identyczna) | `200` |
| `POST` | `/api/auth/login` | logowanie (`{ email, password }`) → access token + ciasteczko refresh | `200` / `400` / `401` / `403` |
| `POST` | `/api/auth/refresh` | wymiana ciasteczka refresh na nowy access (rotacja) | `200` / `401` |
| `POST` | `/api/auth/logout` | unieważnienie refresh tokenu + czyszczenie ciasteczka | `200` |

**Format odpowiedzi (każdy endpoint):** koperta `{ message, error, data }`, gdzie `message`
to **klucz tłumaczenia** (front tłumaczy), a błędy walidacji per pole są w `data.fields`.
Helpery: `ok()` / `fail()` (`src/lib/response.ts`).

## Logowanie i sesje (JWT)

Sesja opiera się na **dwóch tokenach** o różnym czasie życia i różnym miejscu przechowywania:

| Token | Czas życia | Gdzie żyje | Co zawiera |
|---|---|---|---|
| **access** (JWT) | krótki (`JWT_ACCESS_TTL`, ~15 min) | **w pamięci frontu** (nie w ciasteczku) | `{ sub: <id usera>, role, iat, exp }`, podpisane `JWT_ACCESS_SECRET` |
| **refresh** (nieprzezroczysty) | długi (`REFRESH_TTL_DAYS`, 7 dni) | **ciasteczko `httpOnly`** | sam losowy token (64 znaki hex) — **żadnych danych użytkownika** |

### Co dokładnie trzymamy w ciasteczku `refresh_token`

- **Tylko surowy, losowy token** (`randomBytes(32)` → 64 znaki hex). **Nie ma tam ID, e‑maila ani
  roli** — tożsamość ustala serwer, odnajdując **hash** tego tokenu w tabeli `refresh_tokens`.
  W bazie nigdy nie ma surowego tokenu, tylko jego SHA‑256 (wyciek bazy nie daje działających sesji).
- **Atrybuty ciasteczka** (`src/lib/auth-cookie.ts`):
  - `httpOnly` — JavaScript w przeglądarce go **nie odczyta** (ochrona przed kradzieżą przez XSS),
  - `SameSite=Strict` — nie jest wysyłane przy żądaniach z obcych stron (ochrona przed CSRF),
  - `Secure` — wysyłane tylko po HTTPS (prod; lokalnie `false` przez `COOKIE_SECURE`),
  - `path=/api/auth` — wraca tylko do tras logowania, nie do całego API,
  - `Max-Age` = `REFRESH_TTL_DAYS`.

> Access token (ten z danymi `sub`/`role`) **nie** trafia do ciasteczka — front trzyma go w pamięci
> JS. Dzięki temu nie wraca automatycznie przy każdym żądaniu i nie jest narażony na CSRF.

### Przepływ

1. **`/login`** — walidacja → `bcrypt.compare`. Zły e‑mail **lub** złe hasło → ten sam błąd
   `401 invalidCredentials` (nie zdradzamy, co nie pasowało; `bcrypt` liczymy zawsze, także gdy
   konta nie ma — stały fałszywy hash — żeby czas odpowiedzi nie ujawniał istnienia e‑maila).
   Hasło OK, ale konto **niezweryfikowane** (`email_verified_at IS NULL`) → `403 emailNotVerified`.
   Sukces → odpowiedź `{ user, accessToken }` + ustawienie ciasteczka refresh.
2. **`/refresh`** — gdy access wygaśnie (~15 min), front woła ten endpoint; ciasteczko refresh leci
   automatycznie. Serwer znajduje token po hashu i **rotuje**: stary dostaje `revoked = 1`, powstaje
   nowy (nowe ciasteczko), w odpowiedzi nowy `{ user, accessToken }`. Ten sam endpoint **odtwarza
   sesję po odświeżeniu strony** (front traci access z pamięci, ale przeglądarka ma ciasteczko).
3. **`/logout`** — unieważnia refresh w bazie (`revoked = 1`) i czyści ciasteczko (idempotentny).

### Rotacja = bezpieczeństwo

Każde `/refresh` unieważnia poprzedni refresh token. Użycie **starego** tokenu po rotacji
(np. skradzionego) → `401 sessionExpired`. Wszystkie logowania i wylogowania trafiają do `audit_log`
(akcje `login` / `logout`).

## Logi (winston)

Dziennik techniczny serwera — **nie** `console.log`. Pliki w `logs/` w trzech podfolderach
(`access`, `error`, `combined`), **jeden plik na dobę**, retencja **14 dni** (najstarszy
kasowany automatycznie). Sterowane `LOG_DIR` w `.env`. To co innego niż `audit_log` w bazie
(ślad biznesowy).

## Zmienne środowiskowe (`.env`)

| Zmienna | Domyślnie | Opis |
|---|---|---|
| `NODE_ENV` | `development` | tryb pracy |
| `PORT` | `4000` | port serwera |
| `MYSQL_HOST` / `MYSQL_PORT` | `localhost` / `3306` | adres bazy |
| `MYSQL_USER` / `MYSQL_PASSWORD` | — | dane logowania do MySQL |
| `MYSQL_DATABASE` | `prosto_z_pola_dev` | nazwa bazy |
| `LOG_DIR` | `logs` | katalog na pliki logów |
| `BCRYPT_ROUNDS` | `12` | koszt hashowania haseł |
| `JWT_ACCESS_SECRET` | — (**wymagane**) | sekret podpisu access tokenu — długi, losowy; na prod zmień! |
| `JWT_ACCESS_TTL` | `15m` | ważność access tokenu (format `jsonwebtoken`, np. `15m`, `1h`) |
| `REFRESH_TTL_DAYS` | `7` | ważność refresh tokenu (ciasteczka) w dniach |
| `COOKIE_SECURE` | `false` | ciasteczko refresh tylko po HTTPS (prod: `true`) |
| `CORS_ORIGINS` | `APP_URL` | dozwolone originy frontu dla CORS (po przecinku) |
| `APP_URL` | `http://localhost:5173` | adres frontu — baza linku weryfikacyjnego + domyślny CORS |
| `SMTP_*` / `MAIL_FROM` | — | poczta wychodząca (lokalnie Mailpit, prod Mailgun) |
| `EMAIL_VERIFY_TTL_HOURS` | `24` | ważność linku weryfikacyjnego |

---

## Baza danych

MySQL 8, `utf8mb4_unicode_ci` (pełne polskie znaki). **Nazwy tabel/kolumn po angielsku**,
treść danych po polsku. 8 tabel. Schemat źródłowy: `db/schema.sql`.

```
users ──< offers ──< photos
  │         └──< reservations >── users (customer)
  │
  ├──< reviews (farmer_id / author_id → users)
  ├──< refresh_tokens
  └──< audit_log (luźne powiązanie: entity_type + entity_id)
```

### `users` — konta (rolnik / klient / admin)

| Kolumna | Typ | Opis |
|---|---|---|
| `id` | BIGINT, PK | identyfikator |
| `email` | VARCHAR(255), UNIQUE | login; duplikat → `409` przy rejestracji |
| `password_hash` | VARCHAR(255) | hash bcrypt — **nigdy** jawne hasło |
| `role` | ENUM(`farmer`,`customer`,`admin`) | rola; rejestracją tylko farmer/customer |
| `display_name` | VARCHAR(80) | publiczny nick (RODO: bez imienia/nazwiska) |
| `farm_name` | VARCHAR(160), NULL | nazwa gospodarstwa — tylko rolnik |
| `verified` | TINYINT(1) | rezerwa: ręczna flaga admina (brak weryfikacji NIP w MVP) |
| `thumbs_up` / `thumbs_down` | INT | liczniki reputacji (denormalizacja z `reviews`) |
| `created_at` / `updated_at` | TIMESTAMP | znaczniki czasu |

### `categories` — kategorie produktów (słownik)

| Kolumna | Typ | Opis |
|---|---|---|
| `id` | INT, PK | identyfikator |
| `name` | VARCHAR(80) | nazwa po polsku (np. „Owoce”) |
| `slug` | VARCHAR(80), UNIQUE | identyfikator URL (np. `owoce`) |
| `icon` | VARCHAR(16), NULL | emoji (np. 🍎) |
| `sort_order` | SMALLINT | kolejność wyświetlania |

> Seed w `schema.sql`: Owoce, Warzywa, Ziemniaki i okopowe, Zboża, Jaja i nabiał,
> Miód i przetwory, Inne.

### `offers` — ogłoszenia (oferta sprzedaży)

| Kolumna | Typ | Opis |
|---|---|---|
| `id` | BIGINT, PK | identyfikator |
| `seller_id` | BIGINT, FK→users | rolnik wystawiający (kasowanie konta → kasuje oferty) |
| `category_id` | INT, FK→categories | kategoria (RESTRICT — nie skasujesz używanej) |
| `title` | VARCHAR(160) | tytuł |
| `description` | TEXT, NULL | opis |
| `variety` | VARCHAR(120), NULL | odmiana (np. „Champion”) |
| `unit` | ENUM(`kg`,`crate`,`sack_15kg`,`piece`) | jednostka ceny/ilości |
| `pickup_crate` | TINYINT(1) | odbiór „w skrzynkach” |
| `price_crate` | DECIMAL(10,2), NULL | cena dla odbioru w skrzynkach |
| `pickup_self_harvest` | TINYINT(1) | odbiór „zbierasz sam z pola” |
| `price_self_harvest` | DECIMAL(10,2), NULL | cena dla samodzielnego zbioru |
| `quantity_available` | DECIMAL(12,2), NULL | dostępna ilość (w `unit`) |
| `min_purchase` | DECIMAL(12,2), NULL | minimum zakupu |
| `pesticide_free` | TINYINT(1) | bez oprysków |
| `status` | ENUM(`draft`,`scheduled`,`active`,`archived`,`finished`) | cykl życia oferty |
| `publish_at` | DATETIME, NULL | zaplanowana auto-publikacja (node-cron) |
| `published_at` | DATETIME, NULL | faktyczny moment publikacji |
| `archived_at` | DATETIME, NULL | moment archiwizacji (przywracalne) |
| `address` / `directions` | VARCHAR(255), NULL | adres pola + wskazówki dojazdu |
| `lat` / `lng` | DECIMAL(9,6), NULL | pinezka na mapie |
| `created_at` / `updated_at` | TIMESTAMP | znaczniki czasu |

### `photos` — zdjęcia oferty

| Kolumna | Typ | Opis |
|---|---|---|
| `id` | BIGINT, PK | identyfikator |
| `offer_id` | BIGINT, FK→offers | oferta (kasowanie oferty → kasuje zdjęcia) |
| `url` | VARCHAR(500) | adres pliku |
| `sort_order` | SMALLINT | kolejność |
| `created_at` | TIMESTAMP | znacznik czasu |

### `reservations` — luźne rezerwacje (potwierdzane QR)

| Kolumna | Typ | Opis |
|---|---|---|
| `id` | BIGINT, PK | identyfikator |
| `offer_id` | BIGINT, FK→offers | rezerwowana oferta |
| `customer_id` | BIGINT, FK→users | klient (rola customer) |
| `quantity` | DECIMAL(12,2), NULL | ilość (w jednostce oferty) |
| `pickup_method` | ENUM(`crate`,`self_harvest`) | sposób odbioru |
| `message` | VARCHAR(500), NULL | notatka klienta |
| `code` | CHAR(12), UNIQUE | ładunek kodu QR |
| `status` | ENUM(`pending`,`confirmed`,`rejected`,`cancelled`,`fulfilled`) | stan rezerwacji |
| `created_at` / `updated_at` | TIMESTAMP | znaczniki czasu |

> Aplikacja nie obsługuje sprzedaży — rezerwacja tylko „odkłada” towar. Klient pokazuje
> kod QR, rolnik skanuje → `fulfilled`.

### `reviews` — reputacja społecznościowa (kciuk góra/dół)

| Kolumna | Typ | Opis |
|---|---|---|
| `id` | BIGINT, PK | identyfikator |
| `farmer_id` | BIGINT, FK→users | oceniany rolnik |
| `author_id` | BIGINT, FK→users | oceniający (wymaga konta) |
| `rating` | ENUM(`up`,`down`) | ocena |
| `comment` | VARCHAR(500), NULL | opcjonalny komentarz |
| `created_at` / `updated_at` | TIMESTAMP | znaczniki czasu |

> `UNIQUE(author_id, farmer_id)` + `CHECK(author_id <> farmer_id)`: jedna (edytowalna)
> ocena na parę, nie można oceniać siebie.

### `refresh_tokens` — tokeny odświeżające (JWT)

| Kolumna | Typ | Opis |
|---|---|---|
| `id` | BIGINT, PK | identyfikator |
| `user_id` | BIGINT, FK→users | właściciel tokenu |
| `token_hash` | VARCHAR(255), UNIQUE | **hash** tokenu (nie surowy token) |
| `expires_at` | DATETIME | wygaśnięcie |
| `revoked` | TINYINT(1) | unieważniony |
| `ip` / `user_agent` | VARCHAR | skąd wydano |
| `created_at` | TIMESTAMP | znacznik czasu |

> Access token żyje w pamięci frontu; w ciasteczku i w bazie jest tylko refresh
> (w bazie jako **hash**). Szczegóły flow: sekcja „Logowanie i sesje (JWT)” wyżej.
> Każde `/refresh` rotuje token (stary → `revoked = 1`, nowy wpis).

### `audit_log` — ślad zdarzeń (kto, co, kiedy)

| Kolumna | Typ | Opis |
|---|---|---|
| `id` | BIGINT, PK | identyfikator |
| `user_id` | BIGINT, FK→users, ON DELETE SET NULL | kto wykonał (przeżywa usunięcie konta) |
| `user_email` | VARCHAR(255), NULL | e‑mail zachowany po usunięciu konta |
| `action` | ENUM(`create`,`update`,`archive`,`restore`,`publish`,`hard_delete`,`login`,`logout`,`register`,`email_verify_sent`,`email_verified`,`email_verify_resent`) | rodzaj zdarzenia |
| `entity_type` | VARCHAR(40) | typ obiektu (`user`,`offer`,`photo`…) |
| `entity_id` | BIGINT, NULL | id obiektu (luźne powiązanie, bez FK) |
| `data_before` / `data_after` | JSON, NULL | migawki danych przed/po |
| `ip` / `user_agent` | VARCHAR | kontekst żądania |
| `created_at` | TIMESTAMP | znacznik czasu |

> Uniwersalny dla wszystkich encji. Celowo **bez** kaskadowego FK do obiektu — wpis ma
> przeżyć twarde usunięcie rekordu. Zapis przez `writeAudit()` (`src/lib/audit.ts`).
