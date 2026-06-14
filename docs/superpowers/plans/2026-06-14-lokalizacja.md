# Lokalizacja rolnika — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Zasada repo (CLAUDE.md): Claude/worker NIE commituje.** „Checkpoint" = miejsce, gdzie AUTOR przegląda i commituje ręcznie. Kroki na żywym serwerze/przeglądarce (curl, UI) to kroki AUTORA — worker je pomija i odnotowuje. WYJĄTEK: ALTER na dev DB worker może wykonać, jeśli baza dostępna.

**Goal:** Zakładka Lokalizacja (`/konto/lokalizacja`): rolnik wyszukuje adres, ustawia przeciąganą pinezkę na mapie (Leaflet+OSM) i zapisuje położenie pola; oferty dziedziczą je przez JOIN.

**Architecture:** Lokalizacja per-rolnik — nowe kolumny `loc_*` na `users`. Router `location_api.ts` (`requireAuth+requireFarmer`) pod `/api/location`: GET/PATCH lokalizacji + GET geocode (proxy do Nominatim z `User-Agent`, ograniczone do PL). Front: `react-leaflet` z przeciąganą pinezką + wyszukiwarka na jawny przycisk; logika w hooku.

**Tech Stack:** Express + mysql2 + zod + global fetch (backend); React + Mantine + Leaflet/react-leaflet (front).

**Spec:** `docs/superpowers/specs/2026-06-14-lokalizacja-design.md`

---

## File Structure

**Backend — tworzone:**
- `backend/src/lib/geocode.ts` — `geocodeAddress(q)` (proxy Nominatim) + `__test/geocode.test.ts`.
- `backend/src/query/users/get_location.ts`, `backend/src/query/users/update_location.ts`.
- `backend/src/routes/location_api.ts` — `GET /`, `PATCH /`, `GET /geocode`.
- `backend/src/config/__test/location-schemas.test.ts`.

**Backend — modyfikowane:**
- `backend/db/schema.sql` — kolumny `users.loc_lat/loc_lng/loc_address/loc_directions`.
- `backend/src/config/schemas.ts` — `updateLocationSchema`.
- `backend/src/server.ts` — montaż `locationApi` pod `/api/location`.

**Frontend — tworzone:**
- `frontend/src/api/location.ts` — `getLocation`, `updateLocation`, `geocode`.
- `frontend/src/pages/Account/location/FieldMapPicker.tsx` — mapa + przeciągana pinezka (+ fix ikony).
- `frontend/src/pages/Account/location/useLocation.ts` — logika.
- `frontend/src/pages/Account/location/LocationPage.tsx` — widok (przebudowa placeholdera).

**Frontend — modyfikowane:**
- `frontend/package.json` — `leaflet`, `react-leaflet`, `@types/leaflet`.
- `frontend/src/main.tsx` — import `leaflet/dist/leaflet.css`.
- `frontend/src/core/locale/locale.ts` — `account.location.*`, `api.location.*`.

---

## Task B0: Schemat — kolumny lokalizacji na `users`

**Files:** Modify `backend/db/schema.sql` + dev DB.

- [ ] **Step 1: Kolumny w `schema.sql`**

W `CREATE TABLE users`, po linii `bio TEXT NULL ...`, dodaj:
```sql
  loc_lat         DECIMAL(9,6)    NULL,                         -- pole rolnika: szerokość
  loc_lng         DECIMAL(9,6)    NULL,                         -- pole rolnika: długość
  loc_address     VARCHAR(255)    NULL,                         -- adres tekstowy
  loc_directions  VARCHAR(255)    NULL,                         -- dojazd, np. „wjazd przy lipie"
```

- [ ] **Step 2: ALTER na dev DB** (jeśli baza dostępna)

