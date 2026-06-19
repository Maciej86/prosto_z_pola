# „Biorę udział" — Plan implementacji

> **Dla wykonawców (agentów):** SUB-SKILL: użyj `superpowers:subagent-driven-development`
> (rekomendowane) albo `superpowers:executing-plans`, by realizować plan zadanie po zadaniu.
> Kroki używają checkboxów (`- [ ]`).

**Cel:** Umożliwić dołączanie do wydarzeń (także anonimowo), z licznikiem i podglądem ostatnich 5
uczestników na publicznej stronie oraz listą „Biorę udział" w panelu zalogowanego.

**Architektura:** Tabela `event_attendees` (zalogowany po `user_id`, anonim po `anon_token` z
localStorage). Publiczne endpointy join/leave z nowym middlewarem `optionalAuth`. Podsumowanie
uczestnictwa (count + ostatnich 5 + youAttend) doklejane do publicznych szczegółów wydarzenia.

**Tech stack:** Backend Express + mysql2 (surowy SQL) + Zod + TypeScript; frontend React + Mantine
+ i18next + Vitest.

## Global Constraints (z CLAUDE.md i specu — obowiązują w KAŻDYM zadaniu)

- **Funkcje strzałkowe** (`const fn = () => {}`), backend i front.
- **Testy w `__test/`** współlokowane; Vitest.
- **i18n centralnie** w `frontend/src/core/locale/locale.ts`; żadnych tekstów na sztywno w JSX;
  klucz główny modułu (tu: rozszerzamy istniejący `eventDetail.attend.*`).
- **Hooki oddzielają logikę od widoku** (komponent = prezentacja, `useCosTam` = logika/akcje).
- **Claude NIE commituje.** Każde zadanie kończy się weryfikacją; **commit robi autor po review.**
  Kroki „commit" w tym planie = sygnał „zadanie domknięte, do review", nie polecenie `git commit`.
- **Weryfikacja frontu:** `cd frontend && npx tsc -b && npx eslint src && npm test && npm run build`
  (`tsc --noEmit` NIE typuje src — używaj `tsc -b`).
- **Weryfikacja backendu:** `cd backend && npx tsc -b && npm test`.
- Odpowiedzi API w kopercie `ApiEnvelope` (`ok`/`fail`); `message` to KLUCZ tłumaczenia.
- Konto testowe (dev): rolnik `tester@prostozpola.local` / `Tester123!`, klient
  `klient@prostozpola.local` / `Klient123!`.

---

## Mapa plików

**Backend — nowe:**
- `backend/src/query/events/event_attendance.ts` — typ `AttendanceSummary`, mapper podglądu,
  `get_attendance_summary(eventId, userId, token)`.
- `backend/src/query/events/join_event.ts` — idempotentny insert.
- `backend/src/query/events/leave_event.ts` — delete.
- `backend/src/query/events/list_attending_events.ts` — lista wydarzeń usera.
- `backend/src/query/events/__test/event_attendance.test.ts`, `__test/attendance_token.test.ts`.
- `backend/src/middleware/__test/optional-auth.test.ts`.

**Backend — modyfikacje:**
- `backend/db/schema.sql` (+tabela `event_attendees`).
- `backend/src/middleware/require-auth.ts` (+`optionalAuth`).
- `backend/src/config/schemas.ts` (+`attendTokenSchema`).
- `backend/src/query/events/get_public_event.ts` (+pola uczestnictwa).
- `backend/src/routes/public_api.ts` (+POST/DELETE attendees, rozszerzony GET z `optionalAuth`).
- `backend/src/routes/events_api.ts` (+`GET /attending`).

**Frontend — nowe:**
- `frontend/src/core/anonToken.ts` + `__test/anonToken.test.ts`.
- `frontend/src/pages/Events/useEventAttend.ts`.

**Frontend — modyfikacje:**
- `frontend/src/types/models.ts` (`PublicEventDetail` +pola; typ podglądu uczestnika).
- `frontend/src/api/events.ts` (+`joinEvent`/`leaveEvent`/`getAttendingEvents`; `?token=` w GET).
- `frontend/src/pages/Events/usePublicEvent.ts` (przekazanie tokenu).
- `frontend/src/pages/Events/detail/EventAttend.tsx` (podpięcie + awatary).
- `frontend/src/pages/Account/events/useEvents.ts` (realne API zamiast mocka).
- `frontend/src/core/locale/locale.ts` (+klucze stanu przycisku).
- **Usuwany:** `frontend/src/api/__mocks/events.mock.ts`.

---

## Task 1: Tabela `event_attendees`

**Files:**
- Modify: `backend/db/schema.sql` (dopisać tabelę po `events`)
- DB dev: `prosto_z_pola_dev`

**Interfaces:**
- Produces: tabela `event_attendees(id, event_id, user_id, anon_token, created_at)`.

- [ ] **Step 1: Dopisz tabelę do `schema.sql`** (zaraz po definicji `events`)

