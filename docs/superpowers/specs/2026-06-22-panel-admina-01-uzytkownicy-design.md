# Panel administratora — Punkt 1: Użytkownicy (spec szczegółowy)

**Data:** 2026-06-22
**Status:** zatwierdzony; następny krok → plan implementacji (kroki TDD)
**Projekt:** Prosto z Pola
**Spec nadrzędny:** `docs/superpowers/specs/2026-06-22-panel-admina-design.md`
**Plan ogólny:** `docs/superpowers/plans/2026-06-22-panel-admina-plan-ogolny.md`
**Poprzedni moduł (fundament):** `docs/superpowers/specs/2026-06-22-panel-admina-00-fundament-design.md`

---

## 1. Cel

Dać adminowi zarządzanie kontami z panelu `/admin/uzytkownicy`:
- **lista** użytkowników (filtr po roli, wyszukiwarka, paginacja),
- **blokowanie / odblokowanie** konta (przywracalne),
- **usuwanie** konta (przez istniejący, zgodny z RODO mechanizm),
- **nadawanie / odbieranie roli admin**.

## 2. Zasady (z fundamentu, obowiązują tu)

- Admin = konto systemowe (nie wystawia ofert/rezerwacji/wydarzeń/opinii) — pilnują guardy z Punktu 0.
- Konwencje CLAUDE.md: arrow functions; testy w `__test/`; i18n pod `admin.*` (zero tekstów na sztywno);
  modale we wspólnym `forestModalHeaderStyles`; logika w hookach, widok w komponentach; surowy SQL
  przez pulę mysql2 (bez ORM); importy backendu z `.js`; commity ręcznie (autor).
- **Bezpieczniki (twarde, sprawdzane na backendzie):**
  - admin nie może **zablokować / usunąć / zdegradować samego siebie**,
  - nie można **zdegradować / usunąć ostatniego admina** (zawsze ≥1 admin),
  - blokować można tylko konto **nie-admina** (admina najpierw się degraduje),
  - awansować można tylko konto **klienta** (`customer`).

## 3. Mechanika blokady (przywracalna)

### 3.1 Schemat
- Nowa kolumna w `users`: `blocked_at DATETIME NULL` (NULL = aktywne; data = zablokowane).
- Zmiana w `backend/db/schema.sql` **oraz** `ALTER TABLE users ADD COLUMN blocked_at DATETIME NULL AFTER email_verified_at;`
  dla istniejącej bazy dev (bez resetu danych).

### 3.2 Logowanie
- `find_user_for_login` selektuje dodatkowo `blocked_at AS blockedAt`; typ `LoginUser` dostaje `blockedAt: string | null`.
- W `auth_api.ts` (`POST /login`) **po** sprawdzeniu `emailNotVerified` dodajemy:
  `if (user.blockedAt !== null) → res.status(403).json(fail('api.auth.accountBlocked'))`.

### 3.3 Sesje
- Przy blokadzie wołamy `revoke_all_user_sessions(conn, targetId)` w transakcji — zablokowany natychmiast
  wylatuje z aktywnych sesji (refresh przestaje działać; access wygasa po swoim krótkim TTL).

### 3.4 Ukrycie treści w katalogu publicznym
Dokładamy **twardy** warunek (nigdy z parametrów frontu) `... .blocked_at IS NULL`:
- `backend/src/query/offers/list_public_offers.ts` — `AND s.blocked_at IS NULL` (alias `s` istnieje),
- `backend/src/query/offers/get_public_offer.ts` — `AND <seller>.blocked_at IS NULL`,
- `backend/src/query/events/list_public_events.ts` — `AND u.blocked_at IS NULL` (alias `u` istnieje),
- `backend/src/query/farmers/get_public_farmer.ts` — `AND u.blocked_at IS NULL`.

### 3.5 Ostrzeżenie na rezerwacjach (zamiast kasowania danych)
Blokada **nie rusza** rezerwacji (pełna odwracalność), ale widok ostrzega, gdy druga strona jest zablokowana:
- zapytania rezerwacji (lista klienta, lista przychodzących rolnika, szczegóły) dokładają flagę
  `counterpartyBlocked: boolean` (join po `users.blocked_at` drugiej strony),
- front renderuje nakładkę/baner: „Użytkownik został zablokowany. Odradzamy odbiór zarezerwowanego produktu."
- Działa symetrycznie: u klienta — gdy zablokowany rolnik; u rolnika — gdy zablokowany klient.

## 4. Rola admin

