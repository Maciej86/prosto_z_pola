# Formularz dodawania wydarzenia — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zbudować w panelu rolnika formularz dodawania wydarzenia (tylko warstwa widoku + stan), osiągalny z `/konto/wydarzenia`.

**Architecture:** Wzorzec 1:1 z `OfferForm` — logika w hooku `useEventForm` (`@mantine/form`), widok w `EventForm` (numerowane kroki), sekcja harmonogramu wydzielona do `ScheduleEditor`. Brak wysyłki do API — `submit` to zaślepka.

**Tech Stack:** React + Vite + Mantine 9 + TypeScript; `@mantine/form`, `@mantine/dates` (+ `dayjs`), `@mantine/dropzone`, tiptap (`OfferDescriptionEditor`), i18next.

## Global Constraints

- **Bez commitów przez Claude.** Autor commituje sam po review (CLAUDE.md). Kroki kończą się **weryfikacją**, nie `git commit`.
- **Funkcje strzałkowe** (`const fn = () => {}`), nie deklaracje.
- **Testy** w `__test/` współlokowanych obok kodu; Vitest.
- **i18n obowiązkowe** — żadnych tekstów na sztywno w JSX; klucze pod `account.events.*` (`account.events.form.*`).
- **Modale** (gdyby były) — wspólny `forestModalHeaderStyles` (tu nie używamy modali).
- **Widok oddzielony od logiki** — logika w hooku, komponent tylko renderuje.
- **NAME_MAX = 120, DESCRIPTION_MAX = 1000, SCHEDULE_MAX = 10.**
- Weryfikacja per zadanie z katalogu `frontend/`: `npx tsc -b`, `npm run lint`, a dla zadań z testami `npm test`.

---

## File Structure

**Nowe:**
- `frontend/src/pages/Account/events/useEventForm.ts` — stan + helpery formularza.
- `frontend/src/pages/Account/events/__test/useEventForm.test.ts` — testy logiki hooka.
- `frontend/src/pages/Account/events/ScheduleEditor.tsx` — sekcja harmonogramu (widok).
- `frontend/src/pages/Account/events/EventForm.tsx` — formularz (widok).

**Modyfikowane:**
- `frontend/package.json` — `@mantine/dates`, `dayjs`.
- `frontend/src/main.tsx` — CSS dat + `DatesProvider` (locale `pl`).
- `frontend/src/components/OfferPhotosUploader/useOfferPhotosUploader.ts` — prop `max`.
- `frontend/src/components/OfferPhotosUploader/OfferPhotosUploader.tsx` — prop `max`, ukrycie gwiazdki dla `max===1`.
- `frontend/src/core/locale/locale.ts` — klucze `account.events.form.*` + `account.events.addCta`.
- `frontend/src/core/router.tsx` — trasa `/konto/wydarzenia/nowe`.
- `frontend/src/pages/Account/events/EventsPage.tsx` — przycisk „Dodaj wydarzenie".

Reużycie stylów: `EventForm` importuje `../offer/OfferForm.module.css` (klasy `step`, `stepNo`, `stepBody`, `stepTitle`, `eyebrow`, `headTitle`) — bez nowego pliku CSS.

---

## Task 1: Zależności + provider dat

**Files:**
- Modify: `frontend/package.json`
- Modify: `frontend/src/main.tsx`

**Interfaces:**
- Produces: dostępne `@mantine/dates` (`DatePickerInput`, `TimeInput`) z polską lokalizacją przez `DatesProvider`.

- [ ] **Step 1: Zainstaluj paczki**

Z katalogu `frontend/`:
```bash
npm install @mantine/dates dayjs
```
Oczekiwane: `@mantine/dates` w wersji zgodnej z `@mantine/core` (9.x) i `dayjs` w `dependencies`.

- [ ] **Step 2: Dodaj CSS dat i locale w `main.tsx`**

