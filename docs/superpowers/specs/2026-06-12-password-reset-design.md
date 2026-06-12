# Reset hasła („zapomniałem hasła") — projekt

**Data:** 2026-06-12
**Projekt:** Prosto z Pola
**Status:** zaakceptowany, w implementacji

Flow: `/przypomnij-haslo` → podaj e‑mail (zawsze ten sam komunikat) → mail z linkiem →
`/reset-hasla?token=…` → formularz z dwoma polami nowego hasła → hasło zmienione → logowanie.
W dużej mierze lustro weryfikacji e‑maila ([`2026-06-12-email-verification-design.md`](2026-06-12-email-verification-design.md)).

## Decyzje
- **TTL linku:** 24 h (konfigurowalne `PASSWORD_RESET_TTL_HOURS`).
- **Po zmianie hasła:** unieważnić WSZYSTKIE refresh tokeny usera (wylogowanie wszystkich urządzeń).
- **Reset = dowód kontroli nad skrzynką:** przy udanym resecie ustaw `email_verified_at=NOW()`, jeśli było `NULL`.
- Odpowiedź `/forgot-password` ZAWSZE identyczna (ochrona przed user enumeration).

## A. Baza — nowa tabela `password_reset_tokens`
Wzorzec jak `email_verification_tokens`:
```sql
CREATE TABLE password_reset_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        NOT NULL,   -- SHA-256 (hex)
  expires_at  DATETIME        NOT NULL,
  consumed_at DATETIME        NULL,
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_prt_token_hash (token_hash),
  KEY idx_prt_user (user_id),
  CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```
Dodać do `db/schema.sql`; istniejącą bazę dev zmigrować ręcznie tym `CREATE TABLE`.

## B. Backend — env, lib, audyt
- `.env` + `.env.example`: `PASSWORD_RESET_TTL_HOURS=24`; env.ts: `emailResetTtlHours` (number).
- `lib/emails/reset-password-email.ts` — `buildResetPasswordEmail({ displayName, resetUrl })`, link `${APP_URL}/reset-hasla?token=…`.
- `AuditAction` + ENUM `audit_log`: `password_reset_requested`, `password_reset`.

## C. Backend — schematy i query
- `forgotPasswordSchema { email }`, `resetPasswordSchema { token, password }` (reguły hasła jak register).
- `find_user_by_email(email)` → `{ id, email, displayName } | null` (bez filtra na verified).
- `issue_password_reset_token({ userId, tokenHash, ttlHours })` — unieważnij stare + wstaw nowy (transakcja).
- `reset_password_with_token(tokenHash, newHash)` — transakcja `FOR UPDATE`:
  waliduj (brak/`consumed`/wygasły → `resetInvalid`/`resetExpired`); ustaw `password_hash`,
  `email_verified_at=NOW()` jeśli `NULL`, `consumed_at=NOW()`, `revoked=1` na WSZYSTKICH refresh
  tokenach usera; zwróć kopertę `resetSuccess`.

## D. Backend — trasy (`auth_api.ts`)
- `POST /api/auth/forgot-password { email }` — user istnieje → token + mail + audyt
  `password_reset_requested`; odpowiedź ZAWSZE `ok('api.auth.forgotPasswordSuccess')`.
- `POST /api/auth/reset-password { token, password }` — hash bcrypt → `reset_password_with_token`
  → audyt `password_reset` → koperta.

## E. Frontend
- `api/auth.ts`: `forgotPasswordRequest(email)`, `resetPasswordRequest(token, password)`.
- `ForgotPasswordPage` + `useForgotPassword` — podaj e‑mail → zawsze komunikat sukcesu (zostań).
- `pages/ResetPassword/ResetPasswordPage.tsx` + `useResetPassword` — czyta `?token=`, dwa pola
  (hasło + powtórz), walidacja (reguły + zgodność); sukces → komunikat + redirect `/logowanie`;
  błąd → komunikat + link `/przypomnij-haslo`.
- Trasa `/reset-hasla` (poza `Layout`, w `AuthLayout`).
- i18n: nowy klucz `resetPassword.*`, uzupełnienie `forgotPassword.*`, `api.auth.forgotPasswordSuccess`
  / `resetSuccess` / `resetInvalid` / `resetExpired`.

## Reuse
`createToken`/`hashToken`, `validationFields`, koperty `ok/fail`, `bcrypt`+`env.bcryptRounds`,
unieważnianie wszystkich tokenów usera (jak logout-all) — wewnątrz transakcji resetu.

## Poza zakresem
- Zmiana hasła przez zalogowanego usera (ustawienia konta `/konto`).
- Rate-limiting żądań resetu.
