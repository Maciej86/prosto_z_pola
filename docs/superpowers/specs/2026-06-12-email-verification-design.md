# Weryfikacja adresu e-mail przy rejestracji — projekt

**Data:** 2026-06-12
**Projekt:** Prosto z Pola (backend)
**Status:** zaakceptowany, gotowy do planu implementacji

## Cel

Przy rejestracji konta (rolnik/klient) system wysyła e-mail z linkiem potwierdzającym
prawdziwość adresu (ochrona przed botami). Konto jest „niezweryfikowane" do czasu kliknięcia
linku. Lokalnie maile łapie Mailpit (bez zewnętrznej usługi), na produkcji wysyła je Mailgun —
zmienia się tylko konfiguracja SMTP w `.env`, nie kod.

## Decyzje produktowe (ustalone)

- **Blokada logowania:** niezweryfikowany użytkownik **nie może się zalogować**, dopóki nie
  kliknie linku. To najtwardsza ochrona przed botami i wymusza solidny flow „wyślij ponownie".
- **Ważność linku:** 24 godziny. Po wygaśnięciu — „wyślij ponownie".
- **Cel linku:** link prowadzi do **strony frontu** (`/verify?token=...`), która pokazuje
  „Trwa weryfikacja…", woła API, a po wyniku pokazuje sukces/błąd i przy sukcesie przerzuca
  na logowanie. Decyzję podejmuje front; backend udostępnia JSON API.

## Zakres TERAZ (ten spec — backend, w pełni testowalny przez Mailpit)

Nodemailer + Mailpit, tabela na tokeny, generowanie i wysyłka maila przy rejestracji, endpoint
weryfikujący, endpoint „wyślij ponownie", oraz przygotowanie pod blokadę logowania.

## Poza zakresem (świadomie, na później)

