# 06 · Plan dashboardu panelu admina (`/admin`)

**Data:** 2026-10-18 · **Status:** propozycja, nie wdrożone. Dziś `/admin` pokazuje tylko tytuł i opis.
Powiązane: [04 · Plan promocji](04-plan-promocji-10-miesiecy.md) (§11.4 rytm tygodnia, §13 pomiar),
[05 · Narzędzia w panelu](05-narzedzia-w-panelu.md).

## Po co

Dashboard ma dwa zadania:
- to **poniedziałkowy, 20-minutowy przegląd** z planu 04 (§11.4);
- ma odpowiadać na pytanie **„co dziś wymaga mojej ręki?”**.

Nie dubluje Statystyk ani Analityki: pokazuje skrót z linkami do szczegółów. Na telefonie to jedyna
pozycja w dolnym pasku panelu, więc układ jest pionowy, od najważniejszego do najmniej ważnego.

```
┌ Wymaga uwagi ──────────────────────┐  ┌ Puls pilota ─────────────────────┐
│ 2 rezerwacje czekają > 48 h     →  │  │ Odbiory (X)    3   ▲ vs IX: 1    │
│ 1 nowy sprzedający bez oferty   →  │  │ Płynność NT    7/10  ofert 25 km │
│ 3 oferty wygasają w 3 dni       →  │  │ Sprzedający    6   cel I: 5–10   │
│ 1 post do akceptacji            →  │  │ Odwiedziny 7d  41  top: ulotka   │
│ ✓ zgłoszenia, wiadomości, AI       │  └──────────────────────────────────┘
└────────────────────────────────────┘  ┌ Ten miesiąc w planie ────────────┐
                                        │ XI: Fundament i rozmowy · 3 ruchy │
                                        │ Najbliżej: Betlejem Pozn. 14.11  │
                                        └──────────────────────────────────┘
```
*(liczby na szkicu są przykładowe)*

## Blok 1. „Wymaga uwagi”: lista zadań

Każda pozycja to liczba z linkiem. Gdy nic nie czeka, pozycja zwija się do zielonego ✓.

| Pozycja | Dane (istnieją) | Po co (plan 04) | Link |
|---|---|---|---|
| Rezerwacje czekające ponad 48 h na odpowiedź sprzedającego | `reservations` (status oczekujący, data utworzenia) | telefon do sprzedającego; nieodebrana rezerwacja zniechęca kupującego (§6) | lista z nazwą sprzedającego |
| Nowi sprzedający bez oferty po 3 dniach | `users` (rola rolnik, data założenia) + brak w `offers` | pomoc przy pierwszej ofercie (§5 S1, S6) | `/admin/uzytkownicy` |
| Oferty wygasające w ciągu 3 dni | `offers.expires_at` | przypomnienie o przedłużeniu, dopóki nie ma maila (P1) | `/admin/moderacja` |
| Otwarte zgłoszenia | `reports` (licznik już jest) | moderacja | `/admin/zgloszenia` |
| Nieprzeczytane wiadomości do administracji | `admin_conversations` (ostatnia wiadomość nowsza niż ostatni odczyt admina) | kontakt | `/admin/wiadomosci` |
| Posty: do akceptacji, zaplanowane na 7 dni, spóźnione (termin minął, nieopublikowane) | `marketing_posts` | rytm publikacji | `/admin/studio` |
| Radar: nowe wydarzenia w najbliższych 14 dniach | `radar_items` | temat na post, zanim minie | `/admin/radar` |
| Grupy, w których znów można postować (zgoda admina, minęło ponad 30 dni od posta) | `marketing_groups` | zasada „1 post miesięcznie” (§4 A2) | `/admin/asystent` |
| Usterki: brak włączonego modelu AI, model z błędem w ciągu 24 h, źródło radaru z błędem lub blokadą robots.txt | `ai_models`, `radar_sources` | narzędzia nie mogą stać po cichu | `/admin/modele-ai`, `/admin/radar` |

## Blok 2. „Puls pilota”: 4 liczby z planu (§13)

