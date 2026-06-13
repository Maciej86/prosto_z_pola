# Ustawienia konta — profil, zdjęcie profilowe, bio, hasło, usunięcie konta — Design

> Data: 2026-06-14. Moduł nawigacji panelu rolnika: **Ustawienia** (`/konto/ustawienia`).
> **Reguła repo: Claude NIE commituje.** Autor commituje ręcznie po review.

## Cel

Zalogowany rolnik zarządza swoim kontem w jednym miejscu:
- **edycja profilu** — nick (`display_name`, unikalny), nazwa gospodarstwa (`farm_name`),
  **zdjęcie profilowe (awatar)** oraz **opis „O gospodarstwie" (bio)**,
- **zmiana hasła** (z bieżącym hasłem; wylogowanie pozostałych urządzeń),
- **usunięcie konta** (nieodwracalne, potwierdzane hasłem; RODO — anonimizacja audytu).

**Poza MVP:** zmiana adresu e-mail (wymaga ponownej weryfikacji — osobny krok później).
E-mail pokazujemy tylko do odczytu.

## Zakres i decyzje (zatwierdzone)

- Trzy niezależne akcje pod jedną zakładką, render jako trzy sekcje-karty: **Profil**,
  **Hasło**, **Strefa ryzyka / Usuń konto**.
- Awatar: **upload „od razu"** (jak zdjęcia ofert) — wybór pliku → endpoint przetwarza i
  zwraca URL → formularz trzyma URL i zapisuje go z profilem.
- Bio: **edytor Tiptap** (reużycie `OfferDescriptionEditor` + `sanitizeDescription`), limit
  jak opis oferty (≤5000 znaków po sanityzacji).
- Zmiana hasła: wymaga bieżącego hasła; po zmianie **unieważniamy wszystkie refresh-tokeny
  usera i wydajemy nowy** dla bieżącej sesji (inne urządzenia wylogowane, bieżące zostaje).
- Usunięcie konta: potwierdzane **bieżącym hasłem**; **twarde** (kaskada FK); **kasujemy cały
  katalog `upload/<userId>/`** (wszystkie zdjęcia ofert + awatar); `audit_log` przeżywa z
  **zanonimizowanym e-mailem**.

## Zmiany w schemacie (`db/schema.sql` + dev DB)

Tabela `users`:
```sql
ALTER TABLE users
  ADD COLUMN avatar_url VARCHAR(255) NULL AFTER farm_name,
  ADD COLUMN bio        TEXT         NULL AFTER avatar_url;
```
Enum `audit_log.action` — dopisać wartości:
```
'password_change', 'account_delete'
```
(Edycja profilu używa istniejącego `update` z `entity_type='user'`.)

## Składowanie awatara

- Plik: `upload/<userId>/avatar-<uuid>.webp` (pełny, kwadrat ≤512 px) +
  `avatar-<uuid>_thumb.webp` (≤128 px, do nagłówka). Konwencja miniatury = istniejący
  `thumbUrlOf` (`_thumb` przed rozszerzeniem).
- Kwadrat: `sharp ... .rotate().resize(SIZE, SIZE, { fit: 'cover', position: 'centre' })`,
  WebP q80, strip metadanych (jak przy ofertach). Limit wejścia 10 MB + `limitInputPixels`
  (anty-bomba) — te same co `processOfferPhoto`.
- W `users.avatar_url` trzymamy ścieżkę względną `/upload/<userId>/avatar-<uuid>.webp`.
- **Cron sierot (`cleanup_orphan_photos`) MUSI uwzględnić `users.avatar_url`** (+ jego
  miniaturę) w zbiorze „referenced" — inaczej skasuje używany awatar po 24 h. Dziś cron
  buduje referencje wyłącznie z `photos.url`; dokładamy `SELECT avatar_url FROM users WHERE
  avatar_url IS NOT NULL` i dodajemy `stripUploadPrefix(url)` oraz `stripUploadPrefix(thumbUrlOf(url))`.

