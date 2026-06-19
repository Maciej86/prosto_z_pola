# Publiczna strona wydarzenia — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: użyj superpowers:subagent-driven-development
> (rekomendowane) lub superpowers:executing-plans. Kroki używają checkboxów (`- [ ]`).

**Goal:** Publiczna strona pojedynczego wydarzenia `/wydarzenia/<slug>-<id>` (hero, opis +
harmonogram, mapa organizatora, oferty organizatora) + przycisk „Podgląd" w panelu rolnika.

**Architecture:** Backend dokłada publiczny `GET /api/public/events/:id` (JOIN organizatora po
lokalizację — bez nowej kolumny). Front: trasa `/wydarzenia/:slugId`, hook `usePublicEvent`
(wzór `useOffer`), strona składana z podkomponentów w `pages/Events/detail/` re-używających
stylu oferty (`OfferDetail.module.css` + `LocationMap`).

**Tech Stack:** TypeScript, Express, mysql2, React, Mantine, react-i18next, Vitest, react-router.

## Global Constraints

- **Claude nie commituje.** Kroki „Checkpoint" = autor sprawdza i commituje. Nie odpalać git commit/push.
- **Funkcje strzałkowe** wszędzie. Testy w `__test/`.
- **Logika do hooków**, komponent renderuje.
- **i18n** centralnie w `locale.ts`; żadnych tekstów na sztywno. Backend zwraca klucze.
- Adres wydarzenia: `/wydarzenia/<slug>-<id>` (slug dekoracyjny, wyszukiwanie po końcowym `<id>`).
- Ukryte wydarzenia (`hidden_at IS NOT NULL`) → publicznie **404** (`api.events.notFound`).
- Lokalizacja wydarzenia = lokalizacja organizatora (`users.loc_*`) przez JOIN — **bez nowej kolumny**.
- „O wydarzeniu" i „Mapa" w stylu oferty (`OfferDetail.module.css`: `sectionCard`, `sectionLabel`,
  `descText`, `mapBox`, `facts`). Klasy `program`/`datestamp`/hero → nowy `EventDetail.module.css`.
- Weryfikacja frontu: `tsc -b`, `npm run lint`, `npm test`, `npm run build`.

---

### Task 1: Backend — `get_public_event` + `GET /api/public/events/:id`

**Files:**
- Create: `backend/src/query/events/get_public_event.ts`
- Modify: `backend/src/routes/public_api.ts`

**Interfaces:**
- Produces: `get_public_event(id: number) → Promise<PublicEventDetail | null>` (kształt jak niżej).
  Trasa `GET /api/public/events/:id` → `ok('', PublicEventDetail)` lub `404 fail('api.events.notFound')`.

- [ ] **Step 1: Utwórz `get_public_event.ts`**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Publiczne szczegóły wydarzenia + lokalizacja organizatora (JOIN users). */
export interface PublicEventDetail {
  id: number;
  title: string;
  description: string | null;
  coverUrl: string | null;
  date: string; // 'YYYY-MM-DD'
  timeFrom: string | null; // 'HH:MM'
  timeTo: string | null; // 'HH:MM'
  scheduleMode: 'timed' | 'loose';
  schedule: { time: string; text: string }[];
  organizerId: number;
  organizerName: string;
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
}

interface DbRow extends RowDataPacket {
  id: number;
  title: string;
  description: string | null;
  coverUrl: string | null;
  date: string;
  timeFrom: string | null;
  timeTo: string | null;
  scheduleMode: 'timed' | 'loose';
  schedule: unknown; // mysql2 auto-parsuje JSON; fallback na string
  organizerId: number;
  organizerName: string;
  lat: string | null;
  lng: string | null;
  address: string | null;
  directions: string | null;
}

const num = (v: string | null): number | null => (v === null ? null : Number(v));
const parseSchedule = (v: unknown): { time: string; text: string }[] => {
  const arr = typeof v === 'string' ? JSON.parse(v) : v;
  return Array.isArray(arr) ? (arr as { time: string; text: string }[]) : [];
};

