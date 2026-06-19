# Zarządzanie „Organizuję" — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: użyj superpowers:subagent-driven-development
> (rekomendowane) lub superpowers:executing-plans, żeby wykonać plan zadanie po zadaniu.
> Kroki używają checkboxów (`- [ ]`).

**Goal:** Zakładka „Organizuję" staje się listą zarządczą na wzór ofert — z edycją, ukrywaniem
(`hidden_at`) i twardym usuwaniem wydarzeń rolnika.

**Architecture:** Backend Express + mysql2 (surowy SQL) dokłada 5 tras pod `/api/events`
(GET/:id, PATCH/:id, PATCH hide/show, DELETE) — wszystkie z guardem własności w klauzuli SQL.
Front: nowy hook `useMyEvents` (wzór `useMyOffers`) + komponent listy `MyEventsList`, tryb edycji
w istniejącym `EventForm`/`useEventForm`.

**Tech Stack:** TypeScript, Express, mysql2, Zod, React, Mantine, react-i18next, Vitest.

## Global Constraints

- **Claude nie commituje.** Kroki „Checkpoint" = autor sprawdza i commituje ręcznie. Nie odpalać
  `git commit`/`git push`.
- **Funkcje strzałkowe** wszędzie (`const fn = () => {}`).
- **Testy w `__test/`** współlokowanych obok kodu.
- **Modale** używają `forestModalHeaderStyles` (`frontend/src/components/forestModalStyles.ts`).
- **i18n** centralnie w `frontend/src/core/locale/locale.ts`; żadnych tekstów na sztywno w JSX.
  Backend zwraca tylko klucze w kopercie; tłumaczy front.
- **Logika do hooków**, komponent renderuje.
- Guard własności **w SQL** (`AND organizer_id = :me`), nie tylko w API.
- Weryfikacja frontu: `tsc -b` (nie `tsc --noEmit`), `npm run lint`, `npm test`, `npm run build`.
- Audyt: `update` (edycja), `archive` (Ukryj), `restore` (Pokaż), `hard_delete` (Usuń).

---

### Task 1: Schemat `hidden_at` + rozszerzenie odczytu listy

**Files:**
- Modify: `backend/db/schema.sql` (tabela `events`)
- Modify: `backend/src/query/events/event_select.ts`
- Modify: `backend/src/query/events/list_my_events.ts`
- Test: `backend/src/query/events/__test/event_select.test.ts` (nowy — czysty mapper)

**Interfaces:**
- Produces: `EventListItem` z dodatkowymi `coverUrl: string | null`, `hidden: boolean`.
  `EventDbRow` z `coverUrl: string | null`, `hidden: 0 | 1`. Mapper `mapEventRow(r) → EventListItem`.

- [ ] **Step 1: Dodaj kolumnę `hidden_at` do tabeli `events`**

W `backend/db/schema.sql`, w `CREATE TABLE events`, po linii `schedule JSON NOT NULL …` dodaj:

```sql
  hidden_at     TIMESTAMP NULL DEFAULT NULL,                   -- NULL=widoczne; data=ukryte („Ukryj")
```

(Kolejność: przed `created_at`. Prod: `ALTER TABLE events ADD COLUMN hidden_at TIMESTAMP NULL DEFAULT NULL AFTER schedule;`.)

- [ ] **Step 2: Rozszerz `EventListItem`, `EventDbRow` i mapper w `event_select.ts`**

W `backend/src/query/events/event_select.ts`:

```ts
export interface EventListItem {
  id: number;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  locationName: string | null;
  organizerId: number;
  organizerName: string;
  coverUrl: string | null; // miniatura w karcie panelu
  hidden: boolean; // hidden_at IS NOT NULL
}

export interface EventDbRow extends RowDataPacket {
  id: number;
  title: string;
  description: string | null;
  eventDate: string;
  timeFrom: string | null;
  timeTo: string | null;
  organizerId: number;
  organizerName: string;
  coverUrl: string | null;
  hidden: 0 | 1; // mysql2 zwraca wynik (hidden_at IS NOT NULL) jako 0/1
}

export const mapEventRow = (r: EventDbRow): EventListItem => ({
  id: r.id,
  title: r.title,
  description: r.description,
  startsAt: `${r.eventDate}T${r.timeFrom ?? '00:00'}:00`,
  endsAt: r.timeTo ? `${r.eventDate}T${r.timeTo}:00` : null,
  locationName: null,
  organizerId: r.organizerId,
  organizerName: r.organizerName,
  coverUrl: r.coverUrl,
  hidden: Boolean(r.hidden),
});
```

- [ ] **Step 3: Rozszerz SELECT w `list_my_events.ts`**

W `backend/src/query/events/list_my_events.ts` dodaj do SELECT-a `e.cover_url` i wyrażenie `hidden`:

```ts
  const [rows] = await pool.execute<EventDbRow[]>(
    `SELECT e.id, e.title, e.description,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS eventDate,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            e.cover_url AS coverUrl,
            (e.hidden_at IS NOT NULL) AS hidden
       FROM events e
       JOIN users u ON u.id = e.organizer_id
      WHERE e.organizer_id = :me
      ORDER BY e.event_date ASC, e.id ASC`,
    { me: organizerId },
  );
  return rows.map(mapEventRow);
```

- [ ] **Step 4: Napisz test mappera (czysta funkcja, bez DB)**

