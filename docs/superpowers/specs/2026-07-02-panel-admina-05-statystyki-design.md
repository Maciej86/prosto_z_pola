# Panel admina — Punkt 5: Statystyki (spec)

**Data:** 2026-07-02
**Moduł:** ostatni punkt roadmapy panelu administratora (`plans/2026-06-22-panel-admina-plan-ogolny.md`, Punkt 5).
**Zależności:** Punkt 0 (Fundament — layout `/admin`, guardy `requireAdmin`/`...adminOnly`).

## 1. Cel

Read-only obraz liczbowy aplikacji dla admina: bieżący „stan teraz" (karty liczbowe
wg przekrojów) + proste trendy w czasie (wykresy nowych rejestracji / ofert / rezerwacji /
wydarzeń). Panel diagnostyczny — nie edytuje niczego, nie zmienia danych.

**Bez migracji bazy.** Liczymy wyłącznie z istniejących tabel (`users`, `offers`,
`reservations`, `events`, `reviews`, `reports`) agregatami `COUNT(*) … GROUP BY`.

### Zasady globalne (jak w każdym punkcie panelu)
- Wszystkie trasy pod `...adminOnly` (router `admin_api.ts`).
- i18n pod kluczem głównym `admin.stats.*` (żadnych tekstów na sztywno).
- Logika w hookach, widok w komponentach; arrow functions; surowy SQL przez pulę mysql2.
- Testy w `__test/` współlokowane.
- Commit robi autor ręcznie po review.

## 2. Sekcja „Stan teraz" — karty liczbowe

Kafelki z liczbami, pogrupowane w bloki tematyczne (wzór wizualny: „statystyki opinii"
w panelu rolnika). Każdy blok = nagłówek + zestaw liczb.

| Blok | Liczby | Źródło |
|---|---|---|
| **Użytkownicy** | rolnicy, klienci, admini, *w tym zablokowani* | `users` GROUP BY `role`; `blocked_at IS NOT NULL` |
| **Oferty** | draft, scheduled, active, archived, finished | `offers` GROUP BY `status` |
| **Rezerwacje** | pending, confirmed, rejected, cancelled, fulfilled | `reservations` GROUP BY `status` |
| **Wydarzenia** | nadchodzące, przeszłe, *w tym ukryte* | `events`: `event_date >= CURDATE()` vs `<`; `hidden_at IS NOT NULL` |
| **Opinie** | kciuk w górę, kciuk w dół, *w tym ukryte moderacyjnie* | `reviews` GROUP BY `rating`; `moderated_at IS NOT NULL` |
| **Zgłoszenia** | otwarte | `reports` WHERE `status='open'` |

**Backend:** jeden endpoint `GET /api/admin/stats/summary` zwraca wszystkie liczby naraz.
Osobne, lekkie zapytania agregujące per tabela (kilka `COUNT(*) … GROUP BY`) scalone w jeden
obiekt odpowiedzi. Brakujące statusy w wyniku GROUP BY dopełniamy zerami w kodzie (żeby front
zawsze dostał pełny komplet kluczy). Kwerendy per-plik w `query/admin/stats/`.

Kształt odpowiedzi (szkic):
```jsonc
{
  "users":        { "farmer": 0, "customer": 0, "admin": 0, "blocked": 0 },
  "offers":       { "draft": 0, "scheduled": 0, "active": 0, "archived": 0, "finished": 0 },
  "reservations": { "pending": 0, "confirmed": 0, "rejected": 0, "cancelled": 0, "fulfilled": 0 },
  "events":       { "upcoming": 0, "past": 0, "hidden": 0 },
  "reviews":      { "up": 0, "down": 0, "hidden": 0 },
  "reports":      { "open": 0 }
}
```

## 3. Sekcja „Trendy w czasie" — wykresy (@mantine/charts)

Cztery serie, każda jako **osobny wykres liniowy** (`LineChart`), rozłożone w siatce 2×2
(responsywnie 1 kolumna na mobile). Powód osobnych wykresów: różne rzędy wielkości (rejestracji
i rezerwacji może być znacznie więcej niż wydarzeń) — wspólna oś Y byłaby nieczytelna.

