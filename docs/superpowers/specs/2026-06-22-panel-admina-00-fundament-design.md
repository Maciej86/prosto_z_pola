# Panel administratora — Punkt 0: Fundament (spec szczegółowy)

**Data:** 2026-06-22
**Status:** zatwierdzony; następny krok → plan implementacji (kroki TDD)
**Projekt:** Prosto z Pola
**Spec nadrzędny:** `docs/superpowers/specs/2026-06-22-panel-admina-design.md`
**Plan ogólny:** `docs/superpowers/plans/2026-06-22-panel-admina-plan-ogolny.md`

---

## 1. Cel

Zbudować szkielet panelu administratora i pełny obieg roli `admin` — **bez modułów
funkcjonalnych** (te dochodzą w punktach 1–5). Po tym etapie:
- istnieją strażnicy `requireAdmin` i `forbidAdmin`,
- admin jest odcięty od akcji „klienckich",
- po zalogowaniu admin ląduje w dedykowanym panelu `/admin` z pełną nawigacją
  (aktywny tylko „Przegląd", reszta „wkrótce"),
- całość jest testowalna end-to-end.

## 2. Zasady (z fundamentu, obowiązują tu)

- **Admin = konto systemowe** — nie wystawia ofert, nie rezerwuje, nie organizuje
  wydarzeń, nie ocenia/komentuje, nie dołącza do wydarzeń.
- Konwencje CLAUDE.md: arrow functions; testy w `__test/`; i18n pod `admin.*`;
  logika w hookach, widok w komponentach; surowy SQL przez pulę mysql2; commity ręcznie.

## 3. Stan wyjściowy (co już jest w kodzie)

- `users.role` ENUM zawiera `'admin'`; JWT i typy Express obsługują `'admin'`.
- `requireFarmer` (`backend/src/middleware/require-auth.ts`) już odrzuca admina na
  trasach ofert i wydarzeń (tworzenie/edycja) → tam **nie trzeba** nic dokładać.
- Trasy akcji „klienckich" używają tylko `requireAuth`, więc **dziś admin mógłby**:
  rezerwować, wystawiać opinie, pisać wiadomości, dołączać do wydarzeń.
- `useRole()` na froncie ma już `isAdmin`.
- Po logowaniu front zawsze idzie na `/konto` (`useLoginForm.ts:50`).
- `login()` w `AuthContext` zwraca `void` (ustawia usera przez `setUser`).

## 4. Backend

### 4.1 Nowe strażniki — `backend/src/middleware/require-auth.ts`
Dodać obok `requireFarmer` (ten sam wzorzec, arrow functions):

- **`requireAdmin`** — zakłada wcześniejszy `requireAuth`. `req.user?.role !== 'admin'`
  → `res.status(403).json(fail('api.auth.forbidden'))`; inaczej `next()`.
  Pierwszy realny konsument: Punkt 1; tworzymy go teraz jako bliźniaka `forbidAdmin`.
- **`forbidAdmin`** — zakłada wcześniejszy `requireAuth`. `req.user?.role === 'admin'`
  → `res.status(403).json(fail('api.auth.forbidden'))`; inaczej `next()`.

### 4.2 Zastosowanie `forbidAdmin`
Dołożyć po `requireAuth` na trasach (mutujących) akcji „klienckich":
- rezerwacje — tworzenie rezerwacji (`backend/src/routes/reservations_api.ts`),
- opinie — wystawianie/edycja opinii (`backend/src/routes/reviews_api.ts`),
- wiadomości — wysyłanie wiadomości (`backend/src/routes/messages_api.ts`),
- wydarzenia — dołączanie „Biorę udział" (`backend/src/routes/events_api.ts`, attendees).

Zakres: blokujemy **akcje** (POST/PUT/DELETE) admina, nie odczyt. Dokładne trasy
ustali plan implementacji po przejrzeniu każdego routera.

### 4.3 Minimalny endpoint admina
Nowy router `backend/src/routes/admin_api.ts`, montowany `app.use('/api/admin', adminApi)`
w `backend/src/server.ts`:
- **`GET /api/admin/me`** — guardy `[requireAuth, requireAdmin]`. Zwraca
  `{ id, email, displayName }` zalogowanego admina (źródło: istniejące zapytanie konta
  lub proste `SELECT`). Cel: przetestować łańcuch guardów i pozwolić frontowi potwierdzić
  dostęp serwerowo. Jedyny endpoint admina na tym etapie.

## 5. Frontend

### 5.1 Guard `RequireAdmin` — `frontend/src/core/auth/RequireAdmin.tsx`
Analogicznie do `RequireFarmer`:
- `const { isAdmin } = useRole();`
- `if (!isAdmin) return <Navigate to="/konto" replace />;`
- zakłada owinięcie w `ProtectedRoute` (sesja gotowa, rola znana).

### 5.2 Layout panelu — `frontend/src/pages/Admin/`
- **`AdminLayout.tsx`** — osobny komponent na bazie Mantine `AppShell`, układ skopiowany
  z `AccountLayout` (header: logo + burger na mobile; desktop: `AppShell.Navbar` z lewej;
  mobile: `Drawer` z prawej; `AppShell.Footer` z dolnym paskiem tylko na mobile; `<Outlet/>`).
  Logo linkuje do `/admin`. **Świadomie osobny layout** (nie uogólniamy `AccountLayout`) —
  czysty rozdział konta systemowego od konta użytkownika.
- **`useAdminLayout.ts`** — logika: stan menu (`opened/toggle/close`), `handleLogout`.
- **`AdminNav.tsx`** — wspólna treść nawigacji (navbar + drawer), props jak w `AccountNav`
  (`onNavigate?`, `onLogout`).