/** Widoczne (nie ukryte) wydarzenie wg id; null gdy brak/ukryte. */
export const get_public_event = async (id: number): Promise<PublicEventDetail | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT e.id, e.title, e.description, e.cover_url AS coverUrl,
            DATE_FORMAT(e.event_date, '%Y-%m-%d') AS date,
            DATE_FORMAT(e.time_from, '%H:%i') AS timeFrom,
            DATE_FORMAT(e.time_to, '%H:%i') AS timeTo,
            e.schedule_mode AS scheduleMode, e.schedule,
            e.organizer_id AS organizerId,
            COALESCE(NULLIF(u.farm_name, ''), u.display_name) AS organizerName,
            u.loc_lat AS lat, u.loc_lng AS lng, u.loc_address AS address, u.loc_directions AS directions
       FROM events e
       JOIN users u ON u.id = e.organizer_id
      WHERE e.id = :id AND e.hidden_at IS NULL
      LIMIT 1`,
    { id },
  );
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id, title: r.title, description: r.description, coverUrl: r.coverUrl,
    date: r.date, timeFrom: r.timeFrom, timeTo: r.timeTo,
    scheduleMode: r.scheduleMode, schedule: parseSchedule(r.schedule),
    organizerId: r.organizerId, organizerName: r.organizerName,
    lat: num(r.lat), lng: num(r.lng), address: r.address, directions: r.directions,
  };
};
```

- [ ] **Step 2: Dodaj trasę w `public_api.ts`**

Dodaj import na górze: `import { get_public_event } from '../query/events/get_public_event.js';`
oraz trasę (wzór `/offers/:id`, obok pozostałych):

```ts
/** GET /api/public/events/:id — publiczne szczegóły widocznego wydarzenia + organizator. */
publicApi.get('/events/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.events.notFound'));
    const event = await get_public_event(id);
    if (!event) return res.status(404).json(fail('api.events.notFound'));
    res.json(ok('', event));
  } catch (error) {
    logger.error('Błąd /public/events/:id', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

(`ok`, `fail`, `logger` są już importowane w `public_api.ts`.)

- [ ] **Step 3: `tsc -b` + curl**

Run: `cd /home/maciej/www/ogrodnik/backend && npx tsc -b`
Expected: bez błędów.
Ręcznie (po `npm run dev`): `GET /api/public/events/<widoczne_id>` → 200 z `lat/lng/address`
organizatora; `GET /api/public/events/<ukryte_id>` (hidden_at ustawione) → 404; `/events/abc` → 404.

- [ ] **Step 4: Checkpoint (autor)** — przejrzyj i commituj.

---

### Task 2: Frontend — helper slug + test (TDD)

**Files:**
- Create: `frontend/src/pages/Events/slug.ts`
- Create: `frontend/src/pages/Events/__test/slug.test.ts`

**Interfaces:**
- Produces: `slugify(name)`, `buildEventPath(id, title) → '/wydarzenia/<slug>-<id>'`,
  `parseEventId(slugId) → number | null`.

- [ ] **Step 1: Napisz test (TDD) — `__test/slug.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { slugify, buildEventPath, parseEventId } from '../slug';

describe('slugify', () => {
  it('zamienia polskie znaki na ASCII', () => {
    expect(slugify('Święto Jabłek')).toBe('swieto-jablek');
  });
  it('usuwa znaki specjalne i scala myślniki', () => {
    expect(slugify('Dzień „Otwarty"!!!')).toBe('dzien-otwarty');
  });
  it('pusty wynik dla samych znaków spoza zakresu', () => {
    expect(slugify('🍎🍎')).toBe('');
    expect(slugify('   ')).toBe('');
  });
});

describe('buildEventPath', () => {
  it('slug + id, gdy jest tytuł', () => {
    expect(buildEventPath(45, 'Święto Jabłek')).toBe('/wydarzenia/swieto-jablek-45');
  });
  it('samo id, gdy tytuł pusty lub bez liter', () => {
    expect(buildEventPath(45, null)).toBe('/wydarzenia/45');
    expect(buildEventPath(45, '🍎')).toBe('/wydarzenia/45');
  });
});

describe('parseEventId', () => {
  it('wyciąga końcowy numer ze slugu', () => {
    expect(parseEventId('swieto-jablek-45')).toBe(45);
    expect(parseEventId('45')).toBe(45);
  });
  it('null, gdy brak końcowego numeru', () => {
    expect(parseEventId('swieto-jablek')).toBeNull();
    expect(parseEventId('')).toBeNull();
  });
});
```

- [ ] **Step 2: Uruchom test — ma FAIL**

Run: `cd /home/maciej/www/ogrodnik/frontend && npx vitest run src/pages/Events/__test/slug.test.ts`
Expected: FAIL (`Cannot find module '../slug'`).

- [ ] **Step 3: Utwórz `slug.ts`**

```ts
// Helpery adresu strony wydarzenia: /wydarzenia/<slug>-<id> (wzór Farmer/slug.ts).
const PL_MAP: Record<string, string> = {
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ż: 'z', ź: 'z',
};