## Backend

Nowy router **`account_api.ts`** (`requireAuth`; bez `requireFarmer` — ustawienia dotyczą
konta, nie roli), montowany pod `/api/account`. Warstwa zapytań: `query/users/*`.

### `GET /api/account`
Zwraca dane do formularza zalogowanego usera (`req.user.id`):
`{ email, displayName, farmName, avatarUrl, bio }`.

### `PATCH /api/account/profile`
Body: `{ displayName, farmName, avatarUrl, bio }` (wszystkie pola profilu wysyłane razem).
- Walidacja (zod): `displayName` jak w rejestracji; `farmName` opcjonalny (długość);
  `bio` opcjonalny string (po sanityzacji ≤5000 → inaczej `api.account.bioMax`);
  `avatarUrl` opcjonalny, format `^/upload/\d+/avatar-[0-9a-f-]+\.webp$` lub `null`.
- **Własność awatara:** `avatarUrl` musi zaczynać się od `/upload/<req.user.id>/`
  (`isOwnedPhotoUrl`), inaczej `api.account.photoOwnership`.
- **Unikalność nicku:** normalizacja + sprawdzenie `display_name_normalized` (reużycie
  istniejącej logiki z rejestracji) — kolizja z CUDZYM kontem = `api.account.displayNameTaken`
  (własny nick bez zmian przechodzi).
- `bio` sanityzowane przez `sanitizeDescription`; pusty → `NULL`.
- **Zmiana awatara:** jeśli nowy `avatarUrl` różni się od dotychczasowego — kasujemy stary
  plik (`deletePhotoFiles`) po udanym UPDATE.
- Audyt: `update` / `user`. Zwraca zaktualizowanego `PublicUser` (+ `avatarUrl`).

### `PATCH /api/account/password`
Body: `{ currentPassword, newPassword }`.
- Weryfikacja bieżącego (`bcrypt.compare`) → złe = `api.account.wrongPassword`.
- `newPassword` — reguły siły z rejestracji; hash; UPDATE.
- **Rotacja sesji:** usuwamy WSZYSTKIE refresh-tokeny usera, wydajemy nowy refresh (cookie)
  + nowy access token dla bieżącej sesji. Zwraca `{ accessToken }` (jak login/refresh) —
  front podmienia access w pamięci, inne urządzenia wylogowane przy próbie refresh.
- Audyt: `password_change` / `user`.

### `DELETE /api/account`
Body: `{ currentPassword }`.
- Weryfikacja bieżącego hasła → złe = `api.account.wrongPassword`.
- Kolejność: (1) **anonimizacja** `UPDATE audit_log SET user_email = :anon WHERE user_id = :id`
  (`:anon` = np. `deleted-<id>@anon.local`) — robimy PRZED usunięciem, bo potem `user_id`→NULL;
  (2) `DELETE FROM users WHERE id = :id` (kaskada: oferty → zdjęcia/rezerwacje, opinie,
  refresh/verify/reset tokeny; `audit_log.user_id`→NULL); (3) **`fs.rm(upload/<id>, { recursive,
  force })`** — kasuje wszystkie pliki rolnika (oferty + awatar); (4) czyścimy refresh-cookie.
- Audyt: `account_delete` / `user` (wpis z zanonimizowanym `user_email`, `data_before` = `{id}`).
- Zwraca `ok('api.account.deleted')`.

### `query/users/*`
- `get_account(userId)` — pola profilu.
- `update_profile(userId, input)` — uniqueness nicku, UPDATE, zwrot usera.
- `change_password(userId, currentHashCheck, newHash)` — UPDATE + rotacja tokenów.
- `delete_account(userId)` — anonimizacja audytu + DELETE.
(Hashowanie/normalizacja/weryfikacja w istniejących helperach `lib/*`.)

