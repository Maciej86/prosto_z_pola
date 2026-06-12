# Panel rolnika — szkielet (faza HTML/struktura)

Data: 2026-06-12
Status: zatwierdzony do implementacji szkieletu

## Cel i zakres

Zbudować **działającą ramkę** strony po zalogowaniu (`/konto`) dla roli **farmer**:
nawigacja, routing między zakładkami, nagłówek profilu, wylogowanie, dolny pasek
na telefonie. Zawartość każdej zakładki to na tym etapie **placeholder** (nagłówek
+ krótki opis „co tu będzie"). Logikę poszczególnych zakładek programujemy później,
pojedynczo, każda przez własny hook.

Aplikacja używana głównie na telefonie → priorytet: prostota i czytelność na mobile.

## Architektura — `AppShell` (Mantine)

Korzystamy z gotowego `AppShell`, nie budujemy własnej mechaniki szuflady:

- **`header`** — logo „✿ Prosto z Pola" + `Burger` (widoczny tylko na telefonie, `hiddenFrom="sm"`).
- **`navbar`** (lewa strona) — nagłówek profilu + lista zakładek + „Wyloguj" w stopce.
  Na desktopie stały; na telefonie schowany, wysuwa się z lewej po kliknięciu w `Burger`.
  Stan otwarcia: `useDisclosure`.
- **`main`** — kontent aktywnej zakładki przez `<Outlet/>`.
- **`footer`** — dolny pasek **tylko na telefonie** (`hiddenFrom="sm"`): 3 skróty —
  **Dodaj**, **Rezerwacje**, **Przegląd**. Na desktopie ukryty (tam jest pełne menu).

Kolory/czcionki z istniejącego motywu (`frontend/src/core/theme.ts`): tło `paper`,
akcent aktywnej zakładki `tomato`, zieleń `forest`.

## Routing — zagnieżdżone trasy pod `/konto`

Decyzja: **osobny URL na zakładkę** (nie przełączanie w stanie). Powody: działa „wstecz"
i odświeżenie, trasy są podlinkowalne (np. mail „nowa rezerwacja" → `/konto/rezerwacje`),
spójność z istniejącym `react-router`.

Całość owinięta w `ProtectedRoute` (jak dziś).

| Zakładka | URL | Plik |
|---|---|---|
| Przegląd (pulpit) | `/konto` (index) | `tabs/OverviewTab.tsx` |
| Oferty (+ przycisk „Dodaj") | `/konto/oferty` | `tabs/OffersTab.tsx` |
| Dodaj ofertę (placeholder formularza) | `/konto/oferty/nowa` | `tabs/AddOfferTab.tsx` |
| Rezerwacje | `/konto/rezerwacje` | `tabs/ReservationsTab.tsx` |
| Wydarzenia | `/konto/wydarzenia` | `tabs/EventsTab.tsx` |
| Opinie | `/konto/opinie` | `tabs/ReviewsTab.tsx` |
| Lokalizacja | `/konto/lokalizacja` | `tabs/LocationTab.tsx` |
| Ustawienia | `/konto/ustawienia` | `tabs/SettingsTab.tsx` |

Kolejność w menu (wg częstości użycia): Przegląd → Oferty → Rezerwacje → Wydarzenia
→ Opinie → Lokalizacja → Ustawienia.

**„Dodaj ofertę" nie jest pozycją menu** — to przycisk „+ Dodaj ofertę" na zakładce
Oferty oraz skrót na dolnym pasku (mobile); oba prowadzą do `/konto/oferty/nowa`.

## Pliki i podział widok/logika (CLAUDE.md)

- `pages/account/AccountLayout.tsx` — ramka (widok). Stan menu przez `useDisclosure`.
- `pages/account/nav.ts` — konfiguracja zakładek (path, klucz i18n, ikona `lucide-react`).
  Jedno źródło prawdy dla navbara i dolnego paska.
- `pages/account/AccountProfileHeader.tsx` — inicjały + `farm_name` + skrót reputacji
  (kciuki). Dane z `useAuth`; reputacja na razie placeholder.
- `pages/account/AccountBottomBar.tsx` — dolny pasek mobilny (3 skróty).
- `pages/account/tabs/*.tsx` — 8 komponentów-placeholderów (7 zakładek + formularz dodawania).
  Każdy: tytuł + krótki opis „co tu będzie". Logika dojdzie później przez własne hooki
  (`useOffers`, `useReservations`…).
- `core/router.tsx` — zagnieżdżenie tras pod `/konto`.
- `core/locale/locale.ts` — rozszerzenie klucza głównego `account.*`.

Obecny `pages/account/AccountPage.tsx` zostaje **zastąpiony** ramką + zakładką Przegląd;
logout przenosi się do stopki navbara.

## i18n

Rozszerzamy istniejący klucz główny `account.*` (ma już `title`/`placeholder`):
- `account.nav.*` — etykiety zakładek,
- `account.profile.*` — nagłówek profilu,
- `account.bottomBar.*` — etykiety skrótów,
- pod-klucze per zakładka: `account.overview.*`, `account.offers.*`, `account.reservations.*`,
  `account.events.*`, `account.reviews.*`, `account.location.*`, `account.settings.*`,
  `account.addOffer.*`.

Zero tekstu na sztywno w JSX (zgodnie z CLAUDE.md).

## Testy

Faza szkieletu jest czysto prezentacyjna → **bez testów jednostkowych teraz**.
Testy dodamy przy programowaniu logiki konkretnych zakładek. Opcjonalnie: smoke-test
renderu `AccountLayout`.

## Poza zakresem (na później)

Pobieranie i zapis danych, mapa lokalizacji, formularz oferty, lista rezerwacji,
QR, oceny — każde jako osobny cykl (spec → implementacja) na bazie tego szkieletu.