export const slugify = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[ąćęłńóśżź]/g, (c) => PL_MAP[c] ?? c)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Kanoniczny adres wydarzenia. Pusty slug → samo id. */
export const buildEventPath = (id: number, title: string | null): string => {
  const slug = title ? slugify(title) : '';
  return slug ? `/wydarzenia/${slug}-${id}` : `/wydarzenia/${id}`;
};

/** Wyciąga końcowy numer (id) z parametru trasy `<slug>-<id>` lub `<id>`. */
export const parseEventId = (slugId: string): number | null => {
  const m = slugId.match(/(\d+)$/);
  return m ? Number(m[1]) : null;
};
```

- [ ] **Step 4: Uruchom test — ma PASS**

Run: `cd /home/maciej/www/ogrodnik/frontend && npx vitest run src/pages/Events/__test/slug.test.ts`
Expected: PASS (8 asercji).

- [ ] **Step 5: Checkpoint (autor).**

---

### Task 3: Frontend — typ `PublicEventDetail` + `getPublicEvent` + `usePublicEvent`

**Files:**
- Modify: `frontend/src/types/models.ts`
- Modify: `frontend/src/api/events.ts`
- Create: `frontend/src/pages/Events/usePublicEvent.ts`

**Interfaces:**
- Produces: typ `PublicEventDetail`; `getPublicEvent(id) → Promise<PublicEventDetail>`;
  `usePublicEvent(id) → { event: PublicEventDetail | null; loading: boolean; notFound: boolean }`.

- [ ] **Step 1: Dodaj typ `PublicEventDetail` w `models.ts`**

Po `interface MyEvent` (lub obok `Event`) dodaj:

```ts
/** Publiczne szczegóły wydarzenia (strona /wydarzenia/:slugId). Lokalizacja = pole organizatora. */
export interface PublicEventDetail {
  id: number;
  title: string;
  description: string | null;
  coverUrl: string | null;
  date: string; // 'YYYY-MM-DD'
  timeFrom: string | null; // 'HH:MM'
  timeTo: string | null; // 'HH:MM'
  scheduleMode: 'timed' | 'loose';
  schedule: { time: string; text: string }[];
  organizerId: number;
  organizerName: string;
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
}
```

- [ ] **Step 2: Dodaj `getPublicEvent` w `api/events.ts`**

Dołóż import typu i funkcję (nie ruszaj istniejących):

```ts
import type { Event, MyEvent, PublicEventDetail } from '../types/models';
// …istniejące…
export const getPublicEvent = (id: number) =>
  apiGet<PublicEventDetail>(`/api/public/events/${id}`);
```

(`apiGet` jest już importowany. Upewnij się, że lista importów z `../types/models` zawiera
`PublicEventDetail` — dopisz, nie twórz drugiego importu.)

- [ ] **Step 3: Utwórz `usePublicEvent.ts` (wzór `Offers/useOffer.ts`)**

```ts
import { useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { getPublicEvent } from '../../api/events';
import { ApiError } from '../../api/client';
import type { PublicEventDetail } from '../../types/models';

/** Logika strony wydarzenia: pobranie szczegółów; 404 → notFound; inny błąd → toast. */
export const usePublicEvent = (id: number) => {
  const { t } = useTranslation();
  const [event, setEvent] = useState<PublicEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setNotFound(false);
      if (!Number.isInteger(id) || id <= 0) {
        setEvent(null);
        setNotFound(true);
        setLoading(false);
        return;
      }
      try {
        const data = await getPublicEvent(id);
        if (!cancelled) setEvent(data);
      } catch (e) {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 404) setNotFound(true);
        else
          notifications.show({
            color: 'red',
            message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
          });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, t]);

  return { event, loading, notFound };
};
```

- [ ] **Step 4: `tsc -b`**

Run: `cd /home/maciej/www/ogrodnik/frontend && npx tsc -b`
Expected: bez błędów.

- [ ] **Step 5: Checkpoint (autor).**

---

### Task 4: Frontend — hook `useEventFarmerOffers`

**Files:**
- Create: `frontend/src/pages/Events/useEventFarmerOffers.ts`

**Interfaces:**
- Consumes: `getFarmerOffers(farmerId, sort, cursor?)` z `api/offers` (zwraca `Page<PublicOffer>`
  z polem `items`).
- Produces: `useEventFarmerOffers(organizerId) → { offers: PublicOffer[]; loading: boolean }`.

- [ ] **Step 1: Utwórz `useEventFarmerOffers.ts`**

```ts
import { useEffect, useState } from 'react';
import { getFarmerOffers } from '../../api/offers';
import type { PublicOffer } from '../../types/models';