W `frontend/src/main.tsx` dodaj importy (po `@mantine/dropzone/styles.css`):
```tsx
import '@mantine/dates/styles.css';
import 'dayjs/locale/pl';
```
Dodaj import providera do istniejącego importu z `@mantine/dates` nie jest potrzebny dla CSS; provider importujemy osobno:
```tsx
import { DatesProvider } from '@mantine/dates';
```

- [ ] **Step 3: Owiń aplikację w `DatesProvider`**

W `main.tsx` zmień drzewo tak, by `DatesProvider` był wewnątrz `MantineProvider`, obejmując `Notifications` + `AuthProvider`:
```tsx
    <MantineProvider theme={theme}>
      <DatesProvider settings={{ locale: 'pl', firstDayOfWeek: 1 }}>
        <Notifications position="top-center" autoClose={6000} />
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </DatesProvider>
    </MantineProvider>
```

- [ ] **Step 4: Weryfikacja**

Z `frontend/`:
```bash
npx tsc -b && npm run lint
```
Oczekiwane: PASS (exit 0). Uruchom `npm run dev` i potwierdź, że aplikacja startuje bez błędów konsoli.

---

## Task 2: Klucze i18n wydarzeń

**Files:**
- Modify: `frontend/src/core/locale/locale.ts` (blok `account.events`, kończy się ok. linii 295)

**Interfaces:**
- Produces: klucze `account.events.addCta` oraz `account.events.form.*` używane w Task 4–6.

- [ ] **Step 1: Dodaj klucze**

W `locale.ts`, w obiekcie `events:` pod `account` (po istniejącym kluczu `empty: {…}`, przed zamykającym `},` bloku `events`), dodaj `addCta` i `form`:
```ts
      addCta: "Dodaj wydarzenie",
      form: {
        eyebrow: "Nowe wydarzenie",
        titleHtml: "Zaproś sąsiadów na <em>wydarzenie</em>",
        lead: "Dzień otwarty, zbiory, targ — opisz, co się wydarzy w gospodarstwie.",
        sections: {
          basics: "Podstawy",
          photo: "Zdjęcie",
          when: "Termin",
          schedule: "Harmonogram",
        },
        fields: {
          name: "Nazwa wydarzenia",
          namePlaceholder: "np. Dzień otwarty w sadzie",
          description: "Opis wydarzenia",
          date: "Data wydarzenia",
          datePlaceholder: "Wybierz datę",
          timeFrom: "Godzina od",
          timeTo: "Godzina do",
        },
        schedule: {
          modeTimed: "Godzinowy",
          modeLoose: "Luźny",
          add: "Dodaj pozycję",
          itemPlaceholder: "np. Kiełbasa z ogniska",
          timeAria: "Godzina pozycji",
          remove: "Usuń pozycję",
        },
        save: "Zapisz wydarzenie",
        cancel: "Anuluj",
      },
```

- [ ] **Step 2: Weryfikacja**

```bash
npx tsc -b && npm run lint
```
Oczekiwane: PASS.

---

## Task 3: Prop `max` w uploaderze zdjęć

**Files:**
- Modify: `frontend/src/components/OfferPhotosUploader/useOfferPhotosUploader.ts`
- Modify: `frontend/src/components/OfferPhotosUploader/OfferPhotosUploader.tsx`

**Interfaces:**
- Produces: `OfferPhotosUploader` przyjmuje opcjonalny `max?: number` (domyślnie 3); przy `max===1` brak gwiazdki „główne".
- Consumes (Task 6): `<OfferPhotosUploader value={…} onChange={…} max={1} />`.

- [ ] **Step 1: Dodaj `max` do hooka**

W `useOfferPhotosUploader.ts` zmień sygnaturę i użycia `MAX` na parametr `max` (stała `MAX = 3` zostaje jako domyślna):
```ts
export const useOfferPhotosUploader = ({
  value,
  onChange,
  max = MAX,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
}) => {
  const { tk } = useTk();
  const [busy, setBusy] = useState(false);
  const remaining = max - value.length;
```
oraz w `handleDrop`:
```ts
    const batch = files.slice(0, max - value.length);
```
i w zwrotce zamień `MAX` na `max`:
```ts
  return { busy, remaining, handleDrop, handleReject, setMain, remove, MAX: max };
```