```bash
cd /home/maciej/www/ogrodnik/backend
mysql -uroot -p"$(grep -E '^MYSQL_PASSWORD=' .env | cut -d= -f2-)" prosto_z_pola_dev <<'SQL'
ALTER TABLE users
  ADD COLUMN loc_lat DECIMAL(9,6) NULL AFTER bio,
  ADD COLUMN loc_lng DECIMAL(9,6) NULL AFTER loc_lat,
  ADD COLUMN loc_address VARCHAR(255) NULL AFTER loc_lng,
  ADD COLUMN loc_directions VARCHAR(255) NULL AFTER loc_address;
SQL
mysql -uroot -p"$(grep -E '^MYSQL_PASSWORD=' .env | cut -d= -f2-)" prosto_z_pola_dev -e "DESCRIBE users;" | grep loc_
```
Expected: cztery kolumny `loc_*`. Jeśli baza niedostępna — odnotuj (krok autora).

- [ ] **Step 3: Checkpoint — autor commituje (schema.sql).**

---

## Task B1: Schemat zod `updateLocationSchema` — TDD

**Files:** Modify `backend/src/config/schemas.ts`; Create `backend/src/config/__test/location-schemas.test.ts`.

- [ ] **Step 1: Napisz testy**

Create `backend/src/config/__test/location-schemas.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { updateLocationSchema } from '../schemas';

describe('updateLocationSchema', () => {
  it('akceptuje pełną lokalizację', () => {
    expect(updateLocationSchema.safeParse({ lat: 52.1, lng: 19.2, address: 'Pole 1', directions: 'przy lipie' }).success).toBe(true);
  });
  it('akceptuje puste współrzędne (oba null)', () => {
    expect(updateLocationSchema.safeParse({ lat: null, lng: null, address: null, directions: null }).success).toBe(true);
  });
  it('odrzuca połowę współrzędnych', () => {
    expect(updateLocationSchema.safeParse({ lat: 52.1, lng: null, address: null, directions: null }).success).toBe(false);
  });
  it('odrzuca lat poza zakresem', () => {
    expect(updateLocationSchema.safeParse({ lat: 120, lng: 19, address: null, directions: null }).success).toBe(false);
  });
  it('odrzuca za długi adres', () => {
    expect(updateLocationSchema.safeParse({ lat: null, lng: null, address: 'x'.repeat(256), directions: null }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/config/__test/location-schemas.test.ts`
Expected: FAIL (brak schematu).

- [ ] **Step 3: Implementacja**

W `backend/src/config/schemas.ts` dodaj:
```ts
/** Lokalizacja pola rolnika. lat/lng albo oba ustawione, albo oba null („nie da się połowy"). */
export const updateLocationSchema = z
  .object({
    lat: z.number().min(-90, 'api.validation.location.lat').max(90, 'api.validation.location.lat').nullable(),
    lng: z.number().min(-180, 'api.validation.location.lng').max(180, 'api.validation.location.lng').nullable(),
    address: z.string().trim().max(255, 'api.validation.location.addressMax').nullable().optional(),
    directions: z.string().trim().max(255, 'api.validation.location.directionsMax').nullable().optional(),
  })
  .refine((v) => (v.lat === null) === (v.lng === null), {
    message: 'api.validation.location.coordsRequired',
    path: ['lat'],
  });
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
```

- [ ] **Step 4: Uruchom — PASS + tsc**

Run: `cd backend && npx vitest run src/config/__test/location-schemas.test.ts && npx tsc --noEmit`
Expected: PASS (5 testów); tsc bez błędów.

---

## Task B2: `lib/geocode.ts` (proxy Nominatim) — TDD

**Files:** Create `backend/src/lib/geocode.ts`, `backend/src/lib/__test/geocode.test.ts`.

- [ ] **Step 1: Napisz test (mock fetch)**

Create `backend/src/lib/__test/geocode.test.ts`:
```ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { geocodeAddress } from '../geocode';

afterEach(() => vi.restoreAllMocks());

describe('geocodeAddress', () => {
  it('mapuje wyniki Nominatim na { label, lat, lng }', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([
        { display_name: 'Kraków, Polska', lat: '50.06', lon: '19.94' },
      ]), { status: 200 }),
    );
    const res = await geocodeAddress('Kraków');
    expect(res).toEqual([{ label: 'Kraków, Polska', lat: 50.06, lng: 19.94 }]);
  });

  it('rzuca przy odpowiedzi nie-200', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 500 }));
    await expect(geocodeAddress('x')).rejects.toBeTruthy();
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/lib/__test/geocode.test.ts`
Expected: FAIL (brak modułu).