| Kafelek | Jak liczymy | Porównanie i cel |
|---|---|---|
| **Gwiazda polarna: zrealizowane odbiory (QR) w tym miesiącu** | rezerwacje ze statusem „zrealizowana” w bieżącym miesiącu | poprzedni miesiąc |
| **Płynność** | aktywne oferty, których sprzedający ma pinezkę (`users.loc_lat/loc_lng`) w promieniu 25 km od Nowego Tomyśla i od Poznania; osobno liczba sprzedających | dwa progi: **3 oferty** (od tylu strona samozbiorów może trafić do Google) i bramka dla kupujących (**co najmniej 10 ofert od co najmniej 5 sprzedających** w promieniu 25 km od Nowego Tomyśla, §10.1) |
| **Sprzedający** | z co najmniej 1 aktywną ofertą + odsetek tych z co najmniej 1 rezerwacją w miesiącu | cel roboczy miesiąca z §10.3; w VI–VIII co najmniej 50% z rezerwacją |
| **Ruch** | odwiedziny z 7 dni, najlepsza kampania UTM tygodnia, konwersja „landing → rejestracja” (z `analytics_events`) | poprzednie 7 dni |

**Uwaga do pomiaru odbiorów:** tabela `reservations` nie ma daty odbioru. Przybliżeniem jest data
ostatniej zmiany (`updated_at`), bo „zrealizowana” to stan końcowy. Do dokładnego pomiaru:
- nowa kolumna `fulfilled_at`, ustawiana przy skanie kodu QR;
- jednorazowe uzupełnienie starych rekordów z `updated_at`.

## Blok 3. „Ten miesiąc w planie”: dane z dokumentu 04

- **Motyw miesiąca, 3 najważniejsze ruchy i cel roboczy** (§10.3), np. XI 2026: „Fundament i rozmowy”.
- **Najbliższe 3 okazje** z kalendarza (§10.5): Betlejem Poznańskie 14.11.2026, Polagra Premiery 15–17.01.2027,
  Wielkanoc 28.03.2027 itd.
- **Terminy decyzji:** wariant startu do 15.12.2026; przeglądy 24.01, 31.05 i 31.08.2027 (§13.3).

## Na później (wymaga nowych danych)

- **Lista warunków startu do odhaczania** (§10.1). Część punktów system sprawdzi sam:
  - oferty w promieniu 25 km;
  - włączony i działający model AI;
  - zdarzenia napływające do analityki;
  - źródła radaru.

  Pozostałe zaznaczasz ręcznie: domena, prawnik, kafelki mapy, reguła serwera, `TRUST_PROXY`. Potrzebna mała tabela ustawień.
- **Koszt pozyskania w godzinach** (§8): pole „ile godzin pracy w tym tygodniu” → godziny podzielone przez liczbę nowych aktywnych sprzedających. Plan nazywa to najważniejszą niewiadomą.
- **Dziennik pilota:** krótka notatka tygodniowa obok liczb (§13.3).

## Czego nie dawać

- Pełnych wykresów: są w Statystykach i Analityce. Na dashboardzie wystarczy liczba i strzałka trendu.
- Liczników „łącznie od początku”: nie mówią, co zrobić dziś.
- Pozycji bez akcji: każda pozycja z bloku 1 prowadzi do miejsca, w którym da się coś zrobić.

## Szkic techniczny

- **Backend:** jeden endpoint `GET /api/admin/dashboard`, który zbiera wszystkie liczby w jednej rundzie zapytań (jak `stats/summary`).
  - Płynność: `ST_Distance_Sphere(POINT(lng, lat), POINT(…))` na pinezkach sprzedających.
  - Środki pilota w jednym miejscu kodu: Nowy Tomyśl ok. 52.317 N, 16.133 E; Poznań ok. 52.407 N, 16.934 E.
- **Frontend:** `pages/Admin/overview/` z logiką w hooku (`useAdminDashboard`) i widokiem bloków.
  - Teksty w `admin.overview.*`.
  - Dane z planu 04 (motywy miesięcy, okazje, cele) w jednym pliku z danymi.
- **Testy:**
  - zapytania na danych testowych (pomocnik `backend/src/query/__test/fixtures.ts`);
  - render dashboardu z mockiem API.

## Do decyzji autora

1. **Zakres na start:**
   - (a) bloki 1–3 *(rekomendacja)*;
   - (b) bloki 1–3 + lista warunków startu i licznik godzin;
   - (c) tylko „Wymaga uwagi”.
2. **Cele i kalendarz z planu 04:**
   - na sztywno w kodzie *(rekomendacja; zmiana planu = zmiana jednego pliku)*;
   - albo edytowalne w panelu (dodatkowa tabela i formularz).
3. **Kolumna `fulfilled_at` w `reservations`:** dodać teraz *(rekomendacja)* czy na razie przybliżenie z `updated_at`.