### 4.1 Awans `customer` → `admin`
- Dozwolony **tylko** dla konta o roli `customer` (inaczej 400 / błąd domenowy).
- W jednej transakcji wykonujemy **pełne wyczyszczenie footprintu klienckiego** (reużycie logiki
  `delete_account`, ale BEZ kasowania konta — konto zostaje, zmienia się rola):
  - rezerwacje użytkownika (jako `customer_id`) — **usuwane**,
  - opinie autorstwa użytkownika — **anonimizowane**: `author_id = NULL`, `comment = NULL`, rating (kciuk)
    zostaje → liczniki `thumbs_up/down` u rolników bez zmian,
  - wiadomości: odłączenie od wątków + wyczyszczenie treści (jak w `delete_account`: `sender_id=NULL`,
    `body=''`; rozmowy bez drugiej strony kasowane, z żyjącą stroną — rozłączane),
  - uczestnictwa w wydarzeniach (`event_attendees` po `user_id`) — **usuwane** (przy zwykłym usunięciu
    konta robi to kaskada FK; przy awansie konto zostaje, więc kasujemy jawnie),
  - na końcu `UPDATE users SET role='admin'` + unieważnienie sesji (`revoke_all_user_sessions`) —
    użytkownik przeloguje się już jako admin i wyląduje w `/admin`.
- Audyt: `promote_to_admin` (entity `user`, entityId = target).

### 4.2 Degradacja `admin` → `customer`
- `UPDATE users SET role='customer'` + `revoke_all_user_sessions`. Audyt: `demote_from_admin`.
- Bezpieczniki: nie siebie; nie ostatniego admina (liczymy `SELECT COUNT(*) FROM users WHERE role='admin'`).

## 5. Usuwanie konta przez admina
- Odwzorowanie istniejącej trasy `DELETE /api/account` (`account_api.ts`):
  1. audyt **przed** usunięciem (sprawca = admin, action `account_delete`, entity `user`, entityId = target),
  2. `delete_account(targetId)` (kaskady FK + anonimizacja, jak przy samodzielnym usunięciu),
  3. `fs.rm(path.join(env.uploadDir, String(targetId)), { recursive: true, force: true })` — sprzątanie plików.
- Bezpieczniki: nie siebie; nie ostatniego admina.

## 6. Backend — API i warstwa zapytań

### 6.1 Audyt
- `backend/db/schema.sql` — rozszerzyć ENUM `audit_log.action` o: `'block_user'`, `'unblock_user'`,
  `'promote_to_admin'`, `'demote_from_admin'`. Dla bazy dev: `ALTER TABLE audit_log MODIFY COLUMN action ENUM(...)`
  z pełną, rozszerzoną listą.
- `backend/src/lib/audit.ts` — dodać te 4 wartości do typu `AuditAction`.

### 6.2 Trasy (router `admin_api.ts`, wszystkie `...adminOnly` = `[requireAuth, requireAdmin]`)
- `GET /api/admin/users` — lista; query params: `cursor`, `limit`, `role` (`all|farmer|customer|admin`), `q` (szukajka po nick/e-mail). Paginacja kursorowa (wzór `lib/cursor.ts`, sort: `created_at DESC, id DESC`).
- `POST /api/admin/users/:id/block`
- `POST /api/admin/users/:id/unblock`
- `POST /api/admin/users/:id/promote`
- `POST /api/admin/users/:id/demote`
- `DELETE /api/admin/users/:id`

Każda trasa: walidacja `id` (dodatnia liczba), wywołanie funkcji domenowej zwracającej kopertę
`{ error?, data? }`, mapowanie na 400/200, log błędu + 500 w catch (wzór z istniejących routerów).

### 6.3 Bezpieczniki — wspólna, testowalna logika
Reguły self / ostatni-admin / „awans tylko klienta" / „blokada tylko nie-admina" wydzielić do **czystych
funkcji walidujących** (np. `backend/src/query/admin/guards.ts` lub inline w funkcjach domenowych jako
sprawdzenia zwracające kod błędu), tak by dało się je przetestować jednostkowo bez bazy. Sprawca (`req.user!.id`)
przekazywany do funkcji domenowych, żeby odrzucić akcję na samym sobie.

### 6.4 Nowe pliki `backend/src/query/admin/`
- `list_users.ts` — paginowana lista (`AdminUserRow` + `Page`), filtr roli + szukajka (`WHERE` z LIKE po
  `display_name`/`email`; warunki budowane bezpiecznie przez named placeholders).
- `block_user.ts`, `unblock_user.ts` — set/clear `blocked_at` (+ revoke sesji przy block), w transakcji, z bezpiecznikami.
- `promote_user.ts` — czyszczenie footprintu + zmiana roli (transakcja), z bezpiecznikami.
- `demote_user.ts` — zmiana roli + revoke sesji (transakcja), z bezpiecznikami.
- Usuwanie konta przez admina realizuje trasa (reużycie `delete_account` + `fs.rm`), bez nowego pliku query
  poza ewentualnym helperem liczącym adminów.

## 7. Frontend

- **Aktywacja zakładki:** w `frontend/src/pages/Admin/nav.ts` pozycja „Użytkownicy" przestaje być `soon`
  (`/admin/uzytkownicy`); w `frontend/src/core/router.tsx` w gałęzi `/admin` dziecko
  `{ path: 'uzytkownicy', element: <AdminUsersPage /> }`.
