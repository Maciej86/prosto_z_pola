# Plan MVP — Prosto z Pola

> Żywy dokument roboczy. Spisujemy tu sekwencję prac nad rdzeniem aplikacji
> i uzupełniamy szczegółami w miarę projektowania kolejnych kroków.
> Status każdego kroku: ⬜ do zrobienia · 🟡 w trakcie · ✅ gotowe

## Sekwencja (kolejność prac)

1. 🟡 **Rejestracja konta** — założenie konta (rolnik / klient). _Widok + backend (`POST /api/auth/register`) gotowe; zostało spięcie frontu z API (hook `useAuth`)._
2. 🟡 **Logowanie** — sesja użytkownika (JWT access + refresh). _Układ (widok) gotowy, logika do zrobienia._
3. ⬜ **Dodawanie produktów (ofert)** — chroniony ekran, tylko zalogowany rolnik.
4. ⬜ **Wyświetlanie ofert** — publiczna lista ofert (bez konta).
5. ⬜ **Wyświetlanie pojedynczej oferty** — strona szczegółów oferty.

---

## Stan repo na start (12.06.2026)

**Backend** (`backend/`)
- Działa tylko endpoint `GET /health` (sprawdza serwer + bazę).
- Brak tras: rejestracji, logowania, ofert.
- Brak bibliotek do auth — do dodania: `jsonwebtoken`, `bcrypt` lub `argon2`.
- Schema bazy gotowa: 8 tabel (`users`, `categories`, `offers`, `photos`,
  `reservations`, `reviews`, `refresh_tokens`, `audit_log`).

**Frontend** (`frontend/`)
- Zaślepki stron: `LoginPage`, `OffersPage`, `OfferPage`, `AddOfferPage`.
- Hook `useOffers`, klient API (`api/client.ts`, `api/offers.ts`), routing.

