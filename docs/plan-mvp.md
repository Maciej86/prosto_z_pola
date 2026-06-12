# Plan MVP — Prosto z Pola

> Żywy dokument roboczy. Spisujemy tu sekwencję prac nad rdzeniem aplikacji
> i uzupełniamy szczegółami w miarę projektowania kolejnych kroków.
> Status każdego kroku: ⬜ do zrobienia · 🟡 w trakcie · ✅ gotowe

## Sekwencja (kolejność prac)

1. 🟡 **Rejestracja konta** — założenie konta (rolnik / klient). _Układ (widok) gotowy, logika do zrobienia._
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
- **Ikonki** — wszystkie bierzemy z [Lucide](https://lucide.dev/icons/).
  Paczka **nie jest jeszcze zainstalowana** → przy pierwszym użyciu doinstalować:
  `npm i lucide-react` (w katalogu `frontend/`). Importujemy pojedyncze ikony,
  np. `import { Sprout } from 'lucide-react'`.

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
- ⬜ Logika rejestracji (hook `useAuth`, walidacja, request do API).
- ⬜ Endpoint backendu `POST /auth/register` (hash hasła, zapis do `users`).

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

## Otwarte pytania / decyzje
_(notujemy tu rzeczy do rozstrzygnięcia)_