- **`AdminBottomBar.tsx`** — dolny pasek skrótów na mobile (kilka kluczowych pozycji).
- **`overview/AdminOverviewPage.tsx`** — strona startowa: powitanie + krótki opis panelu
  (placeholder, bez danych — statystyki to Punkt 5).

### 5.3 Nawigacja — pozycje
Pełna lista docelowych zakładek; aktywny tylko „Przegląd", reszta nieaktywna z plakietką
„wkrótce" (`admin.soon`):
- Przegląd → `/admin` (aktywne),
- Użytkownicy → „wkrótce",
- Moderacja → „wkrótce",
- Wiadomości → „wkrótce",
- Audit log → „wkrótce",
- Statystyki → „wkrótce".

Definicja pozycji w `frontend/src/pages/Admin/nav.ts` (wzór: `Account/nav.ts`), z flagą
`soon?: boolean` na pozycji.

### 5.4 Routing — `frontend/src/core/router.tsx`
Nowa gałąź:
```
{
  path: '/admin',
  element: (<ProtectedRoute><RequireAdmin><AdminLayout/></RequireAdmin></ProtectedRoute>),
  children: [ { index: true, element: <AdminOverviewPage/> } ],
}
```

### 5.5 Przekierowanie po logowaniu — wg roli
- `login()` w `frontend/src/core/auth/AuthContext.tsx` zmienia sygnaturę: zwraca
  zalogowanego `PublicUser` (po `setUser(res.data.user)` → `return res.data.user;`).
  Typ w `frontend/src/core/auth/auth.ts`: `login(email, password): Promise<PublicUser>`.
- `useLoginForm.ts`: `const user = await login(...); navigate(user.role === 'admin' ? '/admin' : '/konto');`

### 5.6 Admin na `/konto` → `/admin`
Admin nie ma czego szukać w panelu rolnika. W gałęzi `/konto` dokładamy zwrot admina
do `/admin` (np. mały guard/komponent `RedirectAdminHome` owijający `AccountLayout`, lub
warunek w `AccountLayout`): `if (isAdmin) return <Navigate to="/admin" replace />;`.
Dzięki temu istnieje dokładnie jeden „dom" dla każdej roli.

## 6. i18n — `frontend/src/core/locale/locale.ts`
Nowy klucz główny `admin.*`:
- `admin.nav.{overview,users,moderation,messages,audit,stats}` — etykiety zakładek,
- `admin.soon` — „Wkrótce",
- `admin.overview.{title,lead}` — powitanie na stronie startowej,
- `admin.logout` — „Wyloguj się".
Zero tekstów na sztywno w JSX.

## 7. Bootstrap pierwszego admina
Pierwszy admin powstaje ręcznie w bazie (nie z aplikacji). **Pierwszym
administratorem zostaje użytkownik `maciejrosciszewski@gmail.com`:**
```sql
UPDATE users SET role = 'admin' WHERE email = 'maciejrosciszewski@gmail.com';
```
(Konto musi już istnieć w bazie — najpierw rejestracja, potem `UPDATE`.)
Alternatywnie do testów lokalnych można tymczasowo podnieść istniejące konto klienta
(`klient@prostozpola.local`), a po testach przywrócić rolę `customer`.

## 8. Testy (Vitest, w `__test/`)
**Backend** (`backend/src/middleware/__test/` oraz test routera admina):
- `forbidAdmin`: 403 dla roli `admin`; `next()` dla `customer` i `farmer`.
- `requireAdmin`: 403 dla `customer`/`farmer`; `next()` dla `admin`.
- `GET /api/admin/me`: 401 bez tokenu, 403 dla nie-admina, 200 + dane dla admina.

**Frontend** (`frontend/src/.../__test/`):
- `RequireAdmin`: renderuje dzieci dla admina; `Navigate('/konto')` dla nie-admina.
- przekierowanie po logowaniu: admin → `/admin`, klient/rolnik → `/konto`.

## 9. Pliki (mapa zmian)
**Backend**
- Modyfikacja: `backend/src/middleware/require-auth.ts` (dodać `requireAdmin`, `forbidAdmin`).
- Modyfikacja: `reservations_api.ts`, `reviews_api.ts`, `messages_api.ts`, `events_api.ts`
  (dołożyć `forbidAdmin` na akcjach klienckich).
- Utworzenie: `backend/src/routes/admin_api.ts`.
- Modyfikacja: `backend/src/server.ts` (montaż `/api/admin`).
- Testy: `backend/src/middleware/__test/…`, test routera admina.

**Frontend**
- Utworzenie: `frontend/src/core/auth/RequireAdmin.tsx`.
- Utworzenie: `frontend/src/pages/Admin/AdminLayout.tsx`, `useAdminLayout.ts`,
  `AdminNav.tsx`, `AdminBottomBar.tsx`, `nav.ts`, `overview/AdminOverviewPage.tsx`.
- Modyfikacja: `frontend/src/core/router.tsx` (gałąź `/admin`, redirect admina z `/konto`).
- Modyfikacja: `frontend/src/core/auth/AuthContext.tsx` i `auth.ts` (login zwraca `PublicUser`).
- Modyfikacja: `frontend/src/pages/Login/useLoginForm.ts` (redirect wg roli).
- Modyfikacja: `frontend/src/core/locale/locale.ts` (klucz `admin.*`).
- Testy: guard + redirect.

## 10. Poza zakresem (świadomie)
- Realne moduły (Użytkownicy, Moderacja, Wiadomości, Audit, Statystyki) — punkty 1–5.
- Kolumna `users.blocked_at` i mechanika blokady — Punkt 1.
- Jakiekolwiek dane/statystyki na stronie startowej — Punkt 5.