/** Pierwsza strona aktywnych ofert organizatora (sekcja „Oferty na to wydarzenie"). */
export const useEventFarmerOffers = (organizerId: number) => {
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!Number.isInteger(organizerId) || organizerId <= 0) {
        setLoading(false);
        return;
      }
      try {
        const page = await getFarmerOffers(organizerId, 'newest');
        if (!cancelled) setOffers(page.items);
      } catch {
        if (!cancelled) setOffers([]); // sekcja po prostu się nie pokaże
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [organizerId]);

  return { offers, loading };
};
```

- [ ] **Step 2: `tsc -b`**

Run: `cd /home/maciej/www/ogrodnik/frontend && npx tsc -b`
Expected: bez błędów. (Jeśli `'newest'` nie pasuje do typu `CatalogSort` — sprawdź dozwolone
wartości w `types/models.ts` i użyj właściwej; `getFarmerOffers` pomija parametr `sort` gdy
`'newest'`.)

- [ ] **Step 3: Checkpoint (autor).**

---

### Task 5: Frontend — styl + komponenty Hero/Description/Location + i18n `eventDetail.*`

**Files:**
- Create: `frontend/src/pages/Events/detail/EventDetail.module.css`
- Create: `frontend/src/pages/Events/detail/EventHero.tsx`
- Create: `frontend/src/pages/Events/detail/EventDescription.tsx`
- Create: `frontend/src/pages/Events/detail/EventLocation.tsx`
- Modify: `frontend/src/core/locale/locale.ts` (nowy klucz `eventDetail`)

**Interfaces:**
- Consumes: `PublicEventDetail`; `LocationMap` (`{ lat, lng }`); `assetUrl` z `api/uploads`;
  `buildFarmerPath` z `pages/Farmer/slug`; klasy `OfferDetail.module.css`.
- Produces: `EventHero`, `EventDescription`, `EventLocation` (każdy props `{ event: PublicEventDetail }`).

- [ ] **Step 1: Dodaj klucz `eventDetail` w `locale.ts`**

Dodaj nowy klucz główny (np. po `events`):

```ts
  eventDetail: {
    eyebrow: "Wydarzenie w gospodarstwie",
    byFarm: "Gospodarstwo {{name}}",
    sections: {
      about: "O wydarzeniu",
      program: "Program",
      where: "Gdzie",
      offers: "Oferty na to wydarzenie",
    },
    offersEyebrow: "Kupisz na miejscu",
    allFarmerOffers: "Wszystkie oferty gospodarstwa →",
    route: "Wyznacz trasę",
    organizerCard: { title: "Gospodarz wydarzenia", profile: "Zobacz profil" },
    notFound: "Nie znaleziono wydarzenia.",
    back: "Wróć do przeglądania",
  },
```

- [ ] **Step 2: Utwórz `EventDetail.module.css`**

```css
/* Kafel zdjęcia hero — gdy brak cover_url, kremowe tło z emoji. */
.heroPhoto {
  position: relative;
  border-radius: 28px;
  overflow: hidden;
  aspect-ratio: 4 / 3;
  background: rgb(255, 249, 233);
  display: flex;
  align-items: center;
  justify-content: center;
}
.heroPhoto img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.heroEmoji {
  font-size: 4rem;
}

