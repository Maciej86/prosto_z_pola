# Logowanie (JWT) + blokada niezweryfikowanych + front weryfikacji e‑mail — projekt

**Data:** 2026-06-12
**Projekt:** Prosto z Pola
**Status:** zaakceptowany, w implementacji

Realizuje punkty z [`../2026-06-12-email-verification-followups.md`](../2026-06-12-email-verification-followups.md):
funkcjonalne #1 (blokada logowania), #2 (strona `/verify`), #3 (przycisk „wyślij ponownie"),
#4 (klucze i18n) oraz bezpieczeństwo #5 (zacieśnienie CORS). Timing side-channel (#6) świadomie
poza zakresem.

## Decyzje

- **Access token = JWT** (`jsonwebtoken`, ~15 min, payload `{ sub: userId, role }`) — front trzyma
  w pamięci (AuthContext).
- **Refresh token = nieprzezroczysty** (`randomBytes(32)` hex) → w bazie tylko SHA‑256 hash
  (`refresh_tokens.token_hash`), w przeglądarce ciasteczko `httpOnly`/`SameSite=Strict`. Walidacja
  przez lookup. Wynika to z istniejącego schematu tabeli (`token_hash` + `revoked` + `ip`/`user_agent`),
  który jest projektem pod serwerowe tokeny, nie bezstanowy JWT.
- **Rotacja:** każdy `/refresh` unieważnia stary refresh (`revoked=1`) i wydaje nowy.
- **Front:** minimalny AuthContext (token w pamięci + cichy `/refresh` przy starcie), BEZ strażników
  tras (brak chronionych stron). `RoleSwitch` znika z logowania (rola wynika z konta).

## Backend

### Zależności i env
- Paczki: `jsonwebtoken` (+ `@types`), `cookie-parser` (+ `@types`).
- Env (+ `.env.example`): `JWT_ACCESS_SECRET` (wymagane), `JWT_ACCESS_TTL` (`15m`),
  `REFRESH_TTL_DAYS` (`7`), `COOKIE_SECURE` (dev `false`/prod `true`),
  `CORS_ORIGINS` (lista origin po przecinku; domyślnie `APP_URL`).

### Pliki lib
- `lib/jwt.ts` — `signAccessToken` / `verifyAccessToken`.
- `lib/tokens.ts` — dodać `createRefreshToken()` (raw+hash).
- `lib/auth-cookie.ts` — `setRefreshCookie` / `clearRefreshCookie`.

### Query
- `find_user_for_login` — zwraca `id, email, role, displayName, farmName, passwordHash, emailVerifiedAt` lub `null`.
- `issue_refresh_token` — INSERT hash + ip/ua + `expires_at = NOW() + REFRESH_TTL_DAYS`.
- `rotate_refresh_token` — transakcja `FOR UPDATE`: walidacja (revoked/expired), `revoked=1` na starym,
  INSERT nowego, zwraca usera; lub envelope błędu.
- `revoke_refresh_token` — `revoked=1` po hashu (logout, idempotentnie).

### Trasy (`auth_api.ts`)
- `POST /api/auth/login` `{ email, password }` — walidacja → user → bcrypt; zły login →
  `api.auth.invalidCredentials` (401); hasło OK ale `email_verified_at IS NULL` →
  `api.auth.emailNotVerified` (403); inaczej access+refresh, ciasteczko, audit `login`,
  `ok('api.auth.loginSuccess', { user, accessToken })`.
- `POST /api/auth/refresh` — z ciasteczka, rotacja, nowe ciasteczko, `{ user, accessToken }`;
  błąd → czyść ciasteczko, 401 `api.auth.sessionExpired`.
- `POST /api/auth/logout` — unieważnij refresh, czyść ciasteczko, audit `logout`, idempotentny.

### CORS
`app.use(cors({ origin: <CORS_ORIGINS>, credentials: true }))` + `cookie-parser`.

## Front

- `api/client.ts` — `credentials: 'include'`.
- `api/auth.ts` — `loginRequest`, `verifyEmailRequest`, `resendVerificationRequest`, `refreshRequest`, `logoutRequest`.
- `core/auth/AuthContext.tsx` + `useAuth` — `{ user, accessToken, status }`, `login`/`logout`, bootstrap przez `/refresh`.
- `main.tsx` — `AuthProvider` wokół routera.
- `LoginPage` + `useLoginForm` — logowanie; blokada `emailNotVerified` → notyfikacja + link na `/verify`; bez `RoleSwitch`.
- `pages/Verify/VerifyPage.tsx` + `useVerifyEmail` — z `?token=` flow weryfikacji (sukces→redirect na logowanie),
  bez tokenu → formularz „wyślij ponownie". Trasa `/verify`.

## i18n (front, `locale.ts`)
- Nowy klucz główny `verify.*`.
- `login.*` — teksty/erory logowania.
- `api.auth.*` — zmiana `registerSuccess` (info o mailu) + `verifySuccess`, `verifyInvalid`,
  `verifyExpired`, `resendSuccess`, `emailNotVerified`, `invalidCredentials`, `loginSuccess`,
  `sessionExpired`, `logoutSuccess`.
- `api.validation.token.required`, `token.max`, `password.required`.

## Baza
Bez migracji — `refresh_tokens`, `email_verified_at`, akcje audytu `login`/`logout` już są w `schema.sql`.

## Poza zakresem
- Strażniki tras / strony chronione (brak takich stron).
- Timing side-channel na `/resend-verification` (punkt #6 follow-upów).
- Auto-czyszczenie wygasłych refresh tokenów (node-cron).
