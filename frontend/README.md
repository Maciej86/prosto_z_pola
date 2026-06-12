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
│   └── locale/
│       └── locale.ts     #   JEDEN słownik tłumaczeń (klucz główny na moduł)
├── pages/                # ekrany (widoki tras)
│   └── Login/            #   moduł auth: logowanie / rejestracja / reset hasła
│       ├── AuthLayout.tsx          # wspólna rama split-screen
│       ├── Auth.module.css         # style spoza Mantine (gradient, bloby)
│       ├── RoleSwitch.tsx          # przełącznik Rolnik/Klient
│       ├── LoginPage.tsx           # /logowanie
│       ├── RegisterPage.tsx        # /rejestracja
│       ├── ForgotPasswordPage.tsx  # /przypomnij-haslo
│       └── index.ts                # barrel (eksport stron)
├── components/           # komponenty współdzielone (np. Layout)
├── hooks/                # custom hooki (logika oddzielona od widoku)
├── api/                  # klient HTTP + funkcje per zasób
└── types/                # współdzielone typy modeli
```

## Konwencje (skrót — pełne w `../docs/plan-mvp.md` i `../CLAUDE.md`)

- **Funkcje strzałkowe** wszędzie (`const fn = () => {}`).
- **Widok oddzielony od logiki** — komponent renderuje, logika idzie do custom hooka.
- **UI z Mantine** — nie piszemy własnych odpowiedników gotowców Mantine.
- **Ikony z Lucide** (`lucide-react`) — `import { Sprout } from 'lucide-react'`.
- **i18n — obowiązkowe dla każdego modułu.** Żadnych tekstów na sztywno w JSX.
  Tłumaczenia w `core/locale/locale.ts`; **każdy moduł ma swój KLUCZ GŁÓWNY**
  (np. `login.*`). Teksty z markupem → `<Trans>` (bez nazw pustych elementów HTML
  jak `link`/`br` — używaj `lnk`, `terms`).