- [ ] **Step 2: Dodaj `max` do komponentu i ukryj gwiazdkę dla jednego zdjęcia**

W `OfferPhotosUploader.tsx`:
```tsx
export const OfferPhotosUploader = ({
  value,
  onChange,
  disabled = false,
  max,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  disabled?: boolean;
  max?: number;
}) => {
  const { t } = useTranslation();
  const single = max === 1;
  const { busy, remaining, handleDrop, handleReject, setMain, remove } = useOfferPhotosUploader({
    value,
    onChange,
    max,
  });
```
W mapowaniu zdjęć owiń przycisk z gwiazdką warunkiem `!single`:
```tsx
            {!single && (
              <ActionIcon
                size="sm"
                radius="xl"
                variant="filled"
                color={i === 0 ? 'tomato' : 'gray'}
                pos="absolute"
                top={4}
                left={4}
                aria-label={t('offers.form.photos.setMain')}
                onClick={() => setMain(url)}
              >
                <Star size={14} fill={i === 0 ? 'currentColor' : 'none'} />
              </ActionIcon>
            )}
```
(reszta komponentu bez zmian; istniejące użycie w `OfferForm` nie podaje `max` → domyślnie 3).

- [ ] **Step 3: Weryfikacja**

```bash
npx tsc -b && npm run lint && npm test
```
Oczekiwane: PASS (istniejące testy ofert dalej zielone).

---

## Task 4: Hook `useEventForm` (TDD)

**Files:**
- Create: `frontend/src/pages/Account/events/useEventForm.ts`
- Test: `frontend/src/pages/Account/events/__test/useEventForm.test.ts`

**Interfaces:**
- Produces:
  - Stałe: `NAME_MAX = 120`, `DESCRIPTION_MAX = 1000`, `SCHEDULE_MAX = 10`.
  - Typy: `ScheduleMode = 'timed' | 'loose'`, `ScheduleItem = { time: string; text: string }`, `EventFormValues`.
  - `useEventForm()` → `{ form: UseFormReturnType<EventFormValues>, canAddScheduleItem: boolean, addScheduleItem(): void, removeScheduleItem(index: number): void, setScheduleMode(mode: ScheduleMode): void, submit(): void, NAME_MAX, DESCRIPTION_MAX, SCHEDULE_MAX }`.
- Consumes (Task 5, 6): powyższe z `EventForm`/`ScheduleEditor`.

- [ ] **Step 1: Napisz test (failing)**

`frontend/src/pages/Account/events/__test/useEventForm.test.ts`:
```ts
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SCHEDULE_MAX, useEventForm } from '../useEventForm';

describe('useEventForm', () => {
  it('startuje z jedną pustą pozycją i trybem godzinowym', () => {
    const { result } = renderHook(() => useEventForm());
    expect(result.current.form.values.schedule).toHaveLength(1);
    expect(result.current.form.values.schedule[0]).toEqual({ time: '', text: '' });
    expect(result.current.form.values.scheduleMode).toBe('timed');
    expect(result.current.canAddScheduleItem).toBe(true);
  });

  it('dodaje pozycje do limitu i blokuje powyżej', () => {
    const { result } = renderHook(() => useEventForm());
    for (let i = 1; i < SCHEDULE_MAX; i++) act(() => result.current.addScheduleItem());
    expect(result.current.form.values.schedule).toHaveLength(SCHEDULE_MAX);
    expect(result.current.canAddScheduleItem).toBe(false);
    act(() => result.current.addScheduleItem());
    expect(result.current.form.values.schedule).toHaveLength(SCHEDULE_MAX);
  });

  it('usuwa pozycję po indeksie', () => {
    const { result } = renderHook(() => useEventForm());
    act(() => result.current.addScheduleItem());
    act(() => result.current.form.setFieldValue('schedule.1.text', 'B'));
    act(() => result.current.removeScheduleItem(0));
    expect(result.current.form.values.schedule).toHaveLength(1);
    expect(result.current.form.values.schedule[0].text).toBe('B');
  });

  it('przełączenie trybu zachowuje wpisane opisy', () => {
    const { result } = renderHook(() => useEventForm());
    act(() => result.current.form.setFieldValue('schedule.0.text', 'Otwarcie'));
    act(() => result.current.setScheduleMode('loose'));
    expect(result.current.form.values.scheduleMode).toBe('loose');
    expect(result.current.form.values.schedule[0].text).toBe('Otwarcie');
  });
});
```