- [ ] **Step 3: Implementacja**

Create `backend/src/lib/geocode.ts`:
```ts
import { env } from '../config/env.js';

export interface GeocodeResult {
  label: string;
  lat: number;
  lng: number;
}

interface NominatimRow {
  display_name: string;
  lat: string;
  lon: string;
}

/**
 * Geokoduje adres przez Nominatim (OSM). Ograniczone do PL, max 5 wyników. Wymagany przez
 * politykę Nominatim nagłówek User-Agent (identyfikacja aplikacji + sposób kontaktu = APP_URL).
 * Wołać tylko na jawne żądanie użytkownika (front: przycisk „Szukaj"). Rzuca na błąd/timeout.
 */
export const geocodeAddress = async (q: string): Promise<GeocodeResult[]> => {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({
    format: 'jsonv2',
    countrycodes: 'pl',
    limit: '5',
    addressdetails: '1',
    q,
  }).toString();

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': `ProstoZPola/1.0 (+${env.app.url})`, 'Accept-Language': 'pl' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Nominatim ${res.status}`);
    const rows = (await res.json()) as NominatimRow[];
    return rows.map((r) => ({ label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) }));
  } finally {
    clearTimeout(timeout);
  }
};
```
(SPRAWDŹ realną ścieżkę do APP_URL w `env` — wyżej `env.app.url`; dostosuj, jeśli inaczej. `fetch`/`AbortController`/`Response` są globalne w Node ≥18.)

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/lib/__test/geocode.test.ts`
Expected: PASS (2 testy).

---

## Task B3: `query/users` — get/update location

**Files:** Create `backend/src/query/users/get_location.ts`, `backend/src/query/users/update_location.ts`.

- [ ] **Step 1: `get_location.ts`**

Create:
```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

export interface LocationData {
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
}
interface Row extends RowDataPacket {
  loc_lat: string | null; loc_lng: string | null; loc_address: string | null; loc_directions: string | null;
}

/** Lokalizacja pola zalogowanego rolnika. DECIMAL z mysql2 wraca jako string → Number()/null. */
export const get_location = async (userId: number): Promise<LocationData | null> => {
  const [rows] = await pool.execute<Row[]>(
    `SELECT loc_lat, loc_lng, loc_address, loc_directions FROM users WHERE id = :userId LIMIT 1`,
    { userId },
  );
  const r = rows[0];
  if (!r) return null;
  return {
    lat: r.loc_lat === null ? null : Number(r.loc_lat),
    lng: r.loc_lng === null ? null : Number(r.loc_lng),
    address: r.loc_address,
    directions: r.loc_directions,
  };
};
```

- [ ] **Step 2: `update_location.ts`**

Create:
```ts
import { pool } from '../../db/pool.js';
import type { LocationData } from './get_location.js';

/** Zapisuje lokalizację pola rolnika (cztery kolumny loc_*). */
export const update_location = async (userId: number, input: LocationData): Promise<void> => {
  await pool.execute(
    `UPDATE users SET loc_lat = :lat, loc_lng = :lng, loc_address = :address, loc_directions = :directions
      WHERE id = :userId`,
    {
      userId,
      lat: input.lat,
      lng: input.lng,
      address: input.address ?? null,
      directions: input.directions ?? null,
    },
  );
};
```

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task B4: Router `location_api.ts` + montaż

**Files:** Create `backend/src/routes/location_api.ts`; Modify `backend/src/server.ts`.

- [ ] **Step 1: Router**