### Awatar — endpoint uploadu
W `uploads_api.ts` dodajemy `POST /api/uploads/avatar` (pole formularza `avatar`), analogicznie
do `offer-photo`, ale wywołuje `processAvatar(buffer, userId)` (kwadrat). `processAvatar`
dokładamy w `lib/offer-image.ts` obok `processOfferPhoto` (współdzielone limity/strip).

## Frontend

Katalog `Account/settings/`:
- **`SettingsPage`** (widok) — trzy sekcje-karty. Sekcja „Usuń konto" wizualnie oddzielona
  (czerwony akcent), akcja przez modal z polem bieżącego hasła.
- Hooki (logika osobno, wg konwencji): `useAccountSettings` (ładowanie `GET /api/account`,
  stan formularza profilu, zapis), `usePasswordChange`, `useDeleteAccount`.
- **`AvatarUploader`** (nowy, w `components/`) — pojedyncze zdjęcie: podgląd kołowy,
  „zmień/usuń", upload przez `uploadAvatar(file)`; kontrolowany (`value: string | null`,
  `onChange`). Skeleton ładowania jak w podglądzie oferty.
- `api/account.ts`: `getAccount`, `updateProfile`, `changePassword`, `deleteAccount`.
- `api/uploads.ts`: `uploadAvatar` (multipart, zwraca URL).
- **`AuthContext`**: `setUser` (odświeżenie usera po edycji profilu — nick/awatar w nagłówku),
  podmiana access tokenu po zmianie hasła, użycie istniejącego wylogowania po usunięciu konta
  (redirect na stronę publiczną/logowanie). `PublicUser` zyskuje `avatarUrl`.
- **`AccountProfileHeader`**: pokazuje awatar (miniatura) obok nicku/nazwy gospodarstwa;
  fallback = inicjał/ikona, gdy brak awatara.
- i18n pod `account.settings.*` (etykiety pól, przyciski, komunikaty sukcesu/błędu, teksty
  potwierdzenia usunięcia) oraz `api.account.*` / `api.upload.*` (nowe klucze błędów).

## Bezpieczeństwo

- Wszystko za `requireAuth`; operacje zawsze na `req.user.id` (brak dostępu do cudzych danych).
- Hasło wymagane przy zmianie hasła i usunięciu konta.
- Awatar: nazwa pliku generowana (`uuid`, nigdy z inputu); walidacja własności URL prefiksem
  `/upload/<userId>/`; format URL w zod; limit rozmiaru i pikseli (anty-bomba); strip EXIF/GPS.
- Rotacja refresh-tokenów przy zmianie hasła.
- Usunięcie konta: anonimizacja e-maila w audycie; kaskada FK; fizyczne kasowanie katalogu plików.

## Testy

- **Backend (Vitest):** normalizacja/unikalność nicku (kolizja vs własny bez zmian);
  odrzucenie złego `currentPassword`; reguły siły nowego hasła; walidacja formatu/własności
  `avatarUrl`; limit długości `bio`. Helper anonimizacji audytu (mock/integracyjnie).
- **E2E (curl, autor):** `GET/PATCH /api/account` (profil + bio + awatar), zmiana hasła
  (stare przestaje działać na innych sesjach), upload awatara (plik powstaje, kwadrat),
  usunięcie konta (oferty/zdjęcia/awatar znikają, katalog `upload/<id>` skasowany, audyt z
  zanonimizowanym e-mailem).
- **Front:** `tsc`/`eslint`/`build`; weryfikacja w przeglądarce (autor).

## Znane krawędzie / poza zakresem

- Zmiana e-maila (re-weryfikacja) — osobny krok później.
- Porzucone awatary (upload bez zapisu profilu) — sprząta cron (≤24 h), o ile NIE są w
  `users.avatar_url`; dlatego cron uwzględnia `avatar_url` (patrz wyżej).
- Awatar/bio konsumowane publicznie (karta rolnika u klienta) — osobny krok; tu przygotowujemy
  dane i magazyn.