- [ ] **Step 2: Uruchom test — ma nie przejść**

```bash
npm test -- useEventForm
```
Oczekiwane: FAIL (`Cannot find module '../useEventForm'`).

- [ ] **Step 3: Zaimplementuj hook**

`frontend/src/pages/Account/events/useEventForm.ts`:
```ts
import { useForm, type UseFormReturnType } from '@mantine/form';

// Limity współdzielone z widokiem (maxLength + liczniki + twardy limit pozycji).
export const NAME_MAX = 120;
export const DESCRIPTION_MAX = 1000;
export const SCHEDULE_MAX = 10;

export type ScheduleMode = 'timed' | 'loose';

/** Pozycja harmonogramu. `time` ('HH:MM') używane tylko w trybie 'timed'. */
export interface ScheduleItem {
  time: string;
  text: string;
}

export interface EventFormValues {
  name: string;
  description: string; // HTML z edytora
  photos: string[]; // 0..1 elementu (uploader z max=1)
  date: string | null; // Mantine 9: DatePickerInput zwraca string 'YYYY-MM-DD'
  timeFrom: string; // 'HH:MM'
  timeTo: string; // 'HH:MM'
  scheduleMode: ScheduleMode;
  schedule: ScheduleItem[];
}

const emptyItem = (): ScheduleItem => ({ time: '', text: '' });

const INITIAL: EventFormValues = {
  name: '',
  description: '',
  photos: [],
  date: null,
  timeFrom: '',
  timeTo: '',
  scheduleMode: 'timed',
  schedule: [emptyItem()],
};

/**
 * Logika formularza wydarzenia (widok: EventForm). Trzyma stan przez @mantine/form;
 * harmonogram to lista pozycji z twardym limitem SCHEDULE_MAX. `submit` to na razie
 * zaślepka — wysyłkę do API dorobimy w osobnym etapie.
 */
export const useEventForm = () => {
  const form = useForm<EventFormValues>({ mode: 'controlled', initialValues: INITIAL });

  const canAddScheduleItem = form.values.schedule.length < SCHEDULE_MAX;

  const addScheduleItem = () => {
    if (form.values.schedule.length >= SCHEDULE_MAX) return;
    form.insertListItem('schedule', emptyItem());
  };

  const removeScheduleItem = (index: number) => form.removeListItem('schedule', index);

  // Przełączenie trybu nie kasuje opisów — w trybie 'loose' godziny po prostu nie są renderowane.
  const setScheduleMode = (mode: ScheduleMode) => form.setFieldValue('scheduleMode', mode);

  const submit = () => {
    // TODO (osobny etap): walidacja + wysyłka do API.
  };

  return {
    form,
    canAddScheduleItem,
    addScheduleItem,
    removeScheduleItem,
    setScheduleMode,
    submit,
    NAME_MAX,
    DESCRIPTION_MAX,
    SCHEDULE_MAX,
  };
};

// Typ formularza (do propsów ScheduleEditor) — nazwany inaczej niż komponent EventForm, by uniknąć kolizji.
export type EventFormApi = UseFormReturnType<EventFormValues>;
```

- [ ] **Step 4: Uruchom test — ma przejść**

```bash
npm test -- useEventForm
```
Oczekiwane: PASS (4 testy).