Create `backend/src/routes/location_api.ts`:
```ts
import { Router } from 'express';
import { requireAuth, requireFarmer } from '../middleware/require-auth.js';
import { ok, fail } from '../lib/response.js';
import { logger } from '../lib/logger.js';
import { writeAudit } from '../lib/audit.js';
import { updateLocationSchema } from '../config/schemas.js';
import { validationFields } from '../lib/validation.js';
import { get_location } from '../query/users/get_location.js';
import { update_location } from '../query/users/update_location.js';
import { geocodeAddress } from '../lib/geocode.js';

export const locationApi = Router();
locationApi.use(requireAuth, requireFarmer);

/** GET /api/location — lokalizacja pola zalogowanego rolnika. */
locationApi.get('/', async (req, res) => {
  try {
    const data = await get_location(req.user!.id);
    if (!data) return res.status(404).json(fail('api.location.notFound'));
    res.send(ok('', data));
  } catch (error) {
    logger.error('Błąd GET /location', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/location — zapis lokalizacji. */
locationApi.patch('/', async (req, res) => {
  try {
    const parsed = updateLocationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(parsed.error) }));
    }
    const userId = req.user!.id;
    await update_location(userId, {
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      address: parsed.data.address ?? null,
      directions: parsed.data.directions ?? null,
    });
    await writeAudit({ userId, userEmail: null, action: 'update', entityType: 'user', entityId: userId,
      dataAfter: { location: true }, ip: req.ip, userAgent: req.get('user-agent') }).catch(() => undefined);
    const data = await get_location(userId);
    res.send(ok('api.location.saved', data));
  } catch (error) {
    logger.error('Błąd PATCH /location', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** GET /api/location/geocode?q= — proxy do Nominatim (PL). */
locationApi.get('/geocode', async (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (!q || q.length > 200) return res.status(400).json(fail('api.location.geocodeQuery'));
    const results = await geocodeAddress(q);
    res.send(ok('', results));
  } catch (error) {
    logger.error('Błąd /location/geocode', { error });
    res.status(502).json(fail('api.location.geocodeFailed'));
  }
});
```
(SPRAWDŹ realne sygnatury `ok`/`fail`/`writeAudit`/`validationFields`/`requireFarmer` — dostosuj. `writeAudit` kształt jak w `account_api`/`create_offer`.)

- [ ] **Step 2: Montaż w `server.ts`**

W `backend/src/server.ts` dodaj `import { locationApi } from './routes/location_api.js';` i `app.use('/api/location', locationApi);` (obok pozostałych montaży).

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 4: Weryfikacja e2e (curl — AUTOR, serwer :4000)**

```bash
cd /home/maciej/www/ogrodnik/backend
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"tester@prostozpola.local","password":"Tester123!"}' | sed -n 's/.*"accessToken":"\([^"]*\)".*/\1/p')
curl -s "http://localhost:4000/api/location/geocode?q=Krak%C3%B3w" -H "Authorization: Bearer $TOKEN"; echo
curl -s -X PATCH http://localhost:4000/api/location -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"lat":50.06,"lng":19.94,"address":"Kraków","directions":"przy lipie"}'; echo
curl -s http://localhost:4000/api/location -H "Authorization: Bearer $TOKEN"; echo
```
Expected: geocode zwraca wyniki PL; PATCH `api.location.saved`; GET zwraca zapisane dane.

- [ ] **Step 5: Checkpoint — autor commituje (backend gotowy).**

---

## Task F0: Zależności mapy + style

**Files:** `frontend/package.json`, `frontend/src/main.tsx`.

- [ ] **Step 1: Instalacja**

```bash
cd /home/maciej/www/ogrodnik/frontend
npm install leaflet react-leaflet
npm install -D @types/leaflet
```
**WAŻNE — wersja `react-leaflet`:** musi pasować do wersji React w projekcie (sprawdź `react` w `package.json`). react-leaflet v4 → React 18; v5 → React 19. Jeśli `npm install react-leaflet` wciągnie wersję niezgodną z React (peer deps error), zainstaluj jawnie pasującą (np. `react-leaflet@^4` dla React 18).

- [ ] **Step 2: Import CSS Leaflet**

W `frontend/src/main.tsx`, po `import '@mantine/dropzone/styles.css';` dodaj:
```ts
import 'leaflet/dist/leaflet.css';
```

- [ ] **Step 3: Build sanity**

Run: `cd frontend && npx vite build`
Expected: build OK.

- [ ] **Step 4: Checkpoint — autor commituje (deps).**

---

## Task F1: API lokalizacji

**Files:** Create `frontend/src/api/location.ts`.

- [ ] **Step 1: Implementacja**