```sql
-- Uczestnictwo w wydarzeniach („Biorę udział"). Zalogowany → user_id; anonim → anon_token
-- (uuid z localStorage). Dokładnie jedno z (user_id, anon_token) jest wypełnione (pilnuje aplikacja).
CREATE TABLE event_attendees (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id    BIGINT UNSIGNED NOT NULL,
  user_id     BIGINT UNSIGNED NULL,            -- zalogowany uczestnik (NULL = anonim)
  anon_token  CHAR(36)        NULL,            -- uuid v4 z localStorage (NULL = zalogowany)
  created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_attendees_event FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
  CONSTRAINT fk_attendees_user  FOREIGN KEY (user_id)  REFERENCES users  (id) ON DELETE CASCADE,
  -- MySQL: wiele NULL w UNIQUE = wartości różne, więc każdy unikat pilnuje „raz" tylko w swoim wariancie.
  UNIQUE KEY uq_attendees_user  (event_id, user_id),
  UNIQUE KEY uq_attendees_token (event_id, anon_token),
  KEY idx_attendees_event_created (event_id, created_at)  -- „ostatnich 5" + COUNT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

- [ ] **Step 2: Załóż tabelę w bazie dev**

Run:
```bash
mysql -uroot -pprogrupabase prosto_z_pola_dev < /dev/stdin <<'SQL'
CREATE TABLE event_attendees (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  anon_token CHAR(36) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_attendees_event FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
  CONSTRAINT fk_attendees_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  UNIQUE KEY uq_attendees_user (event_id, user_id),
  UNIQUE KEY uq_attendees_token (event_id, anon_token),
  KEY idx_attendees_event_created (event_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SQL
```

- [ ] **Step 3: Zweryfikuj**

Run: `mysql -uroot -pprogrupabase prosto_z_pola_dev -e "DESCRIBE event_attendees;"`
Expected: 5 kolumn (id, event_id, user_id, anon_token, created_at).

- [ ] **Step 4: Checkpoint do review** (commit: autor)

---

## Task 2: Middleware `optionalAuth`

**Files:**
- Modify: `backend/src/middleware/require-auth.ts`
- Test: `backend/src/middleware/__test/optional-auth.test.ts`

**Interfaces:**
- Produces: `optionalAuth(req, res, next)` — ustawia `req.user` gdy jest poprawny Bearer; przy
  braku/niepoprawnym tokenie NIE blokuje (woła `next()` bez `req.user`).

- [ ] **Step 1: Napisz failujący test**

```ts
// backend/src/middleware/__test/optional-auth.test.ts
import { describe, expect, it, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { optionalAuth } from '../require-auth';

const run = (authorization?: string) => {
  const req = { headers: authorization ? { authorization } : {} } as unknown as Request;
  const res = {} as Response;
  const next = vi.fn() as unknown as NextFunction;
  optionalAuth(req, res, next);
  return { req, next };
};

describe('optionalAuth', () => {
  it('brak nagłówka → next() i brak req.user', () => {
    const { req, next } = run();
    expect(next).toHaveBeenCalledOnce();
    expect(req.user).toBeUndefined();
  });

  it('niepoprawny token → next() i brak req.user (nie blokuje)', () => {
    const { req, next } = run('Bearer smieci');
    expect(next).toHaveBeenCalledOnce();
    expect(req.user).toBeUndefined();
  });
});
```

- [ ] **Step 2: Uruchom test (ma failować)**

Run: `cd backend && npx vitest run src/middleware/__test/optional-auth.test.ts`
Expected: FAIL — `optionalAuth is not a function` / brak eksportu.

- [ ] **Step 3: Dodaj `optionalAuth`** (po `requireAuth`, używa tego samego `verifyAccessToken`)

```ts
/**
 * Miękki strażnik: jeśli jest poprawny Bearer — ustawia req.user; jeśli nie ma/niepoprawny —
 * przepuszcza dalej BEZ req.user (nie zwraca 401). Dla tras dostępnych i dla anonima (np. dołączanie
 * do wydarzenia), gdzie tożsamość zmienia zachowanie, ale nie jest wymagana.
 */
export const optionalAuth = (req: Request, _res: Response, next: NextFunction): void => {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = token ? verifyAccessToken(token) : null;
  if (payload) req.user = { id: payload.sub, role: payload.role };
  next();
};
```

- [ ] **Step 4: Uruchom test (ma przejść)**

Run: `cd backend && npx vitest run src/middleware/__test/optional-auth.test.ts`
Expected: PASS (2 testy).

- [ ] **Step 5: Checkpoint do review** (commit: autor)

---

## Task 3: Schemat tokenu (Zod)

**Files:**
- Modify: `backend/src/config/schemas.ts`
- Test: `backend/src/config/__test/attendance_token.test.ts` (utwórz katalog `__test` jeśli brak)

**Interfaces:**
- Produces: `attendTokenSchema` — `z.string().uuid()` z kluczem błędu; `parseAttendToken(v): string | null`.

- [ ] **Step 1: Napisz failujący test**

```ts
// backend/src/config/__test/attendance_token.test.ts
import { describe, expect, it } from 'vitest';
import { parseAttendToken } from '../schemas';

describe('parseAttendToken', () => {
  it('poprawny uuid → zwraca token', () => {
    const uuid = '3f7c2b1e-9a4d-4c2e-8b1a-2d6e5f4c3b2a';
    expect(parseAttendToken(uuid)).toBe(uuid);
  });
  it('śmieci / brak → null', () => {
    expect(parseAttendToken('abc')).toBeNull();
    expect(parseAttendToken(undefined)).toBeNull();
    expect(parseAttendToken(123)).toBeNull();
  });
});
```

- [ ] **Step 2: Uruchom test (ma failować)**

Run: `cd backend && npx vitest run src/config/__test/attendance_token.test.ts`
Expected: FAIL — brak eksportu `parseAttendToken`.

- [ ] **Step 3: Dodaj schemat i helper** (na końcu `schemas.ts`)

```ts
/** Token anonimowego uczestnika (uuid v4 z localStorage). */
export const attendTokenSchema = z.string().uuid({ message: 'api.validation.attend.token' });

/** Zwraca poprawny token albo null (gdy brak/niepoprawny). */
export const parseAttendToken = (v: unknown): string | null => {
  const r = attendTokenSchema.safeParse(v);
  return r.success ? r.data : null;
};
```

- [ ] **Step 4: Uruchom test (ma przejść)**

Run: `cd backend && npx vitest run src/config/__test/attendance_token.test.ts`
Expected: PASS.

- [ ] **Step 5: Checkpoint do review** (commit: autor)

---

## Task 4: Podsumowanie uczestnictwa (`event_attendance.ts`)

**Files:**
- Create: `backend/src/query/events/event_attendance.ts`
- Test: `backend/src/query/events/__test/event_attendance.test.ts`

**Interfaces:**
- Consumes: `pool` z `../../db/pool.js`.
- Produces:
  - typ `AttendeePreview = { displayName: string | null; avatarUrl: string | null }`
  - typ `AttendanceSummary = { attendeeCount: number; attendeesPreview: AttendeePreview[]; youAttend: boolean }`
  - `mapPreviewRow(r): AttendeePreview` (czysta — testowalna)
  - `get_attendance_summary(eventId: number, userId: number | null, token: string | null): Promise<AttendanceSummary>`

- [ ] **Step 1: Napisz failujący test (czysty mapper)**

```ts
// backend/src/query/events/__test/event_attendance.test.ts
import { describe, expect, it } from 'vitest';
import { mapPreviewRow } from '../event_attendance';

describe('mapPreviewRow', () => {
  it('zalogowany uczestnik → realne dane', () => {
    expect(mapPreviewRow({ displayName: 'Ala', avatarUrl: '/upload/3/a.webp' }))
      .toEqual({ displayName: 'Ala', avatarUrl: '/upload/3/a.webp' });
  });
  it('anonim (user_id NULL) → null-e (front renderuje emoji)', () => {
    expect(mapPreviewRow({ displayName: null, avatarUrl: null }))
      .toEqual({ displayName: null, avatarUrl: null });
  });
});
```

- [ ] **Step 2: Uruchom test (ma failować)**

Run: `cd backend && npx vitest run src/query/events/__test/event_attendance.test.ts`
Expected: FAIL — brak modułu/eksportu.

- [ ] **Step 3: Implementacja**

```ts
// backend/src/query/events/event_attendance.ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface AttendeePreview {
  displayName: string | null; // null = uczestnik anonimowy (front → emoji)
  avatarUrl: string | null;
}

export interface AttendanceSummary {
  attendeeCount: number;
  attendeesPreview: AttendeePreview[]; // do 5, najnowsi pierwsi
  youAttend: boolean;
}

interface CountRow extends RowDataPacket { c: number }
interface PreviewRow extends RowDataPacket { displayName: string | null; avatarUrl: string | null }
interface MineRow extends RowDataPacket { c: number }

/** Czysty mapper wiersza podglądu (zalogowany → dane, anonim → null-e). */
export const mapPreviewRow = (r: { displayName: string | null; avatarUrl: string | null }): AttendeePreview => ({
  displayName: r.displayName,
  avatarUrl: r.avatarUrl,
});

/**
 * Liczba uczestników + ostatnich 5 (najnowsi) + czy bieżący odbiorca już dołączył.
 * youAttend liczone po user_id (zalogowany) ALBO po anon_token (anonim z ?token=).
 */
export const get_attendance_summary = async (
  eventId: number,
  userId: number | null,
  token: string | null,
): Promise<AttendanceSummary> => {
  const [countRows] = await pool.execute<CountRow[]>(
    `SELECT COUNT(*) AS c FROM event_attendees WHERE event_id = :eventId`,
    { eventId },
  );
  const [previewRows] = await pool.execute<PreviewRow[]>(
    `SELECT u.display_name AS displayName, u.avatar_url AS avatarUrl
       FROM event_attendees a
       LEFT JOIN users u ON u.id = a.user_id
      WHERE a.event_id = :eventId
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT 5`,
    { eventId },
  );

  let youAttend = false;
  if (userId != null) {
    const [mine] = await pool.execute<MineRow[]>(
      `SELECT COUNT(*) AS c FROM event_attendees WHERE event_id = :eventId AND user_id = :userId`,
      { eventId, userId },
    );
    youAttend = Number(mine[0]?.c ?? 0) > 0;
  } else if (token) {
    const [mine] = await pool.execute<MineRow[]>(
      `SELECT COUNT(*) AS c FROM event_attendees WHERE event_id = :eventId AND anon_token = :token`,
      { eventId, token },
    );
    youAttend = Number(mine[0]?.c ?? 0) > 0;
  }

  return {
    attendeeCount: Number(countRows[0]?.c ?? 0),
    attendeesPreview: previewRows.map(mapPreviewRow),
    youAttend,
  };
};
```

- [ ] **Step 4: Uruchom test (ma przejść)** + typowanie

Run: `cd backend && npx vitest run src/query/events/__test/event_attendance.test.ts && npx tsc -b`
Expected: PASS + brak błędów typów.

- [ ] **Step 5: Checkpoint do review** (commit: autor)

---

## Task 5: Zapytania join / leave

**Files:**
- Create: `backend/src/query/events/join_event.ts`, `backend/src/query/events/leave_event.ts`

**Interfaces:**
- Consumes: `pool`, `get_attendance_summary`, typ `AttendanceSummary`.
- Produces:
  - `join_event(eventId, userId, token): Promise<AttendanceSummary | null>` — null gdy wydarzenie
    nie istnieje/ukryte.
  - `leave_event(eventId, userId, token): Promise<AttendanceSummary | null>`.

> Uwaga: te funkcje uderzają w DB — repo nie ma testów integracyjnych z bazą (testujemy tylko czyste
> funkcje). Weryfikacja: `tsc -b` + ręczne wywołanie tras w Tasku 6 (autor w przeglądarce/`curl`).

- [ ] **Step 1: `join_event.ts`**

```ts
// backend/src/query/events/join_event.ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { get_attendance_summary, type AttendanceSummary } from './event_attendance.js';

interface ExistsRow extends RowDataPacket { id: number }

/**
 * Dołącza do widocznego wydarzenia. Zalogowany → po user_id; anonim → po token.
 * Idempotentne (INSERT IGNORE — ponowne dołączenie nic nie dubluje). Zwraca świeże
 * podsumowanie albo null, gdy wydarzenie nie istnieje lub jest ukryte.
 */
export const join_event = async (
  eventId: number,
  userId: number | null,
  token: string | null,
): Promise<AttendanceSummary | null> => {
  const [ev] = await pool.execute<ExistsRow[]>(
    `SELECT id FROM events WHERE id = :eventId AND hidden_at IS NULL LIMIT 1`,
    { eventId },
  );
  if (!ev[0]) return null;

  if (userId != null) {
    await pool.execute(
      `INSERT IGNORE INTO event_attendees (event_id, user_id) VALUES (:eventId, :userId)`,
      { eventId, userId },
    );
  } else if (token) {
    await pool.execute(
      `INSERT IGNORE INTO event_attendees (event_id, anon_token) VALUES (:eventId, :token)`,
      { eventId, token },
    );
  }
  return get_attendance_summary(eventId, userId, token);
};
```

- [ ] **Step 2: `leave_event.ts`**

```ts
// backend/src/query/events/leave_event.ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { get_attendance_summary, type AttendanceSummary } from './event_attendance.js';

interface ExistsRow extends RowDataPacket { id: number }

/** Rezygnacja z udziału. Zalogowany → po user_id; anonim → po token. Zwraca świeże podsumowanie. */
export const leave_event = async (
  eventId: number,
  userId: number | null,
  token: string | null,
): Promise<AttendanceSummary | null> => {
  const [ev] = await pool.execute<ExistsRow[]>(
    `SELECT id FROM events WHERE id = :eventId AND hidden_at IS NULL LIMIT 1`,
    { eventId },
  );
  if (!ev[0]) return null;

  if (userId != null) {
    await pool.execute(
      `DELETE FROM event_attendees WHERE event_id = :eventId AND user_id = :userId`,
      { eventId, userId },
    );
  } else if (token) {
    await pool.execute(
      `DELETE FROM event_attendees WHERE event_id = :eventId AND anon_token = :token`,
      { eventId, token },
    );
  }
  return get_attendance_summary(eventId, userId, token);
};
```

- [ ] **Step 3: Typowanie**

Run: `cd backend && npx tsc -b`
Expected: brak błędów.

- [ ] **Step 4: Checkpoint do review** (commit: autor)

---

## Task 6: Trasy publiczne join/leave + rozszerzony GET

**Files:**
- Modify: `backend/src/query/events/get_public_event.ts` (+pola uczestnictwa)
- Modify: `backend/src/routes/public_api.ts` (+POST/DELETE, `optionalAuth` na GET/POST/DELETE)

**Interfaces:**
- Consumes: `optionalAuth`, `parseAttendToken`, `join_event`, `leave_event`, `get_attendance_summary`,
  `get_public_event`.
- Produces: tras `POST/DELETE /api/public/events/:id/attendees`; GET `/api/public/events/:id`
  zwraca `PublicEventDetail & AttendanceSummary`.

- [ ] **Step 1: Rozszerz `get_public_event`** — dodaj parametry i doklej podsumowanie

W `backend/src/query/events/get_public_event.ts`:
- W interfejsie `PublicEventDetail` dodaj pola:
```ts
  attendeeCount: number;
  attendeesPreview: { displayName: string | null; avatarUrl: string | null }[];
  youAttend: boolean;
```
- Zmień sygnaturę i koniec funkcji:
```ts
import { get_attendance_summary } from './event_attendance.js';
// ...
export const get_public_event = async (
  id: number,
  userId: number | null = null,
  token: string | null = null,
): Promise<PublicEventDetail | null> => {
  // ... (istniejące SELECT bez zmian) ...
  const r = rows[0];
  if (!r) return null;
  const attendance = await get_attendance_summary(id, userId, token);
  return {
    id: r.id, title: r.title, description: r.description, coverUrl: r.coverUrl,
    date: r.date, timeFrom: r.timeFrom, timeTo: r.timeTo,
    scheduleMode: r.scheduleMode, schedule: parseSchedule(r.schedule),
    organizerId: r.organizerId, organizerName: r.organizerName,
    lat: num(r.lat), lng: num(r.lng), address: r.address, directions: r.directions,
    ...attendance,
  };
};
```

- [ ] **Step 2: Zaktualizuj GET i dodaj trasy w `public_api.ts`**

Dodaj importy:
```ts
import { optionalAuth } from '../middleware/require-auth.js';
import { parseAttendToken } from '../config/schemas.js';
import { join_event } from '../query/events/join_event.js';
import { leave_event } from '../query/events/leave_event.js';
```

Zamień istniejącą trasę GET `/events/:id` na wersję z `optionalAuth` i tokenem z query:
```ts
/** GET /api/public/events/:id — szczegóły + uczestnictwo (count, ostatnich 5, youAttend). */
publicApi.get('/events/:id', optionalAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.events.notFound'));
    const userId = req.user?.id ?? null;
    const token = req.user ? null : parseAttendToken(req.query.token);
    const event = await get_public_event(id, userId, token);
    if (!event) return res.status(404).json(fail('api.events.notFound'));
    res.json(ok('', event));
  } catch (error) {
    logger.error('Błąd /public/events/:id', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/public/events/:id/attendees — dołącz (zalogowany lub anonim z tokenem). */
publicApi.post('/events/:id/attendees', optionalAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.events.notFound'));
    const userId = req.user?.id ?? null;
    const token = req.user ? null : parseAttendToken(req.body?.token);
    if (userId == null && !token) return res.status(400).json(fail('api.validation.attend.token'));
    const summary = await join_event(id, userId, token);
    if (!summary) return res.status(404).json(fail('api.events.notFound'));
    res.json(ok('', summary));
  } catch (error) {
    logger.error('Błąd /public/events/:id/attendees (post)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** DELETE /api/public/events/:id/attendees — zrezygnuj. Token anonima w query (?token=). */
publicApi.delete('/events/:id/attendees', optionalAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.events.notFound'));
    const userId = req.user?.id ?? null;
    const token = req.user ? null : parseAttendToken(req.query.token);
    if (userId == null && !token) return res.status(400).json(fail('api.validation.attend.token'));
    const summary = await leave_event(id, userId, token);
    if (!summary) return res.status(404).json(fail('api.events.notFound'));
    res.json(ok('', summary));
  } catch (error) {
    logger.error('Błąd /public/events/:id/attendees (delete)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 3: Typowanie + build backendu**

Run: `cd backend && npx tsc -b && npm test`
Expected: brak błędów typów; testy przechodzą.

- [ ] **Step 4: Ręczna weryfikacja tras** (anonim — wymaga uruchomionego backendu :4000)

Run (uuid przykładowy):
```bash
T=3f7c2b1e-9a4d-4c2e-8b1a-2d6e5f4c3b2a
curl -s -XPOST localhost:4000/api/public/events/2/attendees -H 'Content-Type: application/json' -d "{\"token\":\"$T\"}"
curl -s "localhost:4000/api/public/events/2?token=$T"
curl -s -XDELETE "localhost:4000/api/public/events/2/attendees?token=$T"
```
Expected: POST → `attendeeCount:1, youAttend:true`; GET → `youAttend:true`; DELETE → `youAttend:false, attendeeCount:0`.

- [ ] **Step 5: Checkpoint do review** (commit: autor)

---

## Task 7: Lista „Biorę udział" (backend)

**Files:**
- Create: `backend/src/query/events/list_attending_events.ts`
- Modify: `backend/src/routes/events_api.ts` (+`GET /attending`)

**Interfaces:**
- Consumes: `mapEventRow`, `EventDbRow`, `EventListItem` z `event_select.js`.
- Produces: `list_attending_events(userId): Promise<EventListItem[]>`; trasa `GET /api/events/attending`.

- [ ] **Step 1: `list_attending_events.ts`**

```ts
// backend/src/query/events/list_attending_events.ts
import { pool } from '../../db/pool.js';
import { mapEventRow, type EventDbRow, type EventListItem } from './event_select.js';

/** Widoczne wydarzenia, w których dany user bierze udział („Biorę udział"), wg daty rosnąco. */
export const list_attending_events = async (userId: number): Promise<EventListItem[]> => {
  const [rows] = await pool.execute<EventDbRow[]>(
    `SELECT e.id, e.title, e.description,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS eventDate,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            e.cover_url AS coverUrl,
            (e.hidden_at IS NOT NULL) AS hidden
       FROM event_attendees a
       JOIN events e ON e.id = a.event_id
       JOIN users  u ON u.id = e.organizer_id
      WHERE a.user_id = :me AND e.hidden_at IS NULL
      ORDER BY e.event_date ASC, e.id ASC`,
    { me: userId },
  );
  return rows.map(mapEventRow);
};
```

- [ ] **Step 2: Dodaj trasę w `events_api.ts`** (PRZED `/:id`, jak `/mine`; dostępna każdemu zalogowanemu — bez `requireFarmer`)

Import: `import { list_attending_events } from '../query/events/list_attending_events.js';`

```ts
/** GET /api/events/attending — wydarzenia, w których zalogowany bierze udział. */
eventsApi.get('/attending', requireAuth, async (req, res) => {
  try {
    res.send(ok('', await list_attending_events(req.user!.id)));
  } catch (error) {
    logger.error('Błąd /events/attending', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

> Uwaga kolejności: `/attending` musi być przed `eventsApi.get('/:id', ...)`, inaczej Express
> dopasuje „attending" do `:id`. Wstaw zaraz po trasie `/mine`. `requireAuth` (nie `farmerOnly`) —
> bo „biorę udział" dotyczy też klienta.

- [ ] **Step 3: Typowanie**

Run: `cd backend && npx tsc -b`
Expected: brak błędów.

- [ ] **Step 4: Checkpoint do review** (commit: autor)

---

## Task 8: Util `anonToken` (frontend)

**Files:**
- Create: `frontend/src/core/anonToken.ts`
- Test: `frontend/src/core/__test/anonToken.test.ts`

**Interfaces:**
- Produces: `getAnonToken(): string` — czyta/generuje uuid w `localStorage['pzp.eventAttendToken']`.

- [ ] **Step 1: Napisz failujący test**

```ts
// frontend/src/core/__test/anonToken.test.ts
import { beforeEach, describe, expect, it } from 'vitest';
import { getAnonToken } from '../anonToken';

describe('getAnonToken', () => {
  beforeEach(() => localStorage.clear());

  it('generuje token i utrwala go w localStorage', () => {
    const t = getAnonToken();
    expect(t).toMatch(/^[0-9a-f-]{36}$/i);
    expect(localStorage.getItem('pzp.eventAttendToken')).toBe(t);
  });

  it('zwraca ten sam token przy kolejnym wywołaniu', () => {
    expect(getAnonToken()).toBe(getAnonToken());
  });
});
```

- [ ] **Step 2: Uruchom test (ma failować)**

Run: `cd frontend && npx vitest run src/core/__test/anonToken.test.ts`
Expected: FAIL — brak modułu.

- [ ] **Step 3: Implementacja**

```ts
// frontend/src/core/anonToken.ts
const KEY = 'pzp.eventAttendToken';

/** Trwały, anonimowy identyfikator tej przeglądarki (uuid v4). Tworzony leniwie przy 1. użyciu. */
export const getAnonToken = (): string => {
  let token = localStorage.getItem(KEY);
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem(KEY, token);
  }
  return token;
};
```

- [ ] **Step 4: Uruchom test (ma przejść)**

Run: `cd frontend && npx vitest run src/core/__test/anonToken.test.ts`
Expected: PASS.

- [ ] **Step 5: Checkpoint do review** (commit: autor)

---

## Task 9: Typy + API frontu

**Files:**
- Modify: `frontend/src/types/models.ts` (`PublicEventDetail` + typ podglądu)
- Modify: `frontend/src/api/events.ts`
- Modify: `frontend/src/pages/Events/usePublicEvent.ts`

**Interfaces:**
- Produces:
  - typ `AttendeePreview`, rozszerzony `PublicEventDetail`, typ `AttendanceSummary`.
  - `joinEvent(id, token?)`, `leaveEvent(id, token?)`, `getAttendingEvents()`.
  - `getPublicEvent(id, token?)` — dokleja `?token=`.

- [ ] **Step 1: Rozszerz typy w `models.ts`** (do bloku `PublicEventDetail`)

```ts
export interface AttendeePreview {
  displayName: string | null; // null = uczestnik anonimowy (renderujemy emoji)
  avatarUrl: string | null;
}

export interface AttendanceSummary {
  attendeeCount: number;
  attendeesPreview: AttendeePreview[];
  youAttend: boolean;
}
```
Do `PublicEventDetail` dopisz: `attendeeCount: number; attendeesPreview: AttendeePreview[]; youAttend: boolean;`

- [ ] **Step 2: Rozszerz `api/events.ts`**

```ts
import type { AttendanceSummary, MyEvent, PublicEventDetail } from '../types/models';
// ...
export const getPublicEvent = (id: number, token?: string) =>
  apiGet<PublicEventDetail>(`/api/public/events/${id}${token ? `?token=${encodeURIComponent(token)}` : ''}`);

export const joinEvent = (id: number, token?: string) =>
  apiPost<AttendanceSummary>(`/api/public/events/${id}/attendees`, token ? { token } : {});

export const leaveEvent = (id: number, token?: string) =>
  apiSend<AttendanceSummary>('DELETE', `/api/public/events/${id}/attendees${token ? `?token=${encodeURIComponent(token)}` : ''}`);

export const getAttendingEvents = () => apiGet<MyEvent[]>('/api/events/attending');
```

> `apiGet`/`apiPost`/`apiSend` automatycznie dokładają nagłówek `Authorization` z access tokenu
> (`buildHeaders`), więc zalogowany jest rozpoznany po stronie serwera; token z localStorage
> dotyczy tylko anonima.

- [ ] **Step 3: Przekaż token w `usePublicEvent`** — dla anonima dolicz `youAttend`

W `usePublicEvent.ts`, w wywołaniu `getPublicEvent` (token przekazujemy ZAWSZE — serwer użyje go
tylko dla anonima, a zalogowanego rozpozna po nagłówku auth):
```ts
import { getAnonToken } from '../../core/anonToken';
// ...
// wewnątrz efektu:
const data = await getPublicEvent(id, getAnonToken());
```
> Zalogowanego serwer rozpozna po nagłówku auth (token w query zignoruje — patrz trasa GET, gdzie
> `req.user ? null : parseAttendToken(...)`). Dlatego token można przekazywać zawsze — jest używany
> tylko dla anonima. To upraszcza hook (bez gałęzi na rolę).

- [ ] **Step 4: Typowanie + lint + build**

Run: `cd frontend && npx tsc -b && npx eslint src/api src/pages/Events src/types src/core && npm run build`
Expected: brak błędów.

- [ ] **Step 5: Checkpoint do review** (commit: autor)

---

## Task 10: Hook + podpięcie boksu `EventAttend`

**Files:**
- Create: `frontend/src/pages/Events/useEventAttend.ts`
- Modify: `frontend/src/pages/Events/detail/EventAttend.tsx`
- Modify: `frontend/src/pages/Events/EventDetailPage.tsx` (przekazanie propsów do `EventAttend`)
- Modify: `frontend/src/core/locale/locale.ts` (klucze stanu przycisku)

**Interfaces:**
- Consumes: `joinEvent`, `leaveEvent`, `getAnonToken`, typ `AttendanceSummary`/`AttendeePreview`.
- Produces: `useEventAttend(eventId, initial): { count, preview, youAttend, submitting, toggle }`.

- [ ] **Step 1: Dodaj klucze i18n** (w `eventDetail.attend`)

```ts
    attend: {
      count_one: "osoba bierze udział",
      count_few: "osoby biorą udział",
      count_many: "osób bierze udział",
      cta: "Biorę udział →",
      ctaJoined: "Bierzesz udział ✓ — Zrezygnuj",
      note: "Wstęp wolny · przyjdź o dowolnej porze w godzinach wydarzenia.",
    },
```

- [ ] **Step 2: Hook `useEventAttend.ts`**

```ts
// frontend/src/pages/Events/useEventAttend.ts
import { useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { joinEvent, leaveEvent } from '../../api/events';
import { getAnonToken } from '../../core/anonToken';
import { ApiError } from '../../api/client';
import type { AttendanceSummary, AttendeePreview } from '../../types/models';

/** Logika boksu „Biorę udział": toggle dołącz/zrezygnuj + świeże podsumowanie z serwera. */
export const useEventAttend = (eventId: number, initial: AttendanceSummary) => {
  const { t } = useTranslation();
  const [count, setCount] = useState(initial.attendeeCount);
  const [preview, setPreview] = useState<AttendeePreview[]>(initial.attendeesPreview);
  const [youAttend, setYouAttend] = useState(initial.youAttend);
  const [submitting, setSubmitting] = useState(false);

  const apply = (s: AttendanceSummary) => {
    setCount(s.attendeeCount);
    setPreview(s.attendeesPreview);
    setYouAttend(s.youAttend);
  };

  const toggle = async () => {
    setSubmitting(true);
    try {
      const token = getAnonToken();
      const env = youAttend ? await leaveEvent(eventId, token) : await joinEvent(eventId, token);
      if (env.data) apply(env.data);
    } catch (e) {
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return { count, preview, youAttend, submitting, toggle };
};
```

- [ ] **Step 3: Podepnij `EventAttend.tsx`** (zamień statyczny placeholder na realny widok)

```tsx
// frontend/src/pages/Events/detail/EventAttend.tsx
import { useTranslation } from 'react-i18next';
import { Avatar } from '@mantine/core';
import { useEventAttend } from '../useEventAttend';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import type { AttendanceSummary } from '../../../types/models';
import classes from './EventDetail.module.css';

// Dekoracyjne emoji dla uczestników anonimowych (jak makieta theme/wydarzenie.html).
const EMOJI = ['🧑‍🌾', '👩', '🧔', '👵', '🧒'];

/** Boks „Biorę udział": awatary (≤5) + licznik + toggle. */
export const EventAttend = ({ eventId, initial }: { eventId: number; initial: AttendanceSummary }) => {
  const { t } = useTranslation();
  const { count, preview, youAttend, submitting, toggle } = useEventAttend(eventId, initial);
  const more = count - preview.length;

  return (
    <div className={classes.attend}>
      <div className={classes.attendTop}>
        <div className={classes.avatars} aria-hidden="true">
          {preview.map((a, idx) =>
            a.displayName ? (
              <Avatar
                key={idx}
                size={38}
                radius="50%"
                src={a.avatarUrl ? assetUrl(thumbUrlOf(a.avatarUrl)) : null}
              >
                {a.displayName.charAt(0)}
              </Avatar>
            ) : (
              <span key={idx}>{EMOJI[idx % EMOJI.length]}</span>
            ),
          )}
          {more > 0 && <span className={classes.avatarsMore}>+{more}</span>}
        </div>
        <p className={classes.attendCount}>
          <strong>{count}</strong> {t('eventDetail.attend.count', { count })}
        </p>
      </div>
      <button type="button" className={classes.attendBtn} onClick={() => void toggle()} disabled={submitting}>
        {youAttend ? t('eventDetail.attend.ctaJoined') : t('eventDetail.attend.cta')}
      </button>
      <p className={classes.attendNote}>{t('eventDetail.attend.note')}</p>
    </div>
  );
};
```

> Uwaga CSS: `.avatars span` ma stały rozmiar 38px — `Avatar` Mantine renderuje własny element,
> więc realne awatary i emoji-spany stoją w jednym rzędzie (margines ujemny daje „nakładkę").
> Jeśli realne awatary nie zachodzą jak emoji, dodaj w `EventDetail.module.css` regułę
> `.avatars > * { margin-left: -10px; } .avatars > *:first-child { margin-left: 0; }`.

- [ ] **Step 4: Przekaż propsy w `EventDetailPage.tsx`**

Zmień `<EventAttend />` na:
```tsx
<EventAttend
  eventId={event.id}
  initial={{
    attendeeCount: event.attendeeCount,
    attendeesPreview: event.attendeesPreview,
    youAttend: event.youAttend,
  }}
/>
```

- [ ] **Step 5: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Events && npm test && npm run build`
Expected: brak błędów; testy przechodzą.

- [ ] **Step 6: Checkpoint do review** (commit: autor)

---

## Task 11: Lista „Biorę udział" w panelu (realne API, usuń mock)

**Files:**
- Modify: `frontend/src/pages/Account/events/useEvents.ts`
- Delete: `frontend/src/api/__mocks/events.mock.ts`

**Interfaces:**
- Consumes: `getAttendingEvents()` z `api/events`.

> `EventListItem` z backendu ma kształt `Event` (startsAt/endsAt/coverUrl), więc istniejący
> `EventCard` i typ `Event` pasują bez zmian — wymieniamy tylko ŹRÓDŁO danych (mock → API).

- [ ] **Step 1: Podmień źródło w `useEvents.ts`**

Zamień import i wywołanie:
```ts
import { getAttendingEvents } from '../../../api/events';
// ...
const att = await getAttendingEvents();
```
Usuń import `fetchAttendingEvents` z mocka.

- [ ] **Step 2: Usuń mock**

Run: `rm frontend/src/api/__mocks/events.mock.ts`
> Najpierw sprawdź brak innych importów: `grep -rn "events.mock" frontend/src`. Jeśli `fetchOrganizedEvents`
> jest jeszcze gdzieś używane — przenieś tę zależność na `getMyEvents` zanim usuniesz plik.

- [ ] **Step 3: Weryfikacja**

Run: `cd frontend && grep -rn "events.mock" src; npx tsc -b && npx eslint src && npm test && npm run build`
Expected: brak wyników grep; brak błędów; testy przechodzą.

- [ ] **Step 4: Ręczna weryfikacja end-to-end** (autor, przeglądarka)
  - Wejdź na publiczną stronę wydarzenia → kliknij „Biorę udział" (anonim) → licznik rośnie,
    przycisk zmienia stan; odśwież → stan trwały (token z localStorage).
  - Zaloguj się jako klient → dołącz → w `/konto/wydarzenia` zakładka „Biorę udział" pokazuje to
    wydarzenie; awatar/nick zalogowanego widoczny w boksie.
  - „Zrezygnuj" → licznik maleje, znika z listy panelu.

- [ ] **Step 5: Checkpoint do review** (commit: autor)

---

## Self-review (pokrycie specu)

- Tabela `event_attendees` (unikaty user/token) → Task 1. ✓
- `optionalAuth` → Task 2. ✓
- Idempotencja, toggle, 404 ukryte → Tasks 5, 6. ✓
- Podsumowanie (count, ostatnich 5, youAttend), anonim → null-e/emoji → Tasks 4, 10. ✓
- Endpointy POST/DELETE/GET publiczne + token Zod → Tasks 3, 6. ✓
- `GET /api/events/attending` + lista panelu → Tasks 7, 11. ✓
- localStorage token → Task 8. ✓
- Boks (awatary realne/emoji, licznik, toggle) → Task 10. ✓
- Usunięcie mocka → Task 11. ✓
- Organizator może dołączyć (brak wyjątku) — żadne zapytanie nie wyklucza `organizer_id`. ✓
- Poza zakresem: katalog `/wydarzenia`, ekran listy uczestników — nie dotykane. ✓