Utwórz `backend/src/query/events/__test/event_select.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { mapEventRow, type EventDbRow } from '../event_select';

const row = (over: Partial<EventDbRow> = {}): EventDbRow =>
  ({
    id: 5, title: 'Dzień otwarty', description: null,
    eventDate: '2026-09-10', timeFrom: '10:00', timeTo: '14:00',
    organizerId: 1, organizerName: 'Gospodarstwo Testowe',
    coverUrl: null, hidden: 0, ...over,
  }) as EventDbRow;

describe('mapEventRow', () => {
  it('składa startsAt/endsAt i przenosi coverUrl', () => {
    const e = mapEventRow(row({ coverUrl: '/upload/1/a.webp' }));
    expect(e.startsAt).toBe('2026-09-10T10:00:00');
    expect(e.endsAt).toBe('2026-09-10T14:00:00');
    expect(e.coverUrl).toBe('/upload/1/a.webp');
    expect(e.hidden).toBe(false);
  });

  it('mapuje hidden=1 → true, brak time_to → endsAt null, brak time_from → 00:00', () => {
    const e = mapEventRow(row({ hidden: 1, timeFrom: null, timeTo: null }));
    expect(e.hidden).toBe(true);
    expect(e.startsAt).toBe('2026-09-10T00:00:00');
    expect(e.endsAt).toBeNull();
  });
});
```

- [ ] **Step 5: Uruchom test i `tsc -b`**

Run: `cd backend && npx vitest run src/query/events/__test/event_select.test.ts && npx tsc -b`
Expected: testy PASS, `tsc -b` bez błędów.

- [ ] **Step 6: Checkpoint (autor)** — przejrzyj zmianę schematu i odczytu; baza dev wymaga
  `ALTER TABLE` lub odtworzenia ze `schema.sql`. Autor commituje.

---

### Task 2: `get_my_event` + `GET /api/events/:id`

**Files:**
- Create: `backend/src/query/events/get_my_event.ts`
- Modify: `backend/src/routes/events_api.ts`

**Interfaces:**
- Consumes: `CreateEventInput` (kształt formularza), `pool`.
- Produces: `get_my_event(organizerId, eventId) → Promise<EventEditData | null>`, gdzie
  `EventEditData = { name; description: string | null; photos: string[]; date: string;
  timeFrom: string; timeTo: string; scheduleMode: 'timed'|'loose'; schedule: {time;text}[] }`.
  Trasa `GET /api/events/:id` → `ok('', EventEditData)` lub `404 fail('api.events.notFound')`.