Create `frontend/src/api/location.ts`:
```ts
import { apiGet, apiSend } from './client';

export interface LocationData {
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
}
export interface GeocodeResult { label: string; lat: number; lng: number }

export const getLocation = () => apiGet<LocationData>('/api/location');

export const updateLocation = (input: LocationData) =>
  apiSend<LocationData>('PATCH', '/api/location', input);

export const geocode = (q: string) =>
  apiGet<GeocodeResult[]>(`/api/location/geocode?q=${encodeURIComponent(q)}`);
```
(SPRAWDŹ `apiGet`/`apiSend` w `api/client.ts` — `apiGet` zwraca `.data` rozpakowane? dostosuj typy. `geocode` zwraca tablicę — `apiGet<GeocodeResult[]>`.)

- [ ] **Step 2: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów (poza miejscami uzupełnianymi w F3/F4).

---

## Task F2: `FieldMapPicker` (mapa + przeciągana pinezka)

**Files:** Create `frontend/src/pages/Account/location/FieldMapPicker.tsx`.

- [ ] **Step 1: Implementacja**

Create `frontend/src/pages/Account/location/FieldMapPicker.tsx`:
```tsx
import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// Fix domyślnych ikon Leaflet z bundlerem (inaczej marker się nie ładuje).
const icon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

const POLAND_CENTER: [number, number] = [52.0, 19.0];

type LatLng = { lat: number; lng: number };

/** Wyśrodkowuje mapę, gdy zmieni się `center` (np. po wyborze wyniku wyszukiwania). */
const Recenter = ({ center, zoom }: { center: LatLng | null; zoom: number }) => {
  const map = useMap();
  useEffect(() => {
    if (center) map.setView([center.lat, center.lng], zoom);
  }, [center, zoom, map]);
  return null;
};

/** Klik na mapie stawia pinezkę. */
const ClickToPlace = ({ onChange }: { onChange: (v: LatLng) => void }) => {
  useMapEvents({ click: (e) => onChange({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
};

/** Mapa z przeciąganą pinezką. Kontrolowana: `value`/`onChange`. `recenterTo` przesuwa widok. */
export const FieldMapPicker = ({
  value,
  onChange,
  recenterTo,
}: {
  value: LatLng | null;
  onChange: (v: LatLng) => void;
  recenterTo: LatLng | null;
}) => {
  return (
    <MapContainer
      center={value ? [value.lat, value.lng] : POLAND_CENTER}
      zoom={value ? 14 : 6}
      style={{ height: 360, width: '100%', borderRadius: 12 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Recenter center={recenterTo ?? value} zoom={14} />
      <ClickToPlace onChange={onChange} />
      {value && (
        <Marker
          position={[value.lat, value.lng]}
          icon={icon}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const m = e.target as L.Marker;
              const p = m.getLatLng();
              onChange({ lat: p.lat, lng: p.lng });
            },
          }}
        />
      )}
    </MapContainer>
  );
};
```
(SPRAWDŹ, czy importy obrazków `.png` działają w konfiguracji Vite — domyślnie Vite zwraca URL stringa, więc OK. Jeśli TS zgłasza brak typów dla `*.png`, projekt powinien mieć `vite-env.d.ts` z deklaracją — jeśli nie, dodaj `declare module '*.png';` w `src/vite-env.d.ts`.)

- [ ] **Step 2: Typecheck + build** (PO F4)

Run: `cd frontend && npx tsc --noEmit && npx vite build`
Expected: brak błędów; build OK.

---

## Task F3: `useLocation` + `LocationPage`

**Files:** Create `frontend/src/pages/Account/location/useLocation.ts`; Modify `frontend/src/pages/Account/location/LocationPage.tsx`.

- [ ] **Step 1: Hook `useLocation.ts`**

