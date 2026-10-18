# Frontend — Prosto z Pola

SPA: **React + Vite + Mantine + TypeScript**. Domyślnie działa na `http://localhost:5175`.

> Ten plik opisuje **stan folderów** i konwencje frontu. Aktualizuj go przy zmianach
> struktury katalogów lub konwencji.

## Uruchamianie

```bash
npm install
npm run dev        # serwer deweloperski Vite (HMR)
npm run build      # build produkcyjny → dist/
npm run preview    # podgląd buildu
```

> **Uwaga (typy):** root `tsconfig.json` to plik z `references` — `tsc --noEmit` bez
> `-p` nic nie sprawdza. Właściwe sprawdzenie: `npx tsc -p tsconfig.app.json --noEmit`.
> Edytor musi używać TypeScriptu z projektu (`.vscode/settings.json` wymusza wersję
> z `node_modules` — inaczej typy `react-i18next` dają fałszywe błędy).

## Struktura folderów

```
frontend/src/
├── main.tsx              # bootstrap: MantineProvider + RouterProvider + i18n
├── index.css             # globalne style (paleta z theme/)
├── core/                 # konfiguracja frontu (nie funkcje biznesowe)
│   ├── theme.ts          #   motyw Mantine (paleta, fonty)
│   ├── router.tsx        #   routing (react-router)
│   ├── i18n/             #   konfiguracja i18next + typowanie kluczy
│   ├── auth/             #   sesja: AuthProvider (bootstrap przez /refresh), useAuth, useRole, ProtectedRoute
│   │   ├── auth.ts       #     kontekst + hook useAuth + typy
│   │   └── AuthContext.tsx #   <AuthProvider> (access token w pamięci, nie w localStorage)
│   ├── format/           #   formatowanie: odmiana jednostek przez liczebnik (Intl.PluralRules)
│   ├── validation/       #   wspólne reguły walidacji formularzy
│   ├── analytics/        #   track() — nazwane zdarzenia pomiaru (na razie bez narzędzia)
│   └── locale/
│       └── locale.ts     #   JEDEN słownik tłumaczeń (klucz główny na moduł)
├── pages/                # ekrany (widoki tras)
│   ├── Login/            #   moduł auth: logowanie / rejestracja / „przypomnij hasło”
│   ├── Verify/           #   /verify: potwierdzenie e‑maila + „wyślij link ponownie”
│   ├── ResetPassword/    #   /reset-hasla: ustawienie nowego hasła tokenem z linku
│   ├── Offers/           #   publiczny katalog ofert + szczegóły oferty + ReserveModal (rezerwacja)
│   ├── Reservation/      #   /r/:code — strona skanu QR (podgląd + potwierdzenie odbioru)
│   ├── Account/          #   /konto — panel po zalogowaniu (AppShell + nawigacja + dolny pasek mobile)
│       ├── overview/     #     pulpit: najnowsze rezerwacje + skróty
│       ├── offer/        #     formularz wystawiania/edycji oferty
│       ├── reservations/ #     rezerwacje (rolnik: przychodzące/zakupy; klient: zakupy) — paginacja
│       ├── reviews/      #     opinie (o mnie / przeze mnie) — paginacja
│       ├── events/ · location/ · settings/  # kolejne zakładki panelu
│       └── shared/       #     wspólne: usePaginatedList, LoadMoreButton, stany list
│   └── Landing/          #   landingi: /o-nas, /kupuj, /sprzedawaj, /regulamin, /prywatnosc, /kontakt
│       ├── components/   #     sekcje (LandingHero, HeroCollage z wideo i paralaksą, StepCards, SeasonShowcase, PhotoBento…)
│       ├── hooks/        #     logika: wyszukiwarka okolicy, sezony, kalkulator skupu, grupy sprzedających, meta
│       └── logic/        #     czyste funkcje + dane (zdjęcia z licencjami, sezony, ceny skupu ze źródłami)
├── components/           # komponenty współdzielone (Layout, Logo, OfferCard, uploadery zdjęć…)
├── hooks/                # custom hooki współdzielone (logika oddzielona od widoku)
├── api/                  # klient HTTP (client.ts) + funkcje per zasób (auth/account/offers/reservations/reviews/location/uploads)
└── types/                # współdzielone typy modeli (models.ts)
```

## Landingi i prerender

- Landingi (`pages/Landing/`) działają we **wspólnym `Layout`** (nagłówek z menu „O nas ▾”, stopka z linkami) i
  używają tego samego języka co katalog i strona oferty (`HeroSearchBar`, `OfferCard`, karty, pigułki). Marka z `brand.name`.