/* „Kartka z kalendarza" nałożona na zdjęcie. */
.datestamp {
  position: absolute;
  top: 14px;
  left: 14px;
  background: #fff;
  border-radius: 14px;
  padding: 8px 12px;
  text-align: center;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.12);
  line-height: 1.1;
}
.datestampMonth {
  display: block;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--mantine-color-tomato-7);
}
.datestampDay {
  display: block;
  font-size: 1.6rem;
  font-weight: 700;
}
.datestampDow {
  display: block;
  font-size: 0.72rem;
  color: var(--mantine-color-dimmed);
}

/* Lista harmonogramu (program). */
.program {
  list-style: none;
  margin: 0;
  padding: 0;
}
.program li {
  display: flex;
  gap: 10px;
  padding: 6px 0;
  border-top: 1px solid var(--mantine-color-gray-2);
}
.program li:first-child {
  border-top: none;
}
.programTime {
  font-weight: 600;
  color: var(--mantine-color-forest-7);
  min-width: 3.2rem;
}
```

- [ ] **Step 3: Utwórz `EventHero.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Anchor, Stack, Text, Title } from '@mantine/core';
import { Calendar, Clock } from 'lucide-react';
import type { PublicEventDetail } from '../../../types/models';
import { assetUrl } from '../../../api/uploads';
import { buildFarmerPath } from '../../Farmer/slug';
import classes from './EventDetail.module.css';

// Rozbicie 'YYYY-MM-DD' lokalnie (bez toISOString — TZ-safe).
const dateParts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return {
    month: new Intl.DateTimeFormat('pl-PL', { month: 'long' }).format(date),
    day: String(d),
    dow: new Intl.DateTimeFormat('pl-PL', { weekday: 'long' }).format(date),
    full: new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' }).format(date),
  };
};

const timeRange = (from: string | null, to: string | null): string | null =>
  from && to ? `${from}–${to}` : from ? from : null;

/** Nagłówek strony wydarzenia: zdjęcie + datestamp + tytuł + organizator + data/godziny. */
export const EventHero = ({ event }: { event: PublicEventDetail }) => {
  const { t } = useTranslation();
  const d = dateParts(event.date);
  const time = timeRange(event.timeFrom, event.timeTo);

  return (
    <Stack gap="md">
      <div className={classes.heroPhoto}>
        {event.coverUrl ? (
          <img src={assetUrl(event.coverUrl)} alt={event.title} />
        ) : (
          <span className={classes.heroEmoji}>🎪</span>
        )}
        <div className={classes.datestamp}>
          <span className={classes.datestampMonth}>{d.month}</span>
          <span className={classes.datestampDay}>{d.day}</span>
          <span className={classes.datestampDow}>{d.dow}</span>
        </div>
      </div>

      <div>
        <Text c="tomato.7" fw={600} fz="sm">{t('eventDetail.eyebrow')}</Text>
        <Title order={1} c="forest.9" mt={4}>{event.title}</Title>
        <Text c="dimmed" mt={6}>
          <Anchor component={Link} to={buildFarmerPath(event.organizerId, event.organizerName)} c="forest.7">
            {t('eventDetail.byFarm', { name: event.organizerName })}
          </Anchor>
        </Text>
        <Stack gap={4} mt="sm">
          <Text fz="sm" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Calendar size={15} /> {d.full}
          </Text>
          {time && (
            <Text fz="sm" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Clock size={15} /> {time}
            </Text>
          )}
        </Stack>
      </div>
    </Stack>
  );
};
```

- [ ] **Step 4: Utwórz `EventDescription.tsx`** (box w stylu oferty + program)

```tsx
import { useTranslation } from 'react-i18next';
import { Card, Stack, Text } from '@mantine/core';
import type { PublicEventDetail } from '../../../types/models';
import offerClasses from '../../Offers/detail/OfferDetail.module.css';
import classes from './EventDetail.module.css';

const hasHtml = (s: string | null): boolean => !!s && s.replace(/<[^>]*>/g, '').trim().length > 0;

