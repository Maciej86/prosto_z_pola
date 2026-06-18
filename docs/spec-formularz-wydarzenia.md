# Spec: formularz dodawania wydarzenia (panel rolnika) — tylko UI

**Data:** 2026-06-18
**Status:** zaakceptowany design, do implementacji (tylko warstwa widoku)

## 1. Cel i zakres

Zbudować **formularz dodawania wydarzenia** w panelu rolnika, wzorowany na formularzu
oferty (`OfferForm`). Na tym etapie powstaje **wyłącznie warstwa widoku + stan formularza** —
bez wysyłki do API, bez walidacji serwerowej, bez zapisu. `submit` jest zaślepką do
oprogramowania później.

### Poza zakresem (świadomie)
- Wysyłka/zapis wydarzenia (API, backend, walidacja serwerowa).
- Przebudowa listy wydarzeń rolnika do układu „1:1 z ofertami" (osobny etap).
- Boks wydarzenia po stronie klienta (osobny etap).
- Edycja istniejącego wydarzenia (tylko tworzenie).

## 2. Decyzje (potwierdzone z autorem)

- **Harmonogram:** przełącznik trybu na całe wydarzenie — **Godzinowy** vs **Luźny**.
- **Lokalizacja:** brak pola w MVP formularza (`Event.locationName` zostaje puste).
- **Nazwa wydarzenia:** `NAME_MAX = 120`.
- **Trasa + przycisk „Dodaj wydarzenie":** dodajemy (formularz osiągalny z panelu).
- **Kontrolki daty/godziny:** z Mantine → wymagają nowej zależności (sekcja 4).

## 3. Architektura (wzorzec 1:1 z ofertą, logika w hooku)

- **`useEventForm.ts`** (hook — logika): `@mantine/form` trzyma wartości; eksportuje stałe
  `NAME_MAX = 120`, `DESCRIPTION_MAX = 1000`, `SCHEDULE_MAX = 10`; helpery: dodanie/usunięcie
  pozycji harmonogramu, przełączenie trybu. `submit` = stub (np. `notImplemented`).
- **`EventForm.tsx`** (komponent — widok): renderuje numerowane kroki (`Step` jak w `OfferForm`),
  `maw={720}`, komponenty Mantine. Konsumuje `useEventForm`.
- **`ScheduleEditor.tsx`** (podkomponent): sekcja harmonogramu (przełącznik + lista pozycji),
  żeby `EventForm` nie spuchł.
- **Reużycie:** `OfferDescriptionEditor` (tiptap, prop `limit`); `OfferPhotosUploader`
  rozszerzony o opcjonalny prop `max` (domyślnie obecny limit) — tu `max={1}`; przy `max===1`
  chowamy gwiazdkę „główne" (bez sensu dla jednego zdjęcia). Stan trzyma `photos: string[]`
  (0..1 elementu), jak w ofercie — bez nowego typu pojedynczego URL.

### Kształt stanu formularza (orientacyjnie)
```ts
interface ScheduleItem { time: string | null; text: string } // time używane tylko w trybie 'timed'
interface EventFormValues {
  name: string;
  description: string;          // HTML z edytora
  photos: string[];             // 0..1 elementu (reuse OfferPhotosUploader z max=1)
  date: Date | null;            // DatePickerInput
  timeFrom: string;             // 'HH:MM' z TimeInput
  timeTo: string;               // 'HH:MM' (opcjonalne)
  scheduleMode: 'timed' | 'loose';
  schedule: ScheduleItem[];     // start: 1 pusta pozycja, max 10
}
```

## 4. Nowa zależność

`@mantine/dates` + `dayjs` (brak w projekcie — sprawdzone w `package.json`).
- Import stylów: `@mantine/dates/styles.css`.
- Polska lokalizacja: `import 'dayjs/locale/pl'` + `DatesProvider` z `locale="pl"`
  (osadzony obok `MantineProvider`).
- Używane kontrolki: `DatePickerInput`, `TimeInput`.