Create:
```ts
import { useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { ApiError } from '../../../api/client';
import { getLocation, updateLocation, geocode, type GeocodeResult } from '../../../api/location';
import { useTk } from '../../../core/i18n/useTk';

type LatLng = { lat: number; lng: number };

export const useLocation = () => {
  const { tk } = useTk();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searching, setSearching] = useState(false);
  const [pin, setPin] = useState<LatLng | null>(null);
  const [recenterTo, setRecenterTo] = useState<LatLng | null>(null);
  const [address, setAddress] = useState('');
  const [directions, setDirections] = useState('');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getLocation();
        if (cancelled) return;
        if (data.lat !== null && data.lng !== null) setPin({ lat: data.lat, lng: data.lng });
        setAddress(data.address ?? '');
        setDirections(data.directions ?? '');
        setQuery(data.address ?? '');
      } catch (e) {
        notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const search = async () => {
    if (!query.trim()) return;
    setSearching(true);
    setResults([]);
    try {
      setResults(await geocode(query.trim()));
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.location.geocodeFailed') });
    } finally {
      setSearching(false);
    }
  };

  const pickResult = (r: GeocodeResult) => {
    setPin({ lat: r.lat, lng: r.lng });
    setRecenterTo({ lat: r.lat, lng: r.lng });
    setAddress(r.label);
    setResults([]);
  };

  const setPinAt = (v: LatLng) => { setPin(v); setRecenterTo(null); };

  const save = async () => {
    setSaving(true);
    try {
      await updateLocation({
        lat: pin?.lat ?? null,
        lng: pin?.lng ?? null,
        address: address.trim() || null,
        directions: directions.trim() || null,
      });
      notifications.show({ color: 'green', message: tk('api.location.saved') });
    } catch (e) {
      notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
    } finally {
      setSaving(false);
    }
  };

  return {
    loading, saving, searching, pin, recenterTo, address, directions, query, results,
    setAddress, setDirections, setQuery, search, pickResult, setPinAt, save,
  };
};
```

- [ ] **Step 2: Widok `LocationPage.tsx`**

Replace placeholder:
```tsx
import { useTranslation } from 'react-i18next';
import { Button, Card, Center, Group, Loader, Stack, Text, TextInput, Title } from '@mantine/core';
import { Search } from 'lucide-react';
import { FieldMapPicker } from './FieldMapPicker';
import { useLocation } from './useLocation';

/** Lokalizacja pola rolnika (`/konto/lokalizacja`): wyszukiwarka adresu + mapa z pinezką. */
export const LocationPage = () => {
  const { t } = useTranslation();
  const loc = useLocation();

  return (
    <Stack gap="lg" maw={760}>
      <div>
        <Title order={2} c="forest.9">{t('account.location.title')}</Title>
        <Text c="dimmed" mt={4}>{t('account.location.lead')}</Text>
      </div>

      {loc.loading ? (
        <Center py="xl"><Loader color="forest.6" /></Center>
      ) : (
        <Card withBorder radius="lg" padding="lg">
          <Stack gap="md">
            <Group align="flex-end" gap="sm">
              <TextInput
                style={{ flex: 1 }}
                label={t('account.location.search')}
                placeholder={t('account.location.searchPlaceholder')}
                value={loc.query}
                onChange={(e) => loc.setQuery(e.currentTarget.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void loc.search(); } }}
              />
              <Button leftSection={<Search size={16} />} loading={loc.searching} onClick={() => void loc.search()}>
                {t('account.location.searchBtn')}
              </Button>
            </Group>

            {loc.results.length > 0 && (
              <Stack gap={4}>
                {loc.results.map((r) => (
                  <Button key={`${r.lat},${r.lng}`} variant="subtle" justify="flex-start" onClick={() => loc.pickResult(r)}>
                    <Text fz="sm" truncate>{r.label}</Text>
                  </Button>
                ))}
              </Stack>
            )}

            <FieldMapPicker value={loc.pin} onChange={loc.setPinAt} recenterTo={loc.recenterTo} />
            <Text fz="xs" c="dimmed">
              {loc.pin ? t('account.location.coords', { lat: loc.pin.lat.toFixed(5), lng: loc.pin.lng.toFixed(5) }) : t('account.location.noPin')}
            </Text>

            <TextInput
              label={t('account.location.directions')}
              placeholder={t('account.location.directionsPlaceholder')}
              value={loc.directions}
              onChange={(e) => loc.setDirections(e.currentTarget.value)}
            />

            <Button color="forest.8" radius="xl" loading={loc.saving} onClick={() => void loc.save()} style={{ alignSelf: 'flex-start' }}>
              {t('account.location.save')}
            </Button>
          </Stack>
        </Card>
      )}
    </Stack>
  );
};
```

- [ ] **Step 3: Typecheck/eslint/build** (PO F4)