- [ ] **Step 5: Weryfikacja całości**

```bash
npx tsc -b && npm run lint
```
Oczekiwane: PASS.

---

## Task 5: `ScheduleEditor` (widok harmonogramu)

**Files:**
- Create: `frontend/src/pages/Account/events/ScheduleEditor.tsx`

**Interfaces:**
- Consumes: `EventFormApi` (typ z `useEventForm`), `ScheduleMode`.
- Produces: `<ScheduleEditor form canAdd onAdd onRemove onModeChange />`.

- [ ] **Step 1: Zaimplementuj komponent**

`frontend/src/pages/Account/events/ScheduleEditor.tsx`:
```tsx
import { useTranslation } from 'react-i18next';
import { ActionIcon, Button, Group, SegmentedControl, Stack, TextInput } from '@mantine/core';
import { TimeInput } from '@mantine/dates';
import { Plus, X } from 'lucide-react';
import type { EventFormApi, ScheduleMode } from './useEventForm';

/** Sekcja harmonogramu: przełącznik trybu (godzinowy/luźny) + lista pozycji (max w hooku). */
export const ScheduleEditor = ({
  form,
  canAdd,
  onAdd,
  onRemove,
  onModeChange,
}: {
  form: EventFormApi;
  canAdd: boolean;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onModeChange: (mode: ScheduleMode) => void;
}) => {
  const { t } = useTranslation();
  const timed = form.values.scheduleMode === 'timed';

  return (
    <Stack gap="sm">
      <SegmentedControl
        value={form.values.scheduleMode}
        onChange={(v) => onModeChange(v as ScheduleMode)}
        data={[
          { value: 'timed', label: t('account.events.form.schedule.modeTimed') },
          { value: 'loose', label: t('account.events.form.schedule.modeLoose') },
        ]}
      />

      <Stack gap="xs">
        {form.values.schedule.map((_, i) => (
          <Group key={i} gap="xs" wrap="nowrap" align="flex-start">
            {timed && (
              <TimeInput
                aria-label={t('account.events.form.schedule.timeAria')}
                w={110}
                {...form.getInputProps(`schedule.${i}.time`)}
              />
            )}
            <TextInput
              style={{ flex: 1 }}
              placeholder={t('account.events.form.schedule.itemPlaceholder')}
              {...form.getInputProps(`schedule.${i}.text`)}
            />
            <ActionIcon
              variant="subtle"
              color="gray"
              mt={4}
              aria-label={t('account.events.form.schedule.remove')}
              onClick={() => onRemove(i)}
            >
              <X size={16} />
            </ActionIcon>
          </Group>
        ))}
      </Stack>

      <Button
        variant="light"
        color="forest"
        radius="xl"
        leftSection={<Plus size={16} />}
        disabled={!canAdd}
        onClick={onAdd}
        style={{ alignSelf: 'flex-start' }}
      >
        {t('account.events.form.schedule.add')}
      </Button>
    </Stack>
  );
};
```

- [ ] **Step 2: Weryfikacja**

```bash
npx tsc -b && npm run lint
```
Oczekiwane: PASS.

---

## Task 6: `EventForm` (widok formularza)

**Files:**
- Create: `frontend/src/pages/Account/events/EventForm.tsx`

**Interfaces:**
- Consumes: `useEventForm` (+ stałe), `ScheduleEditor`, `OfferDescriptionEditor`, `OfferPhotosUploader` (`max`), `DatePickerInput`/`TimeInput`, klasy `OfferForm.module.css`.
- Produces: `EventForm` (default-less named export) montowany w trasie (Task 7).

- [ ] **Step 1: Zaimplementuj komponent**