- [ ] **Step 1: Utwórz `get_my_event.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Wydarzenie rolnika do formularza edycji (kształt zgodny z EventInput na froncie). */
export interface EventEditData {
  name: string;
  description: string | null;
  photos: string[];
  date: string; // 'YYYY-MM-DD'
  timeFrom: string; // '' gdy brak (EventInput.timeFrom to string)
  timeTo: string; // '' gdy brak
  scheduleMode: 'timed' | 'loose';
  schedule: { time: string; text: string }[];
}

interface DbRow extends RowDataPacket {
  title: string;
  description: string | null;
  coverUrl: string | null;
  date: string;
  timeFrom: string | null;
  timeTo: string | null;
  scheduleMode: 'timed' | 'loose';
  schedule: unknown; // mysql2 auto-parsuje kolumnę JSON; bywa stringiem przy starszych ustawieniach
}

const parseSchedule = (v: unknown): { time: string; text: string }[] => {
  const arr = typeof v === 'string' ? JSON.parse(v) : v;
  return Array.isArray(arr) ? (arr as { time: string; text: string }[]) : [];
};

/** Zwraca dane edycji własnego wydarzenia albo null (brak/cudze). */
export const get_my_event = async (
  organizerId: number,
  eventId: number,
): Promise<EventEditData | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT e.title, e.description, e.cover_url AS coverUrl,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS date,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.schedule_mode AS scheduleMode, e.schedule
       FROM events e
      WHERE e.id = :eventId AND e.organizer_id = :me
      LIMIT 1`,
    { eventId, me: organizerId },
  );
  const r = rows[0];
  if (!r) return null;
  return {
    name: r.title,
    description: r.description,
    photos: r.coverUrl ? [r.coverUrl] : [],
    date: r.date,
    timeFrom: r.timeFrom ?? '',
    timeTo: r.timeTo ?? '',
    scheduleMode: r.scheduleMode,
    schedule: parseSchedule(r.schedule),
  };
};
```

- [ ] **Step 2: Dodaj trasę `GET /api/events/:id`**

W `backend/src/routes/events_api.ts` dodaj import `import { get_my_event } from '../query/events/get_my_event.js';`
oraz trasę (przed `POST /`):

```ts
/** GET /api/events/:id — własne wydarzenie do edycji. */
eventsApi.get('/:id', ...farmerOnly, async (req, res) => {
  try {
    const data = await get_my_event(req.user!.id, Number(req.params.id));
    if (!data) return res.status(404).json(fail('api.events.notFound'));
    res.send(ok('', data));
  } catch (error) {
    logger.error('Błąd /events/:id (get)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

> Uwaga kolejności tras: `GET /mine` musi być zarejestrowane PRZED `GET /:id`, inaczej `/mine`
> trafi w `:id`. W pliku `/mine` jest już wyżej — zachowaj tę kolejność.

- [ ] **Step 3: `tsc -b` + ręczny curl**

Run: `cd backend && npx tsc -b`
Expected: bez błędów.
Ręcznie (po `npm run dev` i zalogowaniu jako rolnik): `GET /api/events/<własne_id>` → 200 z danymi;
`GET /api/events/<cudze_id>` → 404 `api.events.notFound`.

- [ ] **Step 4: Checkpoint (autor)** — przejrzyj i commituj.

---

### Task 3: `update_event` + `PATCH /api/events/:id`

**Files:**
- Create: `backend/src/query/events/update_event.ts`
- Modify: `backend/src/routes/events_api.ts`

**Interfaces:**
- Consumes: `CreateEventInput`, `CreateEventContext` (z `create_event.ts`), `createEventSchema`,
  `sanitizeOrNull`, `isOwnedPhotoUrl`, `validationFields`.
- Produces: `update_event(eventId, input, ctx) → Promise<ApiEnvelope<{id:number}|null>>`.
  Trasa `PATCH /api/events/:id`.

- [ ] **Step 1: Utwórz `update_event.ts`**

```ts
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { sanitizeOrNull } from '../offers/create_offer.js';
import type { CreateEventInput } from '../../config/schemas.js';
import type { CreateEventContext } from './create_event.js';

/** Aktualizuje własne wydarzenie (WHERE organizer_id). Brak/cudze → api.events.notFound. */
export const update_event = async (
  eventId: number,
  input: CreateEventInput,
  ctx: CreateEventContext,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    const description = sanitizeOrNull(input.description);
    const coverUrl = input.photos[0] ?? null;

    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE events SET
         title = :title, description = :description, cover_url = :coverUrl,
         event_date = :eventDate, time_from = :timeFrom, time_to = :timeTo,
         schedule_mode = :scheduleMode, schedule = :schedule
       WHERE id = :eventId AND organizer_id = :organizerId`,
      {
        title: input.name, description, coverUrl,
        eventDate: input.date, timeFrom: input.timeFrom, timeTo: input.timeTo,
        scheduleMode: input.scheduleMode, schedule: JSON.stringify(input.schedule),
        eventId, organizerId: ctx.organizerId,
      },
    );
    if (result.affectedRows === 0) return fail('api.events.notFound');

    try {
      await writeAudit({
        userId: ctx.organizerId, userEmail: ctx.userEmail,
        action: 'update', entityType: 'event', entityId: eventId,
        dataAfter: { id: eventId }, ip: ctx.ip, userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt update_event nieudany', { err: e, eventId });
    }

    return ok('api.events.updated', { id: eventId });
  } catch (error) {
    logger.error('Błąd update_event', { error });
    return fail('api.server.error');
  }
};
```

> Uwaga: `affectedRows = 0` w mysql2 oznacza też „brak zmian w wartościach". Tu jednak zawsze
> nadpisujemy komplet kolumn z formularza, więc realnie 0 = wiersz nie pasuje (brak/cudze).

- [ ] **Step 2: Dodaj trasę `PATCH /api/events/:id`**

W `events_api.ts` dodaj import `import { update_event } from '../query/events/update_event.js';`
oraz trasę:

```ts
/** PATCH /api/events/:id — edycja własnego wydarzenia. */
eventsApi.patch('/:id', ...farmerOnly, async (req, res) => {
  try {
    const result = createEventSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }
    const organizerId = req.user!.id;
    if (result.data.photos.length && result.data.photos.some((u) => !isOwnedPhotoUrl(u, organizerId))) {
      return res.status(400).json(fail('api.validation.event.photoOwnership'));
    }
    const envelope = await update_event(Number(req.params.id), result.data, {
      organizerId, userEmail: null, ip: req.ip, userAgent: req.get('user-agent'),
    });
    res.status(envelope.error ? (envelope.message === 'api.events.notFound' ? 404 : 400) : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /events/:id (patch)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 3: `tsc -b` + curl**

Run: `cd backend && npx tsc -b`
Ręcznie: PATCH własnego id z poprawnym body → 200 `api.events.updated`; z błędnym polem → 400
`fields`; PATCH cudzego id → 404 `api.events.notFound`.

- [ ] **Step 4: Checkpoint (autor).**

---

### Task 4: `set_event_hidden` + `PATCH /:id/hide` i `/:id/show`

**Files:**
- Create: `backend/src/query/events/set_event_hidden.ts`
- Modify: `backend/src/routes/events_api.ts`

**Interfaces:**
- Produces: `set_event_hidden(eventId, hidden: boolean, ctx) → Promise<ApiEnvelope<{id}|null>>`.
  Trasy `PATCH /api/events/:id/hide` i `/:id/show`.

- [ ] **Step 1: Utwórz `set_event_hidden.ts`**

```ts
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { CreateEventContext } from './create_event.js';

/** Ukrywa (hidden_at=NOW) lub pokazuje (NULL) własne wydarzenie. Brak/cudze → notFound. */
export const set_event_hidden = async (
  eventId: number,
  hidden: boolean,
  ctx: CreateEventContext,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `UPDATE events SET hidden_at = ${hidden ? 'NOW()' : 'NULL'}
        WHERE id = :eventId AND organizer_id = :organizerId`,
      { eventId, organizerId: ctx.organizerId },
    );
    if (result.affectedRows === 0) return fail('api.events.notFound');

    try {
      await writeAudit({
        userId: ctx.organizerId, userEmail: ctx.userEmail,
        action: hidden ? 'archive' : 'restore', entityType: 'event', entityId: eventId,
        dataAfter: { id: eventId, hidden }, ip: ctx.ip, userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt set_event_hidden nieudany', { err: e, eventId });
    }

    return ok(hidden ? 'api.events.hidden' : 'api.events.shown', { id: eventId });
  } catch (error) {
    logger.error('Błąd set_event_hidden', { error });
    return fail('api.server.error');
  }
};
```

> `hidden` jest typu `boolean` (nie wchodzi do SQL jako parametr) — `NOW()`/`NULL` wstawiamy
> warunkiem w stringu zapytania, więc nie ma ryzyka SQL-injection.

- [ ] **Step 2: Dodaj trasy hide/show + helper `ctxFrom`**

W `events_api.ts` dodaj import i helper (jeśli go nie ma) oraz dwie trasy:

```ts
import { set_event_hidden } from '../query/events/set_event_hidden.js';

const ctxFrom = (req: import('express').Request) => ({
  organizerId: req.user!.id, userEmail: null, ip: req.ip, userAgent: req.get('user-agent'),
});

/** PATCH /api/events/:id/hide — ukryj. */
eventsApi.patch('/:id/hide', ...farmerOnly, async (req, res) => {
  try {
    const envelope = await set_event_hidden(Number(req.params.id), true, ctxFrom(req));
    res.status(envelope.error ? 404 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /events/:id/hide', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/events/:id/show — pokaż. */
eventsApi.patch('/:id/show', ...farmerOnly, async (req, res) => {
  try {
    const envelope = await set_event_hidden(Number(req.params.id), false, ctxFrom(req));
    res.status(envelope.error ? 404 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /events/:id/show', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 3: `tsc -b` + curl**

Run: `cd backend && npx tsc -b`
Ręcznie: hide własnego id → 200 `api.events.hidden`, w bazie `hidden_at` ustawione; show → 200
`api.events.shown`, `hidden_at` = NULL; hide cudzego → 404.

- [ ] **Step 4: Checkpoint (autor).**

---

### Task 5: `delete_event` + `DELETE /api/events/:id`

**Files:**
- Create: `backend/src/query/events/delete_event.ts`
- Modify: `backend/src/routes/events_api.ts`

**Interfaces:**
- Produces: `delete_event(eventId, ctx) → Promise<ApiEnvelope<null>>`. Trasa `DELETE /api/events/:id`.

- [ ] **Step 1: Utwórz `delete_event.ts`**

```ts
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import type { CreateEventContext } from './create_event.js';

/** Twarde usunięcie własnego wydarzenia. Brak/cudze → api.events.notFound. */
export const delete_event = async (
  eventId: number,
  ctx: CreateEventContext,
): Promise<ApiEnvelope<null>> => {
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      `DELETE FROM events WHERE id = :eventId AND organizer_id = :organizerId`,
      { eventId, organizerId: ctx.organizerId },
    );
    if (result.affectedRows === 0) return fail('api.events.notFound');

    try {
      await writeAudit({
        userId: ctx.organizerId, userEmail: ctx.userEmail,
        action: 'hard_delete', entityType: 'event', entityId: eventId,
        ip: ctx.ip, userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt delete_event nieudany', { err: e, eventId });
    }

    return ok('api.events.deleted');
  } catch (error) {
    logger.error('Błąd delete_event', { error });
    return fail('api.server.error');
  }
};
```

- [ ] **Step 2: Dodaj trasę `DELETE /api/events/:id`**

W `events_api.ts` dodaj import `import { delete_event } from '../query/events/delete_event.js';`
oraz trasę:

```ts
/** DELETE /api/events/:id — twarde usunięcie. */
eventsApi.delete('/:id', ...farmerOnly, async (req, res) => {
  try {
    const envelope = await delete_event(Number(req.params.id), ctxFrom(req));
    res.status(envelope.error ? 404 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /events/:id (delete)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 3: `tsc -b` + curl**

Run: `cd backend && npx tsc -b`
Ręcznie: DELETE własnego id → 200 `api.events.deleted`, wiersz znika; DELETE cudzego → 404.

- [ ] **Step 4: Checkpoint (autor).**

---

### Task 6: Front — typ `MyEvent` + wywołania API

**Files:**
- Modify: `frontend/src/types/models.ts`
- Modify: `frontend/src/api/events.ts`

**Interfaces:**
- Produces: typ `MyEvent` = `Event` + `coverUrl: string|null` + `hidden: boolean`.
  `EventEditData = EventInput`. Funkcje: `getMyEvents(): Promise<MyEvent[]>`,
  `getMyEvent(id): Promise<EventEditData>`, `updateEvent(id, input): Promise<ApiEnvelope<{id}>>`,
  `hideEvent(id)`, `showEvent(id)`, `deleteEvent(id)`.

- [ ] **Step 1: Dodaj typ `MyEvent` w `models.ts`**

Po definicji `interface Event { … }` dodaj:

```ts
/** Wydarzenie na liście „Organizuję" (panel rolnika) — Event + dane zarządcze. */
export interface MyEvent extends Event {
  coverUrl: string | null;
  hidden: boolean;
}
```

- [ ] **Step 2: Rozszerz `api/events.ts`**

```ts
import { apiGet, apiPost, apiSend } from './client';
import type { Event, MyEvent } from '../types/models';

export interface EventInput {
  name: string;
  description: string;
  photos: string[];
  date: string | null;
  timeFrom: string;
  timeTo: string;
  scheduleMode: 'timed' | 'loose';
  schedule: { time: string; text: string }[];
}

/** Kształt danych edycji z backendu (zgodny z formularzem). */
export type EventEditData = EventInput;

export const createEvent = (input: EventInput) => apiPost<{ id: number }>('/api/events', input);
export const getMyEvents = () => apiGet<MyEvent[]>('/api/events/mine');
export const getMyEvent = (id: number) => apiGet<EventEditData>(`/api/events/${id}`);
export const updateEvent = (id: number, input: EventInput) =>
  apiSend<{ id: number }>('PATCH', `/api/events/${id}`, input);
export const hideEvent = (id: number) => apiSend('PATCH', `/api/events/${id}/hide`);
export const showEvent = (id: number) => apiSend('PATCH', `/api/events/${id}/show`);
export const deleteEvent = (id: number) => apiSend<null>('DELETE', `/api/events/${id}`);
```

> `EventEditData = EventInput` ma `date: string | null`; backend zawsze zwraca string (data wymagana),
> ale typ pasuje do `EventFormValues.date`. Godziny przychodzą jako `''` gdy puste (Task 2).

- [ ] **Step 3: `tsc -b`**

Run: `cd frontend && npx tsc -b`
Expected: bez błędów.

- [ ] **Step 4: Checkpoint (autor).**

---

### Task 7: Tryb edycji w `useEventForm`

**Files:**
- Modify: `frontend/src/pages/Account/events/useEventForm.ts`
- Modify: `frontend/src/pages/Account/events/__test/useEventForm.test.ts`

**Interfaces:**
- Consumes: `getMyEvent`, `updateEvent`, `createEvent` z `api/events`; `useParams`.
- Produces: hook zwraca dodatkowo `isEdit: boolean`, `loadingEdit: boolean`. `submit` używa
  `updateEvent(id, …)` w trybie edycji, `createEvent(…)` przy tworzeniu.

- [ ] **Step 1: Napisz test gałęzi edycji (TDD)**

W `frontend/src/pages/Account/events/__test/useEventForm.test.ts` dodaj test, że przy obecnym
`id` w trasie hook ładuje dane i `submit` woła `updateEvent`. Mockujemy moduł API i router:

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useParams: () => ({ id: '7' }),
}));
const getMyEvent = vi.fn();
const updateEvent = vi.fn();
const createEvent = vi.fn();
vi.mock('../../../../api/events', () => ({
  getMyEvent: (...a: unknown[]) => getMyEvent(...a),
  updateEvent: (...a: unknown[]) => updateEvent(...a),
  createEvent: (...a: unknown[]) => createEvent(...a),
}));
vi.mock('@mantine/notifications', () => ({ notifications: { show: vi.fn() } }));

import { useEventForm } from '../useEventForm';

const EDIT = {
  name: 'Edytowane', description: '', photos: [], date: '2026-09-10',
  timeFrom: '10:00', timeTo: '', scheduleMode: 'timed' as const, schedule: [],
};

describe('useEventForm (tryb edycji)', () => {
  beforeEach(() => {
    getMyEvent.mockReset().mockResolvedValue(EDIT);
    updateEvent.mockReset().mockResolvedValue({ message: 'api.events.updated', error: false, data: { id: 7 } });
    createEvent.mockReset();
    mockNavigate.mockReset();
  });

  it('ładuje dane wydarzenia i wystawia isEdit', async () => {
    const { result } = renderHook(() => useEventForm());
    await waitFor(() => expect(result.current.isEdit).toBe(true));
    await waitFor(() => expect(result.current.form.values.name).toBe('Edytowane'));
    expect(getMyEvent).toHaveBeenCalledWith(7);
  });

  it('submit w trybie edycji woła updateEvent, nie createEvent', async () => {
    const { result } = renderHook(() => useEventForm());
    await waitFor(() => expect(result.current.form.values.name).toBe('Edytowane'));
    await act(async () => { await result.current.submit(); });
    expect(updateEvent).toHaveBeenCalledWith(7, expect.objectContaining({ name: 'Edytowane' }));
    expect(createEvent).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/konto/wydarzenia');
  });
});
```

- [ ] **Step 2: Uruchom test — ma FAIL**

Run: `cd frontend && npx vitest run src/pages/Account/events/__test/useEventForm.test.ts`
Expected: FAIL (`isEdit` undefined / `getMyEvent` nie wołane — hook nie zna trybu edycji).

- [ ] **Step 3: Zaimplementuj tryb edycji w `useEventForm.ts`**

Dodaj importy i logikę (zmiany względem obecnego pliku):

```ts
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
// …istniejące importy…
import { createEvent, updateEvent, getMyEvent } from '../../../api/events';
```

W ciele hooka, zaraz po `const form = useForm…`:

```ts
  const params = useParams();
  const editId = params.id ? Number(params.id) : null;
  const isEdit = editId !== null;
  const [loadingEdit, setLoadingEdit] = useState(isEdit);

  // Tryb edycji: pobierz dane i wlej do formularza. setValues nadpisuje też schedule/photos.
  useEffect(() => {
    if (editId === null) return;
    let cancelled = false;
    void (async () => {
      try {
        const data = await getMyEvent(editId);
        if (!cancelled) form.setValues({ ...data, date: data.date });
      } catch (e) {
        if (!cancelled && e instanceof ApiError) {
          notifications.show({ color: 'red', message: tk(e.message) });
          navigate('/konto/wydarzenia');
        }
      } finally {
        if (!cancelled) setLoadingEdit(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);
```

W `submit`, podmień wywołanie tworzenia na rozgałęzienie:

```ts
      const payload = {
        name: form.values.name, description: form.values.description, photos: form.values.photos,
        date: form.values.date, timeFrom: form.values.timeFrom, timeTo: form.values.timeTo,
        scheduleMode: form.values.scheduleMode, schedule: form.values.schedule,
      };
      const res = isEdit ? await updateEvent(editId!, payload) : await createEvent(payload);
```

W zwracanym obiekcie hooka dodaj `isEdit, loadingEdit`.

- [ ] **Step 4: Uruchom test — ma PASS**

Run: `cd frontend && npx vitest run src/pages/Account/events/__test/useEventForm.test.ts`
Expected: PASS (oba testy + istniejące).

- [ ] **Step 5: `tsc -b`**

Run: `cd frontend && npx tsc -b`
Expected: bez błędów (uwaga: `editId!` w `submit` jest bezpieczne, bo `isEdit` to `editId !== null`).

- [ ] **Step 6: Checkpoint (autor).**

---

### Task 8: Trasa edycji w routerze + użycie `loadingEdit` w `EventForm`

**Files:**
- Modify: `frontend/src/core/router.tsx`
- Modify: `frontend/src/pages/Account/events/EventForm.tsx`

**Interfaces:**
- Consumes: `useEventForm().isEdit/loadingEdit`.

- [ ] **Step 1: Dodaj trasę `wydarzenia/:id/edytuj`**

W `frontend/src/core/router.tsx`, w `children` trasy `/konto`, po bloku `wydarzenia/nowe`:

```tsx
      {
        path: 'wydarzenia/:id/edytuj',
        element: (
          <RequireFarmer>
            <EventForm />
          </RequireFarmer>
        ),
      },
```

- [ ] **Step 2: W `EventForm` pokaż loader podczas wczytywania edycji + tytuł zależny od trybu**

W `EventForm.tsx` pobierz z hooka `isEdit, loadingEdit` i na górze widoku, gdy `loadingEdit`,
wyrenderuj loader zamiast formularza:

```tsx
  const { form, /* … */ isEdit, loadingEdit } = useEventForm();

  if (loadingEdit) {
    return (
      <Center py="xl">
        <Loader color="tomato.6" />
      </Center>
    );
  }
```

Nagłówek formularza (tytuł sekcji) użyj klucza zależnego od `isEdit`
(`t(isEdit ? 'account.events.form.editTitle' : 'account.events.form.title')` — jeśli formularz
ma własny tytuł; jeśli nie ma, pomiń ten fragment). Dołóż importy `Center, Loader` z `@mantine/core`.

- [ ] **Step 3: `tsc -b` + build**

Run: `cd frontend && npx tsc -b && npm run build`
Expected: bez błędów.

- [ ] **Step 4: Checkpoint (autor)** — wejdź na `/konto/wydarzenia/<id>/edytuj`, sprawdź prefill.

---

### Task 9: Hook `useMyEvents` + klucze `api.events.*`

**Files:**
- Create: `frontend/src/pages/Account/events/useMyEvents.ts`
- Modify: `frontend/src/core/locale/locale.ts` (sekcja `api.events`)

**Interfaces:**
- Consumes: `getMyEvents, hideEvent, showEvent, deleteEvent`, `ApiError`.
- Produces: `useMyEvents() → { events: MyEvent[]; loading; errorKey; reload; hide; show; remove }`.

- [ ] **Step 1: Dodaj klucze komunikatów API w `locale.ts`**

W obiekcie pod `api.events` (gdzie jest `created`) dodaj:

```ts
      created: "Wydarzenie zostało zapisane.",
      updated: "Zmiany zostały zapisane.",
      hidden: "Wydarzenie ukryte.",
      shown: "Wydarzenie znów widoczne.",
      deleted: "Wydarzenie zostało usunięte.",
      notFound: "Nie znaleziono wydarzenia.",
```

- [ ] **Step 2: Utwórz `useMyEvents.ts` (wzór `useMyOffers`)**

```ts
import { useCallback, useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { deleteEvent, getMyEvents, hideEvent, showEvent } from '../../../api/events';
import { ApiError } from '../../../api/client';
import type { MyEvent } from '../../../types/models';

const errKey = (e: unknown) => (e instanceof ApiError ? e.message : 'api.server.error');

/** Wydarzenia rolnika („Organizuję") + akcje ukryj/pokaż/usuń. Widok: MyEventsList. */
export const useMyEvents = () => {
  const { t } = useTranslation();
  const [events, setEvents] = useState<MyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const data = await getMyEvents();
        if (!cancelled) { setEvents(data); setErrorKey(null); }
      } catch (e) {
        if (!cancelled) setErrorKey(errKey(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    try { setEvents(await getMyEvents()); setErrorKey(null); }
    catch (e) { setErrorKey(errKey(e)); }
    finally { setLoading(false); }
  }, []);

  const runAction = useCallback(
    async (action: () => Promise<{ message: string }>) => {
      try {
        const res = await action();
        const msg = t(res.message as never);
        if (msg) notifications.show({ color: 'green', message: msg });
        await reload();
      } catch (e) {
        notifications.show({ color: 'red', message: t(errKey(e) as never) });
        throw e;
      }
    },
    [reload, t],
  );

  const hide = useCallback((id: number) => runAction(() => hideEvent(id)), [runAction]);
  const show = useCallback((id: number) => runAction(() => showEvent(id)), [runAction]);
  const remove = useCallback((id: number) => runAction(() => deleteEvent(id)), [runAction]);

  return { events, loading, errorKey, reload, hide, show, remove };
};
```

- [ ] **Step 3: `tsc -b`**

Run: `cd frontend && npx tsc -b`
Expected: bez błędów.

- [ ] **Step 4: Checkpoint (autor).**

---

### Task 10: Komponent `MyEventsList` (karta B + akcje) + podpięcie w `EventsPage` + i18n etykiet

**Files:**
- Create: `frontend/src/pages/Account/events/MyEventsList.tsx`
- Modify: `frontend/src/pages/Account/events/EventsPage.tsx`
- Modify: `frontend/src/pages/Account/events/useEvents.ts`
- Modify: `frontend/src/core/locale/locale.ts` (sekcja `account.events.list`)

**Interfaces:**
- Consumes: `useMyEvents`, `MyEvent`, `forestModalHeaderStyles`, `formatDateTime`, `assetUrl/thumbUrlOf`.

- [ ] **Step 1: Dodaj etykiety `account.events.list.*` w `locale.ts`**

W sekcji `account.events` dodaj klucz `list`:

```ts
      list: {
        edit: "Edytuj",
        hide: "Ukryj",
        show: "Pokaż",
        delete: "Usuń",
        cancel: "Anuluj",
        hiddenBadge: "Ukryte",
        hideConfirm: {
          title: "Ukryć wydarzenie?",
          body: "Ukryte wydarzenie zniknie z publicznej listy, ale zostanie w Twoim panelu. Możesz je później pokazać.",
          confirm: "Ukryj",
        },
        deleteConfirm: {
          title: "Usunąć wydarzenie?",
          body: "Tej operacji nie można cofnąć — wydarzenie zostanie trwale usunięte.",
          confirm: "Usuń",
        },
      },
```

- [ ] **Step 2: Utwórz `MyEventsList.tsx` (lista + karta zarządcza + modale)**

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Alert, Badge, Button, Card, Center, Group, Image, Loader, Modal, Stack, Text,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { Eye, EyeOff, SquarePen, Trash2 } from 'lucide-react';
import { CalendarCheck } from 'lucide-react';
import { useMyEvents } from './useMyEvents';
import type { MyEvent } from '../../../types/models';
import { formatDateTime } from '../../../core/format/datetime';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import { forestModalHeaderStyles } from '../../../components/forestModalStyles';

/** Modal potwierdzenia (Ukryj/Usuń) — wspólny zielony nagłówek. */
const ConfirmModal = ({
  opened, onClose, title, body, confirmLabel, confirmColor, loading, onConfirm,
}: {
  opened: boolean; onClose: () => void; title: string; body: string;
  confirmLabel: string; confirmColor: string; loading: boolean; onConfirm: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Modal opened={opened} onClose={onClose} title={title} centered radius="lg" size="sm"
      styles={forestModalHeaderStyles}>
      <Text fz="sm" c="dimmed">{body}</Text>
      <Group justify="flex-end" mt="lg">
        <Button variant="default" radius="xl" disabled={loading} onClick={onClose}>
          {t('account.events.list.cancel')}
        </Button>
        <Button color={confirmColor} radius="xl" loading={loading} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </Group>
    </Modal>
  );
};

const MyEventCard = ({
  event, onHide, onShow, onDelete,
}: {
  event: MyEvent;
  onHide: (id: number) => Promise<void>;
  onShow: (id: number) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) => {
  const { t } = useTranslation();
  const [hideOpen, hideModal] = useDisclosure(false);
  const [deleteOpen, deleteModal] = useDisclosure(false);
  const [busy, setBusy] = useState(false);

  const confirm = async (action: () => Promise<void>, close: () => void) => {
    setBusy(true);
    try { await action(); close(); } catch { /* błąd pokazany w hooku */ }
    finally { setBusy(false); }
  };

  return (
    <Card withBorder radius="lg" padding="md">
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
          {event.coverUrl && (
            <Image src={assetUrl(thumbUrlOf(event.coverUrl))} w={64} h={64} radius="md" fit="cover" />
          )}
          <div style={{ minWidth: 0 }}>
            <Text fw={600} c="forest.9" truncate>{event.title}</Text>
            {event.description && (
              <Text fz="sm" c="dimmed" lineClamp={2}>{event.description}</Text>
            )}
          </div>
        </Group>
        <Stack gap={4} align="flex-end" style={{ flexShrink: 0 }}>
          <Badge color="forest" variant="light" leftSection={<CalendarCheck size={12} />}>
            {formatDateTime(event.startsAt)}
          </Badge>
          {event.hidden && (
            <Badge color="gray" variant="outline" size="sm" tt="none" fw={500}>
              {t('account.events.list.hiddenBadge')}
            </Badge>
          )}
        </Stack>
      </Group>

      <Card.Section withBorder mt="md" p="xs">
        <Group gap={4} justify="flex-end" wrap="wrap">
          <Button component={Link} to={`/konto/wydarzenia/${event.id}/edytuj`}
            size="compact-sm" variant="subtle" color="forest.8" leftSection={<SquarePen size={16} />}>
            {t('account.events.list.edit')}
          </Button>
          {event.hidden ? (
            <Button size="compact-sm" variant="subtle" color="forest.8" loading={busy}
              leftSection={<Eye size={16} />}
              onClick={() => void confirm(() => onShow(event.id), () => {})}>
              {t('account.events.list.show')}
            </Button>
          ) : (
            <Button size="compact-sm" variant="subtle" color="forest.8"
              leftSection={<EyeOff size={16} />} onClick={hideModal.open}>
              {t('account.events.list.hide')}
            </Button>
          )}
          <Button size="compact-sm" variant="subtle" color="red"
            leftSection={<Trash2 size={16} />} onClick={deleteModal.open}>
            {t('account.events.list.delete')}
          </Button>
        </Group>
      </Card.Section>

      <ConfirmModal opened={hideOpen} onClose={hideModal.close}
        title={t('account.events.list.hideConfirm.title')}
        body={t('account.events.list.hideConfirm.body')}
        confirmLabel={t('account.events.list.hideConfirm.confirm')}
        confirmColor="forest.7" loading={busy}
        onConfirm={() => void confirm(() => onHide(event.id), hideModal.close)} />
      <ConfirmModal opened={deleteOpen} onClose={deleteModal.close}
        title={t('account.events.list.deleteConfirm.title')}
        body={t('account.events.list.deleteConfirm.body')}
        confirmLabel={t('account.events.list.deleteConfirm.confirm')}
        confirmColor="red" loading={busy}
        onConfirm={() => void confirm(() => onDelete(event.id), deleteModal.close)} />
    </Card>
  );
};

/** Lista „Organizuję" (zarządcza). Pusta lista renderuje EmptyState w EventsPage. */
export const MyEventsList = ({ emptyMessage }: { emptyMessage: string }) => {
  const { t } = useTranslation();
  const { events, loading, errorKey, hide, show, remove } = useMyEvents();

  if (loading) {
    return <Center py="xl"><Loader color="tomato.6" /></Center>;
  }
  if (errorKey) {
    return <Alert color="tomato" variant="light">{t(errorKey as never)}</Alert>;
  }
  if (events.length === 0) {
    return (
      <Card withBorder radius="lg" padding="xl" style={{ borderStyle: 'dashed' }}>
        <Text c="dimmed" ta="center" fz="sm">{emptyMessage}</Text>
      </Card>
    );
  }
  return (
    <Stack gap="sm">
      {events.map((e) => (
        <MyEventCard key={e.id} event={e} onHide={hide} onShow={show} onDelete={remove} />
      ))}
    </Stack>
  );
};
```

- [ ] **Step 3: Podłącz `MyEventsList` w `EventsPage` (zakładka „Organizuję")**

W `frontend/src/pages/Account/events/EventsPage.tsx`:
- usuń z `useEvents()` destrukturyzację `organized` (zostaje `isFarmer, attending, loading`);
- w `Tabs.Panel value="organized"` zamień `<EventList events={organized} … />` na
  `<MyEventsList emptyMessage={t('account.events.empty.organized')} />`;
- dodaj `import { MyEventsList } from './MyEventsList';`.

Loader strony (`loading ? <ListLoader/>`) dotyczy już tylko „Biorę udział"; `MyEventsList` ma własny
loader. Aby uniknąć podwójnego loadera, w `EventsPage` warunek `loading` może obejmować tylko
gałąź „Biorę udział" — najprościej: renderuj `Tabs` zawsze (bez zewnętrznego `loading ?`), bo
każda lista ma własny stan ładowania. Zmień strukturę na:

```tsx
  return (
    <Stack gap="lg" maw={760}>
      {/* nagłówek bez zmian */}
      {isFarmer ? (
        <Tabs defaultValue="organized" color="forest" keepMounted={false}>
          <Tabs.List mb="md">
            <Tabs.Tab value="organized">{t('account.events.tabs.organized')}</Tabs.Tab>
            <Tabs.Tab value="attending">{t('account.events.tabs.attending')}</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value="organized">
            <MyEventsList emptyMessage={t('account.events.empty.organized')} />
          </Tabs.Panel>
          <Tabs.Panel value="attending">
            {loading ? <ListLoader /> : (
              <EventList events={attending} showOrganizer
                emptyMessage={t('account.events.empty.attending')} />
            )}
          </Tabs.Panel>
        </Tabs>
      ) : (
        loading ? <ListLoader /> : (
          <EventList events={attending} showOrganizer
            emptyMessage={t('account.events.empty.attending')} />
        )
      )}
    </Stack>
  );
```

- [ ] **Step 4: Uprość `useEvents.ts` — tylko „Biorę udział"**

W `frontend/src/pages/Account/events/useEvents.ts` usuń `organized`/`getMyEvents` i zostaw
ładowanie `attending` (mock). Zwracaj `{ isFarmer, attending, loading }`:

```ts
import { useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import type { Event } from '../../../types/models';
import { fetchAttendingEvents } from '../../../api/__mocks/events.mock';
import { useRole } from '../../../core/auth/useRole';
import { useTk } from '../../../core/i18n/useTk';

/** „Biorę udział" (mock — Podsystem B). „Organizuję" obsługuje useMyEvents. */
export const useEvents = () => {
  const { isFarmer } = useRole();
  const { tk } = useTk();
  const [attending, setAttending] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const att = await fetchAttendingEvents();
        if (!cancelled) setAttending(att);
      } catch {
        if (!cancelled) notifications.show({ color: 'red', message: tk('api.server.error') });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [tk]);

  return { isFarmer, attending, loading };
};
```

- [ ] **Step 5: Weryfikacja frontu — komplet**

Run: `cd frontend && npx tsc -b && npm run lint && npm test && npm run build`
Expected: wszystko PASS.

- [ ] **Step 6: Checkpoint (autor — wizualnie)**

Zaloguj jako rolnik (`tester@prostozpola.local`), wejdź na „Organizuję":
- karta ma miniaturę (jeśli wydarzenie ma zdjęcie), badge daty, stopkę Edytuj/Ukryj/Usuń;
- „Ukryj" → modal (zielony nagłówek) → po potwierdzeniu badge „Ukryte", wydarzenie zostaje;
- „Pokaż" → wraca do widocznego;
- „Edytuj" → prefill formularza, zapis wraca na listę ze zmianami;
- „Usuń" → modal → po potwierdzeniu znika.
Autor commituje całość.

---

## Self-Review (wykonane przy pisaniu planu)

- **Pokrycie specu:** schemat `hidden_at` (T1) ✓; `GET/:id` (T2) ✓; `PATCH/:id` edycja (T3) ✓;
  hide/show (T4) ✓; delete (T5) ✓; front API + `MyEvent` (T6) ✓; tryb edycji formularza (T7) ✓;
  trasa edycji (T8) ✓; `useMyEvents` + `api.events.*` (T9) ✓; `MyEventsList` karta B + akcje +
  modale forest + `EventsPage`/`useEvents` + `account.events.list.*` (T10) ✓.
- **Brak placeholderów:** każdy krok ma realny kod/komendę.
- **Spójność typów:** `MyEvent` (T6) używany w `useMyEvents` (T9) i `MyEventsList` (T10);
  `EventEditData = EventInput` (T6) zwracane przez `getMyEvent` i wlewane `form.setValues` (T7);
  `set_event_hidden(id, boolean, ctx)` (T4) wołane przez hide/show; `CreateEventContext` re-używany
  w update/hide/delete (T3–T5).
- **Poza zakresem (zgodnie ze specem):** „Podgląd"/publiczna strona → zad. 2; walidacja
  opis/zdjęcie + placeholdery → zad. 4; uczestnictwo → zad. 3.