Run: `cd frontend && npx tsc --noEmit && npx eslint src/pages/Account/location src/api/location.ts && npx vite build`
Expected: brak błędów; build OK.

---

## Task F4: i18n

**Files:** Modify `frontend/src/core/locale/locale.ts`.

- [ ] **Step 1: Klucze `account.location.*`**

W `account.location` ZASTĄP (zachowując `title`/`lead`) pełną podsekcją:
```ts
      location: {
        title: "Lokalizacja",
        lead: "Wskaż położenie gospodarstwa na mapie, żeby klienci znaleźli Cię w okolicy.",
        search: "Adres",
        searchPlaceholder: "np. Lipowa 5, Mazury",
        searchBtn: "Szukaj",
        directions: "Dojazd (opcjonalnie)",
        directionsPlaceholder: "np. wjazd od strony lasu, przy lipie",
        coords: "Pinezka: {{lat}}, {{lng}}",
        noPin: "Kliknij na mapie lub wyszukaj adres, aby postawić pinezkę.",
        save: "Zapisz lokalizację",
      },
```

- [ ] **Step 2: Klucze `api.location.*` + walidacja**

W `api` dodaj podsekcję:
```ts
    location: {
      saved: "Zapisano lokalizację.",
      geocodeFailed: "Nie udało się wyszukać adresu. Spróbuj ponownie.",
      geocodeQuery: "Podaj adres do wyszukania.",
      notFound: "Nie znaleziono lokalizacji.",
    },
```
W `api.validation` dodaj `location`:
```ts
      location: {
        lat: "Nieprawidłowa szerokość geograficzna.",
        lng: "Nieprawidłowa długość geograficzna.",
        addressMax: "Adres jest za długi.",
        directionsMax: "Opis dojazdu jest za długi.",
        coordsRequired: "Ustaw pinezkę na mapie.",
      },
```
(Dostosuj strukturę `api.validation` do realnej.)

- [ ] **Step 3: Typecheck + build**

Run: `cd frontend && npx tsc --noEmit && npx vite build`
Expected: brak błędów; build OK.

- [ ] **Step 4: Weryfikacja na żywo (AUTOR)**

`/konto/lokalizacja`: wpisz adres → „Szukaj" → wybierz wynik (mapa skacze, pinezka staje); przeciągnij pinezkę; wpisz dojazd; „Zapisz". Wejdź ponownie — pinezka i pola wczytane. Klik na mapie też stawia pinezkę.

- [ ] **Step 5: Checkpoint — autor commituje (front gotowy).**

---

## Self-Review (wykonane przy pisaniu planu)

- **Pokrycie specu:** kolumny `loc_*` — B0 ✓; zod (zakresy + „oba albo żadne" + długości) — B1 ✓; geocode proxy Nominatim (User-Agent, PL) — B2 ✓; get/update_location — B3 ✓; router GET/PATCH/geocode + montaż — B4 ✓; deps Leaflet + CSS — F0 ✓; api — F1 ✓; mapa+pinezka+fix ikony — F2 ✓; hook+widok (wyszukiwarka jawnym przyciskiem, dojazd, zapis, load) — F3 ✓; i18n — F4 ✓.
- **Spójność typów:** `LocationData` (back ↔ front) {lat,lng,address,directions}; `GeocodeResult` {label,lat,lng} (back ↔ front); `FieldMapPicker` value/onChange `{lat,lng}`. ✓
- **Kolejność i18n:** F4 przed typecheckami F2/F3 (typowane `t`). Zaznaczone.
- **Reużycie:** `useTk`, `apiGet`/`apiSend`, `requireAuth`/`requireFarmer`, `writeAudit`, `validationFields`, wzorzec `account_api`/`query/users`. Brak duplikacji.
- **Ryzyka:** wersja `react-leaflet` vs React (nota w F0); import `.png` w Vite + deklaracja modułu (nota w F2); `env.app.url` realna ścieżka (nota w B2); kształt `apiGet` (nota w F1) — wszystkie z jawnymi „SPRAWDŹ".
- **Krawędzie:** brak lokalizacji → mapa centruje PL; klik/drag/wyszukiwarka — trzy drogi ustawienia pinezki; geocode tylko na jawny przycisk (polityka Nominatim).