## 5. Sekcje formularza

**Krok 1 — Podstawy**
- `TextInput` „Nazwa wydarzenia" + licznik `len/NAME_MAX` (wzór jak tytuł oferty), `maxLength=120`.
- `OfferDescriptionEditor` „Opis wydarzenia", `limit = 1000` (licznik w edytorze).

**Krok 2 — Zdjęcie**
- Pojedynczy upload (dropzone jak w ofercie), limit 1, podgląd z „×".

**Krok 3 — Termin**
- `DatePickerInput` „Data wydarzenia".
- `SimpleGrid cols={{ base: 1, xs: 2 }}`: `TimeInput` „Godzina od" + `TimeInput` „Godzina do".

**Krok 4 — Harmonogram** (`ScheduleEditor`)
- `SegmentedControl`: **Godzinowy / Luźny** (na całe wydarzenie).
- Lista pozycji: start od **1** pustej; przycisk **„Dodaj pozycję"**; twardy limit **10**
  (po osiągnięciu przycisk disabled/ukryty).
- Tryb **Godzinowy**: wiersz = `TimeInput` (wąski) + `TextInput` (opis) + „×".
- Tryb **Luźny**: wiersz = `TextInput` (opis) + „×".
- Przełączenie trybu **zachowuje** wpisane opisy (godziny chowane, nie kasowane natychmiast).

**Stopka**
- `Button` „Zapisz wydarzenie" (stub) + „Anuluj" (powrót do `/konto/wydarzenia`).

## 6. Routing + wejście

- `router.tsx`: nowa trasa `/konto/wydarzenia/nowe` → `EventForm`, chroniona
  (`ProtectedRoute` + `RequireFarmer`, jak trasy ofert).
- `EventsPage.tsx`: przycisk **„Dodaj wydarzenie"** w nagłówku (widoczny dla rolnika),
  link do `/konto/wydarzenia/nowe`.

## 7. i18n

Klucze pod `account.events.form.*` (spójnie z istniejącym `account.events.*`), m.in.:
`title/lead`, `fields.name`, `fields.description`, `photo.*`, `fields.date`, `fields.timeFrom`,
`fields.timeTo`, `schedule.modeTimed`, `schedule.modeLoose`, `schedule.add`, `schedule.itemPlaceholder`,
`schedule.timePlaceholder`, `save`, `cancel`, `addCta` (przycisk na liście). Żadnych tekstów
na sztywno w JSX.

## 8. Walidacja (na tym etapie — lekka, tylko UI)

Liczniki + `maxLength` (nazwa, opis); twardy limit 10 pozycji harmonogramu.
Pełna walidacja (pola wymagane, data ≥ dziś, `timeFrom < timeTo`, niepuste pozycje) —
przy programowaniu logiki (osobny etap).

## 9. Dotknięte pliki

**Nowe:**
- `frontend/src/pages/Account/events/EventForm.tsx`
- `frontend/src/pages/Account/events/EventForm.module.css` (lub reuse stylów oferty)
- `frontend/src/pages/Account/events/useEventForm.ts`
- `frontend/src/pages/Account/events/ScheduleEditor.tsx`

**Zmiana:**
- `frontend/src/core/router.tsx` — trasa `/konto/wydarzenia/nowe`
- `frontend/src/pages/Account/events/EventsPage.tsx` — przycisk „Dodaj wydarzenie"
- `frontend/src/core/locale/locale.ts` — klucze `account.events.form.*`
- `frontend/package.json` — `@mantine/dates`, `dayjs`
- `frontend/src/main.tsx` (lub miejsce z `MantineProvider`) — CSS dat + `DatesProvider`/locale

## 10. Weryfikacja

`tsc -b` ✅, `npm run lint` ✅, `npm test` ✅. Weryfikacja wizualna formularza w przeglądarce
(autor) — formularz renderuje się, przełącznik trybu działa, dodawanie pozycji do limitu 10,
kontrolki daty/godziny po polsku.