| Wykres | Seria(-e) | Źródło (wg `created_at`) |
|---|---|---|
| Nowe rejestracje | rolnicy + klienci (dwie linie; admina pomijamy — powstaje przez awans, nie rejestrację) | `users` |
| Nowe oferty | jedna linia | `offers` |
| Nowe rezerwacje | jedna linia | `reservations` |
| Nowe wydarzenia | jedna linia | `events` |

**Przełącznik okresu:** `SegmentedControl` z wartościami **7 / 30 / 90 dni**, granulacja
**dzienna**. Wspólny dla wszystkich czterech wykresów.

**Backend:** `GET /api/admin/stats/trends?days=30`.
- Walidacja: `days` ∈ {7, 30, 90} (inne → 400 z kluczem i18n; domyślnie 30).
- SQL: `GROUP BY DATE(created_at)` w oknie `created_at >= (CURDATE() - INTERVAL :days-1 DAY)`.
- **Dopełnienie dni zerami w kodzie:** zapytanie zwróci tylko dni z niezerową liczbą; backend
  buduje ciągłą listę dat od `today - (days-1)` do `today` i wstawia 0 tam, gdzie brak wiersza.
  Dzięki temu wykres nie ma dziur i front nie musi liczyć dat.
- Odpowiedź: cztery serie jako tablice punktów `{ date: 'YYYY-MM-DD', value }` (rejestracje:
  `{ date, farmer, customer }`), gotowe pod `LineChart` (`dataKey="date"`).

**Uwaga o strefie czasowej:** `DATE(created_at)` i `CURDATE()` liczą wg strefy sesji MySQL —
spójnie w obrębie jednego zapytania. W dev to akceptowalne; ewentualne dopięcie strefy to dług.

## 4. Frontend

Trasa `/admin/statystyki` — **zdjąć `soon: true`** z pozycji `stats` w `pages/Admin/nav.ts`
(ikona `BarChart3` i klucz `admin.nav.stats` już są).

Pliki `pages/Admin/stats/`:
- `useAdminStats.ts` — hook: fetch `summary` (raz) + `trends` (przy zmianie okresu), stan okresu
  (7/30/90), stany ładowania/błędu.
- `AdminStatsPage.tsx` — widok: składa bloki kart + siatkę wykresów + `SegmentedControl`.
- `StatCard.tsx` (lub `StatBlock`) — prezentacja jednego bloku liczb.
- `TrendChart.tsx` — cienki adapter na `LineChart` z @mantine/charts (tytuł, serie, dane).

`api/stats.ts` — `getAdminStatsSummary()`, `getAdminStatsTrends(days)`.
Typy w `types/models.ts`: `AdminStatsSummary`, `AdminStatsTrends`, `TrendPoint`, `StatsPeriod`.

**Nowa zależność:** `@mantine/charts` + `recharts` (peer). Dodać do `frontend/package.json`,
podpiąć `@mantine/charts/styles.css` tam, gdzie ładowane są style Mantine.

## 5. Poza zakresem (YAGNI — świadomie pominięte)

- Filtr dowolnego zakresu dat (tylko presety 7/30/90).
- Porównania okresów (np. „vs poprzedni miesiąc"), wskaźniki procentowe zmian.
- Eksport CSV/PDF, wykresy kołowe/słupkowe skumulowane, cache/materializacja.
- Metryki zaangażowania (wiadomości, ulubione, wyświetlenia) — nie w tym punkcie.

Plan ogólny wprost odracza rozbudowę: „Wykresy i zaawansowane metryki — dopiero jeśli będą
potrzebne."

## 6. Testy (zarys)

- Backend: agregacja summary (dopełnianie zer dla brakujących statusów), podział
  wydarzeń upcoming/past wg `CURDATE()`, dopełnianie ciągłego zakresu dni w `trends`,
  walidacja `days` (odrzucenie wartości spoza {7,30,90}), guard `adminOnly`.
- Frontend: hook przełącza okres i przeładowuje trendy; render bloków z pełnym kompletem
  kluczy; `TrendChart` mapuje serie.