- Strona React `/verify` (UX: komunikat → sukces/błąd → redirect na logowanie) — przy budowie frontu.
- Endpoint logowania + faktyczne egzekwowanie blokady (patrz „Kontrakt logowania" niżej).
- Auto-czyszczenie wygasłych tokenów (node-cron) — na razie wygasłe po prostu nie przechodzą walidacji.

---

## 1. Lokalny SMTP — Mailpit przez Docker

`docker-compose.yml` z usługą Mailpit:
- **SMTP: port 1030** (zamiast domyślnego 1025 — żeby nie kolidować z drugą aplikacją autora).
- **Web UI: port 8030** (zamiast domyślnego 8025 — 8025 zajęte przez inną aplikację).

Użycie: `docker compose up -d`, panel na `localhost:8030`. Na produkcji nie ruszane — podmiana
zmiennych SMTP w `.env` na dane Mailguna.

## 2. Biblioteka do wysyłki — Nodemailer

- Nowa zależność: `nodemailer` (+ `@types/nodemailer` dev).
- `src/lib/mailer.ts` — buduje transport z `.env`, wystawia `sendMail` (arrow function).
- `src/lib/emails/verify-email.ts` — treść maila weryfikacyjnego (temat + HTML + wersja tekstowa,
  po polsku). Buduje link na bazie `APP_URL` + surowego tokenu.

## 3. Zmienne środowiskowe (`.env` i `.env.example`)

```
SMTP_HOST=localhost
SMTP_PORT=1030
SMTP_USER=                              # lokalnie puste; prod = dane Mailguna
SMTP_PASS=
SMTP_SECURE=false                       # lokalnie false; prod wg dostawcy
MAIL_FROM=Prosto z Pola <no-reply@prostozpola.pl>
APP_URL=http://localhost:5173           # baza do budowy linku /verify (front)
EMAIL_VERIFY_TTL_HOURS=24
```

Rejestracja w `src/config/env.ts`: `SMTP_USER`/`SMTP_PASS` opcjonalne (puste lokalnie), reszta
z sensownymi domyślnymi przez `optional()`. `EMAIL_VERIFY_TTL_HOURS` jako liczba.

## 4. Baza danych

### Nowa tabela `email_verification_tokens`

Osobna tabela (wzorzec jak `refresh_tokens`), bo token jest jednorazowy, ma wygaśnięcie, a przy
„wyślij ponownie" tworzymy nowy i unieważniamy stare.

```sql
CREATE TABLE email_verification_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        NOT NULL,   -- SHA-256 (hex) z surowego tokenu
  expires_at  DATETIME        NOT NULL,
  consumed_at DATETIME        NULL,        -- moment użycia (jednorazowość)
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_evt_token_hash (token_hash),
  KEY idx_evt_user (user_id),
  CONSTRAINT fk_evt_user FOREIGN KEY (user_id)
      REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

### Zmiana w `users`

Dodać kolumnę:
```sql
email_verified_at DATETIME NULL   -- NULL = niezweryfikowany
```
**Nie ruszać** istniejącej kolumny `verified` — to inne pojęcie (zaufanie/reputacja, flaga admina).

### Bezpieczeństwo tokenu

W bazie trzymamy **hash** (SHA-256) tokenu, nie sam token. Surowy token (z `crypto.randomBytes(32)`
→ hex, 64 znaki) trafia wyłącznie do linku w mailu. Wyciek bazy nie daje działających linków —
ten sam wzorzec co przy tokenach resetu hasła.

## 5. Logika i trasy (Express)

### `POST /api/auth/register` (modyfikacja)

Po udanym `create_user` (konto z `email_verified_at = NULL`):
1. wygeneruj surowy token + jego hash,
2. zapisz wiersz w `email_verification_tokens` (`expires_at = NOW() + TTL`),
3. wyślij mail z linkiem.
Komunikat zwrotny: „sprawdź skrzynkę i potwierdź adres" (`api.auth.registerSuccess` — zaktualizować treść).
Wysyłka maila nie powinna wywracać rejestracji — błąd wysyłki logujemy (`logger.error`), a konto
zostaje założone. Endpoint zwraca **sukces** (konto powstało); komunikat zachęca „jeśli mail nie
dotarł, użyj «wyślij ponownie»". Dzięki temu chwilowy problem z SMTP nie blokuje rejestracji, a user
ma drogę odzyskania linku.

### `POST /api/auth/verify` (nowa)

Body `{ token }`:
1. zahashuj token, znajdź wiersz po `token_hash`,
2. odrzuć, jeśli brak / `consumed_at IS NOT NULL` / `expires_at < NOW()`,
3. ustaw `users.email_verified_at = NOW()`, ustaw `consumed_at = NOW()` na tokenie,
4. zwróć kopertę: sukces / `api.auth.verifyInvalid` (brak/użyty) / `api.auth.verifyExpired`.

### `POST /api/auth/resend-verification` (nowa)

Body `{ email }`:
1. znajdź konto; jeśli istnieje i niezweryfikowane — unieważnij poprzednie aktywne tokeny
   (np. ustaw `consumed_at`), utwórz nowy, wyślij mail,
2. **odpowiedź zawsze identyczna** niezależnie od tego, czy e-mail istnieje (ochrona przed
   user enumeration), np. `api.auth.resendSuccess`: „Jeśli konto istnieje, wysłaliśmy nowy link".

## 6. Kontrakt logowania (do spełnienia, gdy powstanie login)

Trasy logowania jeszcze nie ma (`auth_api.ts` ma tylko `/register`). Gdy będzie budowana:
endpoint logowania **musi** odrzucać konta z `email_verified_at IS NULL` osobnym błędem
(`api.auth.emailNotVerified`) i sugerować „wyślij link ponownie". Maszyneria weryfikacji powstaje
teraz i jest testowalna bez logowania.

## 7. Audit log

Dopisać akcje do `audit_log` (przez istniejące `writeAudit`): wysłanie linku przy rejestracji,
udana weryfikacja, ponowne wysłanie. Błąd audytu nie przerywa operacji (wzorzec jak w `create_user`).

## 8. Klucze kopert / i18n (backend)

Nowe/zmienione klucze komunikatów (spójne z istniejącym wzorcem `ok`/`fail`):
- `api.auth.registerSuccess` (zmiana treści — info o mailu),
- `api.auth.verifySuccess`,
- `api.auth.verifyInvalid`,
- `api.auth.verifyExpired`,
- `api.auth.resendSuccess`,
- `api.auth.emailNotVerified` (pod przyszły login).

## 9. Test lokalny (bez frontu)

1. `docker compose up -d` → Mailpit na `localhost:8030`.
2. `POST /api/auth/register` z testowym e-mailem.
3. W Mailpit otwórz maila → skopiuj token z linku.
4. `POST /api/auth/verify` z tokenem → konto zweryfikowane (`email_verified_at` ustawione).
5. Sprawdź przypadki: token wygasły, token użyty drugi raz, `resend-verification`.

## Konwencje (przestrzegać)

- Funkcje strzałkowe (arrow functions) wszędzie.
- Surowy SQL przez `mysql2` z parametrami nazwanymi (`:param`), jak w `create_user`.
- Wzorzec koperty `ok`/`fail` z `src/lib/response.ts`.
- Logowanie przez `src/lib/logger.ts`; audyt przez `src/lib/audit.ts`.
- Komentarze i komunikaty po polsku.
