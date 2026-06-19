# Roadmapa: rozwój wydarzeń (po Podsystemie A)

**Data:** 2026-06-19
**Status:** mini-plan / dekompozycja — do akceptacji autora

Po zaimplementowanym zapisie + odczycie „Organizuję" (`docs/spec-zapis-wydarzenia.md`)
rozbijamy dalszy rozwój na **4 mini-zadania**. Każde dostaje **osobny plan działania**
(spec → plan → implementacja), poza ostatnim (drobny fix UI). Kolejność = kolejność realizacji.

---

## 1. Zarządzanie „Organizuję" (lista jak oferty)

**Cel:** zakładka „Organizuję" wygląda i działa jak lista ofert rolnika (`OffersList.tsx`):
karta wydarzenia ze stopką akcji **Edytuj / Ukryj / Usuń / Podgląd**.

**Zakres:**
- **Usuń** — `DELETE /api/events/:id` + modal potwierdzenia (wzór `ConfirmModal` z ofert),
  twarde usunięcie wydarzenia organizatora (guard własności).
- **Edytuj** — trasa `/konto/wydarzenia/:id/edytuj` (re-użycie `EventForm`), `GET /api/events/:id`
  (prywatny, do wczytania) + `PATCH /api/events/:id`.
- **Ukryj** — wymaga **zmiany schematu** tabeli `events` (dziś brak kolumny statusu).
  Decyzja do podjęcia w planie zadania: minimalny `hidden_at TIMESTAMP NULL` (toggle ukryj/pokaż)
  vs `status ENUM`. „Ukryte" znika z list publicznych (zadanie 2), w panelu oznaczone badge'em
  + akcja „Pokaż" (jak `restore` w ofertach).
- **Karta** — przebudowa `EventCard` (panelowa wersja) na wzór karty oferty: stopka z akcjami,
  badge statusu/daty. Wariant „organizuję" (akcje) vs „biorę udział" (bez akcji).

**Zależności:** „Podgląd" w stopce przenosi na publiczną stronę → realnie domknie się po zadaniu 2
(do tego czasu przycisk może być ukryty albo prowadzić do modalu — decyzja w planie).

---

## 2. Publiczna strona wydarzenia

**Cel:** klikalna strona pojedynczego wydarzenia, do której prowadzi „Podgląd" oraz
(docelowo) publiczna lista `/wydarzenia`.

**Adres:** wzór jak gospodarstwo (`pages/Farmer/slug.ts`):
`/wydarzenia/<tytuł-slug>-<id>`, np. `/wydarzenia/dzien-otwarty-w-sadzie-45`.
Wyszukiwanie po końcowym `<id>`; slug dekoracyjny; wejście ze złym slugiem → podmiana URL
na kanoniczny (jak `FarmerPage`).

**Zakres:**
- Helper `events/slug.ts` (`slugify` współdzielony albo skopiowany wzorem `Farmer/slug.ts`).
- Trasa publiczna `/wydarzenia/:slugId` + `EventDetailPage` (we wspólnym `Layout`).
- Publiczny `GET /api/events/:id` (bez `requireFarmer`) — zwraca też `cover_url`, harmonogram,
  link do organizatora (`buildFarmerPath`).
- Widok: tytuł, data/godziny, zdjęcie cover, **harmonogram** (timed/loose), organizator (link do gospodarstwa).
- Podpięcie przycisku „Podgląd" z zadania 1 → `navigate(buildEventPath(id, title))`.

**Poza zakresem (osobno):** zasilenie publicznej listy `/wydarzenia` realnymi danymi —
zostaje placeholderem albo zrobimy przy okazji (decyzja w planie zadania 2).

---

## 3. „Biorę udział" (Podsystem B — uczestnictwo)

**Cel:** realne uczestnictwo zamiast mocka (`api/__mocks/events.mock.ts`).

**Zakres (do uszczegółowienia w planie):**
- Tabela `event_attendees` (FK do `users` + `events`, unikat na parze).
- Zapis/wypis: `POST /api/events/:id/join`, `DELETE /api/events/:id/join`.
- `GET /api/events/attending` → lista wydarzeń, w których user bierze udział.
- Front: `useEvents` „biorę udział" z API; przycisk zapisu na publicznej stronie (zadanie 2).

**Uwaga:** największe i najbardziej niezależne zadanie. Świadomie ostatnie.

---

## 4. Placeholdery harmonogramu + walidacja pól obowiązkowych (drobny fix — bez osobnego planu)

**a) Różne placeholdery w sekcji „Harmonogram":** w formularzu dodawania wydarzenia każde
z (maks. 10) pól harmonogramu ma **inny** placeholder (dziś prawdopodobnie ten sam), żeby
podpowiadać przykłady (np. „Powitanie gości", „Zwiedzanie sadu", „Degustacja", …). Czysto UI.

**b) Pola obowiązkowe — walidacja.** Zmiana względem `spec-zapis-wydarzenia.md` (tam opis
i zdjęcie były opcjonalne). Obowiązkowe mają być: **nazwa, opis, zdjęcie, termin.**
Dotyka backendu (`createEventSchema` + testy) i frontu (gwiazdki przy etykietach, komunikaty):
- `name` — wymagane (2–120) — *już jest*.
- `description` — **zmiana na wymagane** (niepuste po sanityzacji/trim; min. długość do ustalenia).
- `photos` — **zmiana na dokładnie 1** (`min(1).max(1)`, dziś `0–1`); brak zdjęcia → błąd.
- `termin` — **DECYZJA (do potwierdzenia):** rekomendacja = wymagana **sama data** (`event_date`,
  już jest), godziny `od`/`do` zostają opcjonalne. Alternatywy: data + `od`, albo data + `od`/`do`.

**c) Powiązany drobiazg:** `DatePickerInput` w `EventForm` dostaje `minDate` = dziś
(blokada wstawiania wydarzeń w przeszłości, przyszłość dozwolona).

> Uwaga: mimo „drobny fix" punkt 4b ma kawałek backendu (schemat Zod + testy). Wciąż za mały
> na osobny spec, ale nie jest czysto-frontowy.

---

## Kolejność i tryb pracy

1. Zadanie **1** (zarządzanie) — osobny plan.
2. Zadanie **2** (publiczna strona) — osobny plan; domyka „Podgląd" z zadania 1.
3. Zadanie **3** („biorę udział") — osobny plan.
4. Zadanie **4** (placeholdery + `minDate`) — drobny fix, robimy wprost, bez ceremoniału.

Git: commity po stronie autora (Claude nie commituje).