`frontend/src/pages/Account/events/EventForm.tsx`:
```tsx
import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, Group, SimpleGrid, Stack, Text, TextInput } from '@mantine/core';
import { DatePickerInput, TimeInput } from '@mantine/dates';
import { OfferDescriptionEditor } from '../../../components/OfferDescriptionEditor';
import { OfferPhotosUploader } from '../../../components/OfferPhotosUploader';
import { ScheduleEditor } from './ScheduleEditor';
import { useEventForm, NAME_MAX, DESCRIPTION_MAX } from './useEventForm';
import classes from '../offer/OfferForm.module.css';

/** Numerowany krok formularza — estetyka jak w OfferForm (reuse stylów). */
const Step = ({ no, title, children }: { no: number; title: string; children: ReactNode }) => (
  <section className={classes.step}>
    <div className={classes.stepNo}>{no}</div>
    <div className={classes.stepBody}>
      <h2 className={classes.stepTitle}>{title}</h2>
      {children}
    </div>
  </section>
);

/** Formularz dodawania wydarzenia (widok). Logika w useEventForm; submit = stub. */
export const EventForm = () => {
  const { t } = useTranslation();
  const { form, canAddScheduleItem, addScheduleItem, removeScheduleItem, setScheduleMode, submit } =
    useEventForm();

  return (
    <Stack gap="lg" maw={720}>
      <div>
        <p className={classes.eyebrow}>{t('account.events.form.eyebrow')}</p>
        <h1 className={classes.headTitle}>
          <Trans i18nKey="account.events.form.titleHtml" components={{ em: <em /> }} />
        </h1>
        <Text c="dimmed">{t('account.events.form.lead')}</Text>
      </div>

      {/* Krok 1: Podstawy */}
      <Step no={1} title={t('account.events.form.sections.basics')}>
        <Stack gap="md">
          <TextInput
            label={
              <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                {t('account.events.form.fields.name')}
                <Text
                  component="span"
                  fz="xs"
                  fw={400}
                  c={form.values.name.length >= NAME_MAX ? 'tomato.7' : 'dimmed'}
                >
                  {form.values.name.length}/{NAME_MAX}
                </Text>
              </span>
            }
            placeholder={t('account.events.form.fields.namePlaceholder')}
            maxLength={NAME_MAX}
            {...form.getInputProps('name')}
          />
          <div>
            <Text fz="sm" fw={500} mb={4}>
              {t('account.events.form.fields.description')}
            </Text>
            <OfferDescriptionEditor
              value={form.values.description}
              onChange={(html) => form.setFieldValue('description', html)}
              limit={DESCRIPTION_MAX}
            />
          </div>
        </Stack>
      </Step>

      {/* Krok 2: Zdjęcie */}
      <Step no={2} title={t('account.events.form.sections.photo')}>
        <OfferPhotosUploader
          value={form.values.photos}
          onChange={(urls) => form.setFieldValue('photos', urls)}
          max={1}
        />
      </Step>

      {/* Krok 3: Termin */}
      <Step no={3} title={t('account.events.form.sections.when')}>
        <Stack gap="md">
          <DatePickerInput
            label={t('account.events.form.fields.date')}
            placeholder={t('account.events.form.fields.datePlaceholder')}
            valueFormat="D MMMM YYYY"
            {...form.getInputProps('date')}
          />
          <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md">
            <TimeInput
              label={t('account.events.form.fields.timeFrom')}
              {...form.getInputProps('timeFrom')}
            />
            <TimeInput
              label={t('account.events.form.fields.timeTo')}
              {...form.getInputProps('timeTo')}
            />
          </SimpleGrid>
        </Stack>
      </Step>

      {/* Krok 4: Harmonogram */}
      <Step no={4} title={t('account.events.form.sections.schedule')}>
        <ScheduleEditor
          form={form}
          canAdd={canAddScheduleItem}
          onAdd={addScheduleItem}
          onRemove={removeScheduleItem}
          onModeChange={setScheduleMode}
        />
      </Step>

      <Group justify="flex-end">
        <Button component={Link} to="/konto/wydarzenia" variant="default" radius="xl">
          {t('account.events.form.cancel')}
        </Button>
        <Button color="tomato" radius="xl" onClick={submit}>
          {t('account.events.form.save')}
        </Button>
      </Group>
    </Stack>
  );
};
```