**theme/**
- Gotowe szablony HTML/CSS dla każdego ekranu (logowanie, oferty, oferta,
  dodaj-ofertę, oferty-mapa) — baza estetyczna pod komponenty React.

---

## Konwencje frontu

- **Komponenty UI** — budujemy z [Mantine](https://mantine.dev/) (`@mantine/core`,
  hooki `@mantine/hooks` itd.). Nie piszemy własnych odpowiedników tego, co Mantine
  już daje (formularze, inputy, przyciski, modale, powiadomienia). Szablony z `theme/`
  służą jako wzorzec wyglądu — przekładamy je na komponenty Mantine, a nie na surowy HTML.
- **Tłumaczenia (i18n)** — `i18next` + `react-i18next`. **Każdy nowo powstały moduł
  musi posiadać tłumaczenia** — żadnych tekstów na sztywno w JSX. Tłumaczenia są
  scentralizowane w `src/core/locale/locale.ts` (jeden wspólny słownik), rejestrowane
  w `src/core/i18n/index.ts`. Na razie tylko polski, bez przełącznika języków.
  - **Każdy moduł ma swój KLUCZ GŁÓWNY** na najwyższym poziomie słownika — wszystkie
    teksty modułu siedzą pod nim. Np. moduł Login → `login.*`
    (`login.signIn.title`, `login.fields.email.label`, `login.visual.headline`).
    Kolejne moduły dokładają własny klucz główny obok (`offers.*`, `profile.*`).
  - Teksty z markupem (linki, `<em>`, `<br>`) renderujemy przez
    `<Trans components={{ ... }} />`. **Nie** używaj nazw znaczników będących pustymi
    elementami HTML (`link`, `br`, `img`…) — użyj własnych (`lnk`, `terms`).
- **Ikonki** — wszystkie bierzemy z [Lucide](https://lucide.dev/icons/) (paczka `lucide-react`,
  zainstalowana). Importujemy pojedyncze ikony, np. `import { Sprout } from 'lucide-react'`.

## Konwencje backendu

- **Format odpowiedzi API — koperta `{ message, error, data }` (OBOWIĄZEK).**
  KAŻDA odpowiedź (sukces i błąd) ma ten sam kształt (kolejność jak we wzorcu `register/backend-app`):
  - `message` — **KLUCZ TŁUMACZENIA**, nigdy gotowy polski tekst (np. `api.auth.emailTaken`).
    Front tłumaczy go przez i18n (sekcja `api.*` w `frontend/src/core/locale/locale.ts`),
  - `error` — `boolean` (czy to błąd),
  - `data` — ładunek (obiekt/tablica) albo `null`. Błędy walidacji per pole lądują
    w `data.fields = [{ path, message }]`, gdzie `message` też jest kluczem.

  Po stronie kodu: helpery `ok(messageKey, data)` / `fail(messageKey, data)` (`src/lib/response.ts`).
  Komunikaty w schematach ZOD i błędach (`HttpError`) podajemy **jako klucze**, nie teksty.
  Każdy nowy klucz dopisz po stronie frontu w słowniku (`api.*`).
  - **Puste `message` → front NIE pokazuje powiadomienia (Notifications).** Czyli endpoint,
    który nie potrzebuje komunikatu dla użytkownika, może zwrócić `message: ""` — wtedy front
    przetworzy odpowiedź bez wyświetlania „okienka".
- **Walidacja — ZOD.** Każdy endpoint przyjmujący dane waliduje je schematem ZOD
  w middleware `validateBody` (`src/middleware/validate.ts`). Schemat to jedno źródło
  prawdy: sprawdzanie w runtime + typ TS (`z.infer`). Złe dane → `400` z listą problemów.
- **Logi — winston.** Logger w `src/lib/logger.ts`. Pliki w `logs/` w podfolderach
  **`access/` · `error/` · `combined/`**, jeden plik na dobę, retencja **14 dni**
  (`winston-daily-rotate-file`). NIE używamy `console.log` — logujemy przez `logger`.
- **Audit log (baza).** Zdarzenia biznesowe (rejestracja, logowanie, zmiany ofert…)
  zapisujemy do tabeli `audit_log` przez `writeAudit` (`src/lib/audit.ts`). Błąd audytu
  nie przerywa głównej operacji (tylko log do winstona).
- **Struktura — płaski układ `routes/` + `query/`** (wzór: `register/backend-app`):
  - `src/routes/<feature>_api.ts` — router; handler waliduje (ZOD inline), hashuje,
    woła funkcję z `query/`, odsyła kopertę. Eksport nazwany, montowany w `server.ts`.
  - `src/query/<feature>/<akcja>.ts` — jeden plik = jedno zapytanie; robi SQL i **sam
    zwraca kopertę** (`ok()`/`fail()`). Schematy ZOD w `src/config/schemas.ts`.
  - Bez warstw service/controller/repository i bez centralnego error handlera — query
    łapie własne błędy i zwraca kopertę; w `server.ts` jest tylko backstop 500.
- **Hasła** — bcrypt (koszt z `BCRYPT_ROUNDS`, domyślnie 12). Nigdy nie trzymamy jawnych haseł.

## Dokumentacja — README na każdym poziomie (OBOWIĄZEK)

Repo utrzymuje README na trzech poziomach; **aktualizuj je na bieżąco**, gdy zmienia się
struktura folderów, schemat bazy albo konwencje:

- **`README.md`** (root) — ogólny opis, stack, szybki start, wskaźniki do README warstw.
- **`frontend/README.md`** — stan folderów frontu + skrót konwencji.
- **`backend/README.md`** — stan folderów backendu **oraz pełny opis bazy danych**:
  każda tabela (do czego służy) i jej kolumny. Źródłem prawdy schematu jest
  `backend/db/schema.sql` — po każdej zmianie schematu zaktualizuj opis w README.

Zasada: zmieniasz strukturę katalogów lub `schema.sql` → w tym samym kroku poprawiasz
właściwy README.

---

## Szczegóły kroków

> Uzupełniamy w trakcie. Każdy krok przed wdrożeniem przejdzie przez
> brainstorming → spec → plan.

> **Katalog `frontend/src/pages/Login/`** skupia ekrany auth:
> - `AuthLayout.tsx` — wspólna rama split-screen (lewy panel wizualny + slot na formularz), wg `theme/logowanie.html`.
> - `Auth.module.css` — style panelu (gradient, bloby, tekstura) — rzeczy spoza Mantine.
> - `RoleSwitch.tsx` — wspólny przełącznik Rolnik/Klient (Mantine `SegmentedControl` + ikony Lucide).
> - `LoginPage.tsx`, `RegisterPage.tsx` — widoki; trasy `/logowanie`, `/rejestracja`.

### 1. Rejestracja konta
- ✅ Układ (widok) — `RegisterPage.tsx`. Pola wg RODO: nick (`display_name`) + dla rolnika
  `farm_name` (pojawia się warunkowo), e‑mail, hasło, zgoda na regulamin.
- ✅ Endpoint backendu `POST /api/auth/register` — walidacja ZOD → hash bcrypt (12 rund) →
  `INSERT` do `users` → wpis do `audit_log` (`register`). Zwraca usera bez hasła.
  Duplikat e‑maila → `409`, złe dane → `400` (lista błędów per pole). Bez JWT (logowanie osobno).
- ✅ Walidacja formularza (front) — `@mantine/form` w hooku `useRegisterForm`: pole „powtórz
  hasło" (tylko front), zgodność haseł, siła hasła.
- **Reguła hasła (spójna front ↔ back):** min 8 znaków, ≥1 cyfra, ≥1 znak specjalny.
  Zmieniasz ją → popraw OBA miejsca: `backend/.../auth.schema.ts` i `frontend/.../useRegisterForm.ts`.
- ⬜ Logika wysyłki (hook `useAuth`: request do API, obsługa 400/409, przekierowanie na logowanie).

### 2. Logowanie
- ✅ Układ (widok) — `LoginPage.tsx`. E‑mail, hasło, „zapamiętaj mnie", przełącznik roli.
- ⬜ Logika logowania (hook `useAuth`, przechowanie access tokenu w pamięci).
- ⬜ Endpoint backendu `POST /auth/login` (weryfikacja hasła, JWT access + refresh).

### 3. Dodawanie produktów (ofert)
_(do uzupełnienia)_

### 4. Wyświetlanie ofert
_(do uzupełnienia)_

### 5. Wyświetlanie pojedynczej oferty
_(do uzupełnienia)_

---

## Monetyzacja / abonament (na później)

> Pomysł do zaprojektowania w przyszłości — NIE w MVP. Notujemy, żeby zawczasu
> nie zamknąć sobie drogi w modelu danych.

- **Limit zdjęć na ofertę.** Na start (za darmo) rolnik może dodać **maksymalnie 3
  zdjęcia** do oferty. Większa liczba zdjęć (i ewentualnie inne funkcje premium)
  byłaby dostępna po wykupieniu **abonamentu** — mechanizm płatności i progi planów
  do zaprojektowania później.
- Sam limit 3 zdjęć egzekwujemy już teraz w module zdjęć (Etap 2 ofert); abonament
  dochodzi dopiero później jako sposób na podniesienie tego limitu.

## Otwarte pytania / decyzje
_(notujemy tu rzeczy do rozstrzygnięcia)_