- **Pliki `frontend/src/pages/Admin/users/`:**
  - `AdminUsersPage.tsx` — widok (filtr roli, pole szukajki, lista, „Pokaż więcej", akcje per wiersz),
  - `useAdminUsers.ts` — logika: lista przez `usePaginatedList`, stan filtra/szukajki, akcje (block/unblock/
    promote/demote/delete) + odświeżenie po akcji,
  - komponent wiersza/karty użytkownika: nick, e-mail, rola, status (aktywny/zablokowany), reputacja
    (kciuki), data rejestracji; przyciski akcji zależne od roli/statusu (np. „Odblokuj" zamiast „Zablokuj").
- **Potwierdzenia:** każda akcja destrukcyjna (blokada, usunięcie, zmiana roli) → **modal potwierdzenia**
  we wspólnym `forestModalHeaderStyles`.
- **Klient API:** `frontend/src/api/admin.ts` (`listUsers`, `blockUser`, `unblockUser`, `promoteUser`,
  `demoteUser`, `deleteUser`).
- **Typy:** `AdminUser` w `frontend/src/types/models.ts` (`id, email, role, displayName, farmName,
  avatarUrl, emailVerifiedAt, blockedAt, createdAt, thumbsUp, thumbsDown`).
- **Nakładka „zablokowany" na rezerwacjach:** w widokach rezerwacji (panel `/konto`) render ostrzeżenia,
  gdy `counterpartyBlocked` (flaga z sekcji 3.5). i18n pod istniejącym kluczem rezerwacji.
- **i18n:** nowy podklucz `admin.users.*` (tytuł, filtry, kolumny, akcje, teksty modali potwierdzeń,
  komunikaty wyniku) + `api.auth.accountBlocked` (komunikat logowania).

## 8. Testy

**Backend (jednostkowe):**
- Bezpieczniki (czyste funkcje): odrzucenie akcji na samym sobie; odmowa degradacji/usunięcia ostatniego
  admina; awans dozwolony tylko dla `customer`; blokada tylko dla nie-admina.
- `AuditAction` zawiera 4 nowe akcje (test typu/listy, jeśli stosowany wzór).

**Frontend:**
- `useAdminUsers`: po akcji (np. block) lista odzwierciedla zmianę; filtr roli/szukajka wpływają na zapytanie.
- Render nakładki „użytkownik zablokowany" na rezerwacji, gdy `counterpartyBlocked === true`, i jej brak, gdy `false`.

## 9. Pliki (mapa zmian)

**Backend**
- `backend/db/schema.sql` — kolumna `users.blocked_at`; rozszerzenie ENUM `audit_log.action`.
- migracje dev (ALTER) — opisane w sekcjach 3.1 i 6.1 (do uruchomienia ręcznie przez autora na bazie dev).
- `backend/src/query/auth/find_user_for_login.ts` — select `blocked_at`; typ `LoginUser`.
- `backend/src/routes/auth_api.ts` — warunek blokady przy logowaniu.
- `backend/src/query/offers/list_public_offers.ts`, `get_public_offer.ts` — filtr `blocked_at IS NULL`.
- `backend/src/query/events/list_public_events.ts` — filtr `blocked_at IS NULL`.
- `backend/src/query/farmers/get_public_farmer.ts` — filtr `blocked_at IS NULL`.
- zapytania rezerwacji (lista klienta / przychodzące rolnika / szczegóły) — flaga `counterpartyBlocked`.
- `backend/src/lib/audit.ts` — nowe akcje.
- `backend/src/routes/admin_api.ts` — nowe trasy users.
- `backend/src/query/admin/` — `list_users.ts`, `block_user.ts`, `unblock_user.ts`, `promote_user.ts`,
  `demote_user.ts`, (opc.) `guards.ts` / helper liczący adminów.
- testy: `backend/src/query/admin/__test/…`.

**Frontend**
- `frontend/src/pages/Admin/nav.ts`, `frontend/src/core/router.tsx` — aktywacja zakładki/trasy.
- `frontend/src/pages/Admin/users/AdminUsersPage.tsx`, `useAdminUsers.ts`, komponent wiersza.
- `frontend/src/api/admin.ts` — klient API.
- `frontend/src/types/models.ts` — `AdminUser`.
- widoki rezerwacji (panel `/konto`) — nakładka `counterpartyBlocked`.
- `frontend/src/core/locale/locale.ts` — `admin.users.*`, `api.auth.accountBlocked`.
- testy: `__test/` przy hooku i komponencie nakładki.

## 10. Poza zakresem (świadomie)
- Moderacja treści (oferty/wydarzenia/opinie) — Punkt 2.
- Wiadomości systemowe — Punkt 3.
- Podgląd audit logu jako ekran — Punkt 4 (tu tylko **zapisujemy** wpisy audytu).
- Statystyki — Punkt 5.
- Szczegółowy ekran „profil użytkownika" w panelu — na razie lista + akcje per wiersz (YAGNI); można dodać później.
- Kaskadowe anulowanie istniejących rezerwacji przy blokadzie (świadomie odrzucone — blokada jest przywracalna; zamiast tego nakładka ostrzegawcza).