- Trasy landingów są **ładowane leniwie** (`pages/Landing/routes.tsx`), więc ich kod to osobne, małe paczki.
- `npm run build` po `vite build` uruchamia `scripts/prerender.mjs`: renderuje landingi do statycznego
  HTML (`dist/o-nas/index.html` i `dist/o-nas.html`) z meta, Open Graph i JSON-LD oraz tworzy
  `robots.txt` i `sitemap.xml`. Adres produkcyjny: `VITE_SITE_URL` (domyślnie https://zielonamiedza.pl).
- **Serwer produkcyjny** musi podawać plik prerenderu przed fallbackiem SPA, np. nginx:
  `try_files $uri $uri.html $uri/index.html /index.html;`
- Zdjęcia: `public/landing/img/` (otwarte licencje, obróbka „HDR”, podpisy na stronach), wideo hero: `public/landing/video/`,
  obrazki OG: `public/landing/og/`.
- Specyfikacja i decyzje: `docs/marketing/03-specyfikacja-landing-pages.md`.

## Logowanie / sesja (front)

- **Access token (JWT) trzymamy tylko w pamięci** (w stanie `AuthProvider`), **nigdy w
  `localStorage`** — to ochrona przed kradzieżą przez XSS. Po odświeżeniu strony jest tracony.
- **Refresh token jest w ciasteczku `httpOnly`** — JS go nie widzi. Klient HTTP (`api/client.ts`)
  woła `fetch` z `credentials: 'include'`, więc przeglądarka sama dokłada to ciasteczko.
- **Bootstrap sesji:** przy starcie `AuthProvider` woła `POST /api/auth/refresh`. Jeśli ciasteczko
  jest ważne → dostajemy `{ user, accessToken }` i jesteśmy zalogowani; jeśli nie → stan „anonimowy”.
- **Blokada niezweryfikowanych:** `/login` zwracające `api.auth.emailNotVerified` kieruje
  użytkownika na `/verify` (z prefillem e‑maila), gdzie może wysłać link ponownie.
- Logikę sesji konsumujesz hookiem `useAuth()` (`core/auth/auth.ts`); szczegóły backendu i opis
  ciasteczka: [`../backend/README.md`](../backend/README.md) → „Logowanie i sesje (JWT)”.
- **Trasa chroniona:** `/konto` (panel `pages/Account/`) jest owinięta w
  `core/auth/ProtectedRoute.tsx` — niezalogowany jest przekierowany na `/logowanie`, a w trakcie
  bootstrapu sesji widać loader. Po udanym logowaniu `useLoginForm` przenosi właśnie na `/konto`.

## Testowanie paginacji („Pokaż więcej")

Listy konta ładują się **stronami po 15** (kursor). Żeby wygodnie przetestować przycisk „Pokaż
więcej" bez setek rekordów, zmniejsz **rozmiar strony** w wywołaniu hooka na danej stronie —
np. na `2` (każde kliknięcie doładuje 2 kolejne). To czysto deweloperska zmiana, po testach przywróć.

| Lista | Plik | Zmiana |
|---|---|---|
| Rezerwacje (`/konto/rezerwacje`) | `src/pages/Account/reservations/ReservationsPage.tsx` | `useReservations()` → `useReservations({ pageSize: 2 })` |
| Opinie (`/konto/opinie`) | `src/pages/Account/reviews/ReviewsPage.tsx` | `useReviews()` → `useReviews({ pageSize: 2 })` |

> `pageSize` jest parametrem hooków `useReservations`/`useReviews` (domyślnie 15); backend klamruje
> go do zakresu 1–50. Pulpit (`/konto`, `OverviewPage`) już używa małej strony (`pageSize: 6`) do
> podglądu „najnowszych 5".

## Konwencje (skrót — pełne w `../docs/plan-mvp.md` i `../CLAUDE.md`)

- **Funkcje strzałkowe** wszędzie (`const fn = () => {}`).
- **Widok oddzielony od logiki** — komponent renderuje, logika idzie do custom hooka.
- **UI z Mantine** — nie piszemy własnych odpowiedników gotowców Mantine.
- **Ikony z Lucide** (`lucide-react`) — `import { Sprout } from 'lucide-react'`.
- **i18n — obowiązkowe dla każdego modułu.** Żadnych tekstów na sztywno w JSX.
  Tłumaczenia w `core/locale/locale.ts`; **każdy moduł ma swój KLUCZ GŁÓWNY**
  (np. `login.*`). Teksty z markupem → `<Trans>` (bez nazw pustych elementów HTML
  jak `link`/`br` — używaj `lnk`, `terms`).