/** Opis wydarzenia (HTML) + harmonogram. Sekcja znika, gdy nie ma czego pokazać. */
export const EventDescription = ({ event }: { event: PublicEventDetail }) => {
  const { t } = useTranslation();
  const items = event.schedule.filter((i) => i.text.trim().length > 0);
  if (!hasHtml(event.description) && items.length === 0) return null;

  return (
    <Card radius={28} padding="lg" className={offerClasses.sectionCard}>
      <Stack gap="sm">
        <Text component="h3" className={offerClasses.sectionLabel}>
          {t('eventDetail.sections.about')}
        </Text>
        {hasHtml(event.description) && (
          <Text
            className={offerClasses.descText}
            dangerouslySetInnerHTML={{ __html: event.description as string }}
          />
        )}
        {items.length > 0 && (
          <>
            <Text component="h3" className={offerClasses.sectionLabel} mt="sm">
              {t('eventDetail.sections.program')}
            </Text>
            <ul className={classes.program}>
              {items.map((i, idx) => (
                <li key={idx}>
                  {event.scheduleMode === 'timed' && i.time && (
                    <span className={classes.programTime}>{i.time}</span>
                  )}
                  <span>{i.text}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Stack>
    </Card>
  );
};
```

- [ ] **Step 5: Utwórz `EventLocation.tsx`** (mapa w stylu oferty + „Wyznacz trasę")

```tsx
import { useTranslation } from 'react-i18next';
import { Button, Card, Stack, Text } from '@mantine/core';
import { Navigation } from 'lucide-react';
import { LocationMap } from '../../../components/LocationMap';
import type { PublicEventDetail } from '../../../types/models';
import offerClasses from '../../Offers/detail/OfferDetail.module.css';

/** Mapa lokalizacji organizatora + adres/dojazd + link nawigacji. Znika, gdy brak danych. */
export const EventLocation = ({ event }: { event: PublicEventDetail }) => {
  const { t } = useTranslation();
  const hasPoint = event.lat != null && event.lng != null;
  if (!hasPoint && !event.address) return null;

  return (
    <Card radius={28} padding="lg" className={offerClasses.sectionCard}>
      <Stack gap="sm">
        <Text component="h3" className={offerClasses.sectionLabel}>
          {t('eventDetail.sections.where')}
        </Text>
        {hasPoint && (
          <div className={offerClasses.mapBox}>
            <LocationMap lat={event.lat as number} lng={event.lng as number} />
          </div>
        )}
        {event.address && (
          <Text>
            <Text span fw={600}>{event.address}</Text>
            {event.directions && (
              <>
                <br />
                <Text span c="dimmed" fz="sm">{event.directions}</Text>
              </>
            )}
          </Text>
        )}
        {hasPoint && (
          <Button
            component="a"
            href={`https://www.google.com/maps/dir/?api=1&destination=${event.lat},${event.lng}`}
            target="_blank"
            rel="noreferrer"
            variant="light"
            color="forest"
            leftSection={<Navigation size={16} />}
          >
            {t('eventDetail.route')}
          </Button>
        )}
      </Stack>
    </Card>
  );
};
```

- [ ] **Step 6: `tsc -b` + lint**

Run: `cd /home/maciej/www/ogrodnik/frontend && npx tsc -b && npm run lint`
Expected: bez błędów. (Jeśli import `LocationMap` zgłosi błąd ścieżki — sprawdź, czy to
`../../../components/LocationMap` z re-eksportem `index`; w `OfferLocation` użyto tej samej ścieżki.)

- [ ] **Step 7: Checkpoint (autor).**

---

### Task 6: Frontend — `EventFarmerOffers` (oferty organizatora)

**Files:**
- Create: `frontend/src/pages/Events/detail/EventFarmerOffers.tsx`

**Interfaces:**
- Consumes: `useEventFarmerOffers(organizerId)`; `OfferCard` (`to`, `data`); `buildFarmerPath`.
- Produces: `EventFarmerOffers` (props `{ organizerId: number; organizerName: string }`).

- [ ] **Step 1: Utwórz `EventFarmerOffers.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Anchor, Group, Stack, Text, Title } from '@mantine/core';
import { OfferCard } from '../../../components/OfferCard/OfferCard';
import { useEventFarmerOffers } from '../useEventFarmerOffers';
import { buildFarmerPath } from '../../Farmer/slug';

/** Aktywne oferty organizatora (teaser z linkiem na /oferta/:id). Znika, gdy brak ofert. */
export const EventFarmerOffers = ({
  organizerId,
  organizerName,
}: {
  organizerId: number;
  organizerName: string;
}) => {
  const { t } = useTranslation();
  const { offers, loading } = useEventFarmerOffers(organizerId);
  if (loading || offers.length === 0) return null;

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end" wrap="nowrap">
        <div>
          <Text c="tomato.7" fw={600} fz="sm">{t('eventDetail.offersEyebrow')}</Text>
          <Title order={2} c="forest.9">{t('eventDetail.sections.offers')}</Title>
        </div>
        <Anchor component={Link} to={buildFarmerPath(organizerId, organizerName)} c="forest.7" fz="sm">
          {t('eventDetail.allFarmerOffers')}
        </Anchor>
      </Group>
      <Group align="stretch" gap="md">
        {offers.map((offer) => (
          <OfferCard
            key={offer.id}
            to={`/oferta/${offer.id}`}
            data={{
              title: offer.title,
              categoryIcon: offer.categoryIcon,
              categoryName: offer.categoryName,
              unitName: offer.unitName,
              packageUnit: offer.packageUnit,
              packageAmount: offer.packageAmount,
              pickupCrate: offer.pickupCrate,
              priceCrate: offer.priceCrate,
              pickupSelfHarvest: offer.pickupSelfHarvest,
              priceSelfHarvest: offer.priceSelfHarvest,
              farmName: offer.farmName,
              photos: offer.photos,
              description: offer.description,
            }}
          />
        ))}
      </Group>
    </Stack>
  );
};
```

- [ ] **Step 2: `tsc -b`**

Run: `cd /home/maciej/www/ogrodnik/frontend && npx tsc -b`
Expected: bez błędów. (Jeśli `OfferCardData` wymaga innych/pominiętych pól — dopasuj obiekt `data`
do typu z `components/OfferCard/OfferCard.tsx`, wzorując się na `FarmerPage.tsx:131-145`.)

- [ ] **Step 3: Checkpoint (autor).**

---

### Task 7: Frontend — `EventDetailPage` (składanie) + trasa

**Files:**
- Create: `frontend/src/pages/Events/EventDetailPage.tsx`
- Modify: `frontend/src/core/router.tsx`

**Interfaces:**
- Consumes: `usePublicEvent`, `parseEventId`, `buildEventPath`, `buildFarmerPath`, `EventHero`,
  `EventDescription`, `EventLocation`, `EventFarmerOffers`.

- [ ] **Step 1: Utwórz `EventDetailPage.tsx`**

```tsx
import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Alert, Anchor, Button, Card, Center, Group, Loader, Stack, Text } from '@mantine/core';
import { usePublicEvent } from './usePublicEvent';
import { parseEventId, buildEventPath } from './slug';
import { buildFarmerPath } from '../Farmer/slug';
import { EventHero } from './detail/EventHero';
import { EventDescription } from './detail/EventDescription';
import { EventLocation } from './detail/EventLocation';
import { EventFarmerOffers } from './detail/EventFarmerOffers';

/** Strona wydarzenia (/wydarzenia/:slugId) — prezentacja; logika w usePublicEvent. */
export const EventDetailPage = () => {
  const { t } = useTranslation();
  const { slugId } = useParams();
  const navigate = useNavigate();
  const id = parseEventId(slugId ?? '') ?? 0;
  const { event, loading, notFound } = usePublicEvent(id);

  // Slug kanoniczny — wejście ze złym/pustym slugiem podmienia URL (bez reloadu).
  useEffect(() => {
    if (event && slugId) {
      const canonical = buildEventPath(event.id, event.title).split('/').pop();
      if (slugId !== canonical) navigate(`/wydarzenia/${canonical}`, { replace: true });
    }
  }, [event, slugId, navigate]);

  if (loading) {
    return <Center py="xl"><Loader color="forest" /></Center>;
  }

  if (notFound || !event) {
    return (
      <Stack align="center" gap="md" py="xl">
        <Alert color="honey" variant="light">{t('eventDetail.notFound')}</Alert>
        <Anchor component={Link} to="/wydarzenia">{t('eventDetail.back')}</Anchor>
      </Stack>
    );
  }

  return (
    <Stack gap="xl" maw={900}>
      <EventHero event={event} />
      <EventDescription event={event} />
      <EventLocation event={event} />
      <EventFarmerOffers organizerId={event.organizerId} organizerName={event.organizerName} />

      <Card withBorder radius="lg" padding="lg">
        <Group justify="space-between" wrap="nowrap">
          <div>
            <Text c="tomato.7" fw={600} fz="sm">{t('eventDetail.organizerCard.title')}</Text>
            <Text fw={600} c="forest.9">{event.organizerName}</Text>
          </div>
          <Button
            component={Link}
            to={buildFarmerPath(event.organizerId, event.organizerName)}
            variant="light"
            color="forest"
            radius="xl"
          >
            {t('eventDetail.organizerCard.profile')}
          </Button>
        </Group>
      </Card>
    </Stack>
  );
};
```

- [ ] **Step 2: Dodaj trasę w `router.tsx`**

Import na górze: `import { EventDetailPage } from '../pages/Events/EventDetailPage';`
W publicznych trasach (blok z `Layout`, obok `/oferta/:id`):

```tsx
      { path: '/wydarzenia/:slugId', element: <EventDetailPage /> },
```

> Uwaga: nie koliduje z `/wydarzenia` (lista placeholder) — to inny segment ścieżki.

- [ ] **Step 3: `tsc -b` + lint + build**

Run: `cd /home/maciej/www/ogrodnik/frontend && npx tsc -b && npm run lint && npm run build`
Expected: wszystko PASS.

- [ ] **Step 4: Checkpoint (autor — wizualnie)** — wejdź na `/wydarzenia/<slug>-<id>` widocznego
  wydarzenia: hero z datą, opis + program, mapa + „Wyznacz trasę", oferty organizatora, karta
  gospodarza; zły slug → URL podmieniony; ukryte/nieistniejące → ekran „nie znaleziono".

---

### Task 8: Frontend — przycisk „Podgląd" w panelu (domknięcie zad. 1)

**Files:**
- Modify: `frontend/src/pages/Account/events/MyEventsList.tsx`

**Interfaces:**
- Consumes: `buildEventPath` z `pages/Events/slug`; `useNavigate`.

- [ ] **Step 1: Dodaj „Podgląd" w stopce karty**

W `MyEventsList.tsx`:
- import: `import { useNavigate } from 'react-router-dom';` oraz
  `import { buildEventPath } from '../../Events/slug';` i ikonę `Eye` (już importowana z lucide —
  sprawdź; jeśli nie, dodaj do istniejącego importu `lucide-react`).
- w komponencie karty (`MyEventCard`) pobierz `const navigate = useNavigate();`
- jako PIERWSZY przycisk w `Group` stopki (przed „Edytuj") dodaj:

```tsx
          <Button
            size="compact-sm"
            variant="subtle"
            color="forest.8"
            leftSection={<Eye size={16} />}
            onClick={() => navigate(buildEventPath(event.id, event.title))}
          >
            {t('account.events.list.preview')}
          </Button>
```

- [ ] **Step 2: Dodaj klucz `preview` w `locale.ts`**

W sekcji `account.events.list` dodaj: `preview: "Podgląd",`

- [ ] **Step 3: `tsc -b` + lint + build**

Run: `cd /home/maciej/www/ogrodnik/frontend && npx tsc -b && npm run lint && npm run build`
Expected: wszystko PASS. (`Eye` jest już używane w `MyEventsList` dla „Pokaż" — re-użyj tego importu.)

- [ ] **Step 4: Checkpoint (autor)** — w panelu „Organizuję" przycisk „Podgląd" otwiera publiczną stronę.

---

## Self-Review (wykonane przy pisaniu planu)

- **Pokrycie specu:** publiczny query+trasa (T1) ✓; slug+test (T2) ✓; typ+API+hook (T3) ✓;
  oferty organizatora hook (T4) ✓; styl+Hero+Description+Location+i18n (T5) ✓; EventFarmerOffers (T6) ✓;
  strona+trasa+karta gospodarza+kanoniczny slug (T7) ✓; „Podgląd" w panelu (T8) ✓.
- **Brak placeholderów:** każdy krok ma realny kod/komendę.
- **Spójność typów:** `PublicEventDetail` (T1 backend / T3 frontend, te same pola) używany przez
  `usePublicEvent` (T3), Hero/Description/Location (T5), strona (T7); `useEventFarmerOffers` (T4)
  zwraca `PublicOffer[]` konsumowane przez `EventFarmerOffers` (T6); `buildEventPath`/`parseEventId`
  (T2) używane w stronie (T7) i „Podgląd" (T8).
- **Poza zakresem (zgodnie ze specem):** publiczna lista `/wydarzenia` → osobny etap; „Biorę udział"
  → zad. 3; „Dobrze wiedzieć" → brak danych; walidacja/placeholdery → zad. 4.