- [ ] **Step 2: Weryfikacja typów dat (checkpoint)**

```bash
npx tsc -b
```
Oczekiwane: PASS. **Jeśli** `tsc` zgłosi niezgodność typu dla `DatePickerInput`/`getInputProps('date')` (np. zainstalowana wersja `@mantine/dates` oczekuje `Date` zamiast `string`), zmień w `useEventForm.ts` typ `date` na `Date | null` (i `INITIAL.date` zostaje `null`). Następnie ponów `tsc -b`.

- [ ] **Step 3: Weryfikacja**

```bash
npx tsc -b && npm run lint
```
Oczekiwane: PASS.

---

## Task 7: Trasa + przycisk „Dodaj wydarzenie"

**Files:**
- Modify: `frontend/src/core/router.tsx`
- Modify: `frontend/src/pages/Account/events/EventsPage.tsx`

**Interfaces:**
- Consumes: `EventForm` (Task 6), klucz `account.events.addCta` (Task 2).

- [ ] **Step 1: Dodaj import i trasę w `router.tsx`**

Dodaj import obok pozostałych z `pages/Account`:
```tsx
import { EventForm } from '../pages/Account/events/EventForm';
```
W dzieciach trasy `/konto`, tuż po obiekcie trasy `{ path: 'wydarzenia', element: <EventsPage /> }`, dodaj:
```tsx
      {
        path: 'wydarzenia/nowe',
        element: (
          <RequireFarmer>
            <EventForm />
          </RequireFarmer>
        ),
      },
```

- [ ] **Step 2: Dodaj przycisk w `EventsPage.tsx`**

W `EventsPage.tsx` dodaj importy:
```tsx
import { Button, Group, Stack, Tabs, Text, Title } from '@mantine/core';
import { Link } from 'react-router-dom';
import { CalendarX, Plus } from 'lucide-react';
```
Zamień nagłówkowy `<div>…</div>` (Title + lead) na układ z przyciskiem widocznym dla rolnika:
```tsx
      <Group justify="space-between" align="flex-start" wrap="nowrap">
        <div>
          <Title order={2} c="forest.9">
            {t('account.events.title')}
          </Title>
          <Text c="dimmed" mt={4}>
            {t('account.events.lead')}
          </Text>
        </div>
        {isFarmer && (
          <Button
            component={Link}
            to="/konto/wydarzenia/nowe"
            color="tomato"
            radius="xl"
            leftSection={<Plus size={16} />}
          >
            {t('account.events.addCta')}
          </Button>
        )}
      </Group>
```
(`isFarmer` jest już zwracane z `useEvents()`.)

- [ ] **Step 3: Weryfikacja**

```bash
npx tsc -b && npm run lint && npm test
```
Oczekiwane: PASS. Następnie `npm run dev`: w panelu rolnika `/konto/wydarzenia` widnieje przycisk „Dodaj wydarzenie" → prowadzi do `/konto/wydarzenia/nowe`; formularz renderuje 4 kroki, przełącznik trybu działa, dodawanie pozycji blokuje się na 10, kontrolki daty/godziny po polsku.

---

## Finalna weryfikacja

- [ ] Z `frontend/`: `npx tsc -b && npm run lint && npm test && npm run build` → wszystko PASS.
- [ ] Weryfikacja wizualna w przeglądarce (autor): pełen przepływ wejścia w formularz i interakcji.
- [ ] Commit — **po stronie autora** (Claude nie commituje).

## Uwagi wykonawcze

- Submit jest świadomą zaślepką — nie podłączamy API. Walidacja właściwa, wysyłka i lista 1:1 z ofertami oraz boks u klienta to osobne etapy (poza tym planem).
- `DatePickerInput`/`TimeInput` z Mantine 9 zwracają stringi; gdyby zainstalowana wersja różniła się typem daty, korekta jest opisana w Task 6 / Step 2.
