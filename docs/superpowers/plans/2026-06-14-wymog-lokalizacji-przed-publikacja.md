# Wymóg lokalizacji przed publikacją oferty — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Zasada repo (CLAUDE.md): Claude/worker NIE commituje.** „Checkpoint" = miejsce, gdzie AUTOR przegląda i commituje ręcznie. Kroki na żywym serwerze/przeglądarce (curl, UI) to kroki AUTORA — worker je pomija i odnotowuje.

**Goal:** Rolnik może zapisywać oferty jako szkice bez lokalizacji, ale opublikowanie oferty (`create_offer` z `publish=true`) oraz przywrócenie z archiwum (`restore_offer`) wymaga ustawionej lokalizacji gospodarstwa.

**Architecture:** Egzekwowanie w warstwie zapytań backendu (jedno źródło prawdy): nowy helper `has_location(userId)` sprawdzany w `create_offer` (gdy publish) i `restore_offer`; przy braku → koperta `fail('api.offers.locationRequired')` (trasy mapują na 400). Front: `useOfferForm` dociąga status lokalizacji i wystawia `hasLocation`; `OfferForm` blokuje „Opublikuj" + pokazuje Alert z linkiem (tylko przy tworzeniu); fallback na błąd backendu przez istniejącą obsługę `ApiError` w `submit`.

**Tech Stack:** Express + mysql2 + Vitest (backend); React + Mantine + react-i18next (front).

**Spec:** `docs/superpowers/specs/2026-06-14-wymog-lokalizacji-przed-publikacja-design.md`

---

## File Structure

**Backend — tworzone:**
- `backend/src/query/users/has_location.ts` — `has_location(userId): Promise<boolean>`.
- `backend/src/query/users/__test/has_location.test.ts` — test (mock `pool`).

**Backend — modyfikowane:**
- `backend/src/query/offers/create_offer.ts` — bramka przy `publish`.
- `backend/src/query/offers/restore_offer.ts` — bramka przy przywracaniu.

**Frontend — modyfikowane:**
- `frontend/src/core/locale/locale.ts` — `api.offers.locationRequired`, `offers.form.locationRequired`, `offers.form.locationRequiredLink`.
- `frontend/src/pages/Account/offer/useOfferForm.ts` — `hasLocation`.
- `frontend/src/pages/Account/offer/OfferForm.tsx` — Alert + blokada „Opublikuj".

---

## Task B1: `has_location` — TDD

**Files:**
- Create: `backend/src/query/users/has_location.ts`
- Test: `backend/src/query/users/__test/has_location.test.ts`

- [ ] **Step 1: Napisz test (mock `pool`)**

Create `backend/src/query/users/__test/has_location.test.ts`:
```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const execute = vi.fn();
vi.mock('../../../db/pool.js', () => ({ pool: { execute } }));

import { has_location } from '../has_location';

beforeEach(() => execute.mockReset());

describe('has_location', () => {
  it('true gdy lat i lng ustawione', async () => {
    execute.mockResolvedValue([[{ loc_lat: '52.1', loc_lng: '19.2' }]]);
    expect(await has_location(1)).toBe(true);
  });
  it('false gdy brak wiersza (user nie istnieje)', async () => {
    execute.mockResolvedValue([[]]);
    expect(await has_location(1)).toBe(false);
  });
  it('false gdy lat null', async () => {
    execute.mockResolvedValue([[{ loc_lat: null, loc_lng: '19.2' }]]);
    expect(await has_location(1)).toBe(false);
  });
  it('false gdy lng null', async () => {
    execute.mockResolvedValue([[{ loc_lat: '52.1', loc_lng: null }]]);
    expect(await has_location(1)).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/query/users/__test/has_location.test.ts`
Expected: FAIL (brak modułu `../has_location`).

- [ ] **Step 3: Implementacja**

Create `backend/src/query/users/has_location.ts`:
```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface Row extends RowDataPacket {
  loc_lat: string | null;
  loc_lng: string | null;
}

/** True, gdy rolnik ma ustawioną lokalizację pola (oba loc_lat i loc_lng niepuste). */
export const has_location = async (userId: number): Promise<boolean> => {
  const [rows] = await pool.execute<Row[]>(
    `SELECT loc_lat, loc_lng FROM users WHERE id = :userId LIMIT 1`,
    { userId },
  );
  const r = rows[0];
  return !!r && r.loc_lat !== null && r.loc_lng !== null;
};
```

- [ ] **Step 4: Uruchom — PASS + tsc**

Run: `cd backend && npx vitest run src/query/users/__test/has_location.test.ts && npx tsc --noEmit`
Expected: PASS (4 testy); tsc bez błędów.

---

## Task B2: Bramka w `create_offer` i `restore_offer`

> Brak testów jednostkowych — te funkcje są ściśle związane z bazą (INSERT/UPDATE), a repo nie ma harnessu testów DB-owych. Weryfikacja: curl e2e (AUTOR, Step 4). To świadoma decyzja, nie luka.

**Files:**
- Modify: `backend/src/query/offers/create_offer.ts`
- Modify: `backend/src/query/offers/restore_offer.ts`

- [ ] **Step 1: `create_offer` — import + bramka**

W `backend/src/query/offers/create_offer.ts` dodaj import obok pozostałych (po linii `import { sync_offer_photos } from './sync_offer_photos.js';`):
```ts
import { has_location } from '../users/has_location.js';
```

Następnie na POCZĄTKU bloku `try {` w `create_offer` (tuż przed `const pkg = await resolvePackage(...)`) dodaj:
```ts
    // Publikacja wymaga ustawionej lokalizacji gospodarstwa (oferta musi być znajdowalna).
    // Szkic (publish=false) bez tego wymogu.
    if (input.publish && !(await has_location(ctx.sellerId))) {
      return fail('api.offers.locationRequired');
    }
```

- [ ] **Step 2: `restore_offer` — import + bramka**

W `backend/src/query/offers/restore_offer.ts` dodaj import (po linii `import type { CreateOfferContext } from './create_offer.js';`):
```ts
import { has_location } from '../users/has_location.js';
```

Następnie na POCZĄTKU bloku `try {` w `restore_offer` (tuż przed `const [result] = await pool.execute<ResultSetHeader>(`) dodaj:
```ts
    // Przywrócenie z archiwum ponownie upublicznia ofertę → wymaga lokalizacji.
    if (!(await has_location(ctx.sellerId))) {
      return fail('api.offers.locationRequired');
    }
```

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 4: Weryfikacja e2e (curl — AUTOR, serwer :4000)**

Konto testowe to rolnik (`tester@prostozpola.local`). Najpierw USUŃ lokalizację, sprawdź blokadę publikacji, potem USTAW i sprawdź sukces.
```bash
cd /home/maciej/www/ogrodnik/backend
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"tester@prostozpola.local","password":"Tester123!"}' | sed -n 's/.*"accessToken":"\([^"]*\)".*/\1/p')

# 1) bez lokalizacji (wyzeruj) → publikacja MUSI odpaść
curl -s -X PATCH http://localhost:4000/api/location -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"lat":null,"lng":null,"address":null,"directions":null}' >/dev/null
curl -s -X POST http://localhost:4000/api/offers -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Jabłka test","categoryId":1,"unitId":1,"pickupCrate":true,"priceCrate":3.5,"pickupSelfHarvest":false,"durationDays":14,"publish":true}'; echo

# 2) szkic bez lokalizacji → MUSI przejść
curl -s -X POST http://localhost:4000/api/offers -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Jabłka szkic","categoryId":1,"unitId":1,"pickupCrate":true,"priceCrate":3.5,"pickupSelfHarvest":false,"durationDays":14,"publish":false}'; echo

# 3) ustaw lokalizację → publikacja MUSI przejść
curl -s -X PATCH http://localhost:4000/api/location -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"lat":50.06,"lng":19.94,"address":"Kraków","directions":null}' >/dev/null
curl -s -X POST http://localhost:4000/api/offers -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Jabłka pub","categoryId":1,"unitId":1,"pickupCrate":true,"priceCrate":3.5,"pickupSelfHarvest":false,"durationDays":14,"publish":true}'; echo
```
Expected: (1) `{"message":"api.offers.locationRequired","error":true,...}`; (2) `api.offers.saved`; (3) `api.offers.published`.
(Jeśli `categoryId`/`unitId`=1 nie istnieją w dev DB, podmień na realne ID z `SELECT id FROM categories/units LIMIT 1`.)

- [ ] **Step 5: Checkpoint — autor commituje (backend gotowy).**

---

## Task F1: i18n (klucze front)

**Files:** Modify `frontend/src/core/locale/locale.ts`.

- [ ] **Step 1: `api.offers.locationRequired`**

W `locale.ts`, w obiekcie `api.offers`, po linii `photosFailed: "Ofertę zapisano, ale nie udało się zapisać zdjęć. Spróbuj dodać je ponownie w edycji.",` dodaj:
```ts
      locationRequired: "Najpierw ustaw lokalizację gospodarstwa, aby opublikować ofertę.",
```

- [ ] **Step 2: `offers.form.*` (Alert + link)**

W `locale.ts`, w obiekcie `offers.form`, po linii `publish: "Opublikuj ofertę",` dodaj:
```ts
      locationRequired: "Aby opublikować ofertę, najpierw ustaw lokalizację gospodarstwa.",
      locationRequiredLink: "Ustaw lokalizację",
```

- [ ] **Step 3: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task F2: `useOfferForm` — `hasLocation`

**Files:** Modify `frontend/src/pages/Account/offer/useOfferForm.ts`.

- [ ] **Step 1: Import `getLocation`**

W `useOfferForm.ts` dodaj import po bloku importów z `'../../../api/offers'`:
```ts
import { getLocation } from '../../../api/location';
```

- [ ] **Step 2: Stan `hasLocation`**

Po linii `const [loading, setLoading] = useState(true);` dodaj:
```ts
  // Czy rolnik ma ustawioną lokalizację — gate publikacji nowej oferty (backend wymusza to twardo).
  const [hasLocation, setHasLocation] = useState(false);
```

- [ ] **Step 3: Dociągnij lokalizację w efekcie**

W `useEffect`, w linii `const [cats, uns] = await Promise.all([getCategories(), getUnits()]);` zamień na:
```ts
        const [cats, uns, loc] = await Promise.all([getCategories(), getUnits(), getLocation()]);
```
oraz tuż po `setUnits(uns);` dodaj:
```ts
        setHasLocation(loc.lat !== null && loc.lng !== null);
```

- [ ] **Step 4: Zwróć `hasLocation`**

W obiekcie `return { ... }` dodaj `hasLocation,` (np. po `canPublish,`):
```ts
    canPublish,
    hasLocation,
```

- [ ] **Step 5: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task F3: `OfferForm` — Alert + blokada „Opublikuj"

**Files:** Modify `frontend/src/pages/Account/offer/OfferForm.tsx`.

- [ ] **Step 1: Importy**

W `OfferForm.tsx` w imporcie z `@mantine/core` dodaj `Alert`, `Anchor`, `Tooltip` (do istniejącej listy):
```ts
import {
  Alert,
  Anchor,
  Button,
  Center,
  Group,
  Loader,
  Modal,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
```
W imporcie z `'lucide-react'` dodaj `MapPin`:
```ts
import { Eye, MapPin } from 'lucide-react';
```
Po linii `import { useParams } from 'react-router-dom';` dodaj `Link`:
```ts
import { Link, useParams } from 'react-router-dom';
```

- [ ] **Step 2: Destrukturyzacja `hasLocation`**

Zamień linię `const { form, categories, units, isPackage, canPublish, loading, submitting, submittingMode, submit, isEdit } =` na:
```ts
  const { form, categories, units, isPackage, canPublish, hasLocation, loading, submitting, submittingMode, submit, isEdit } =
```

- [ ] **Step 3: Alert + blokada przycisku**

Zamień cały blok przycisków (od `<Group justify="space-between">` do zamykającego `</Group>` z przyciskami) na:
```tsx
      {!isEdit && !hasLocation && (
        <Alert color="yellow" variant="light" icon={<MapPin size={18} />}>
          {t('offers.form.locationRequired')}{' '}
          <Anchor component={Link} to="/konto/lokalizacja">
            {t('offers.form.locationRequiredLink')}
          </Anchor>
        </Alert>
      )}
      <Group justify="space-between">
        <Button
          variant="subtle"
          color="forest.9"
          radius="xl"
          leftSection={<Eye size={18} />}
          onClick={preview.open}
        >
          {t('offers.form.preview.cta')}
        </Button>
        <Group>
          {!isEdit && (
            <Button
              variant="default"
              radius="xl"
              loading={submittingMode === 'draft'}
              disabled={submitting}
              onClick={() => void submit(false)}
            >
              {t('offers.form.saveDraft')}
            </Button>
          )}
          <Tooltip label={t('offers.form.locationRequired')} disabled={isEdit || hasLocation}>
            <Button
              color="tomato"
              radius="xl"
              loading={submittingMode === 'publish'}
              disabled={!canPublish || submitting || (!isEdit && !hasLocation)}
              onClick={() => void submit(true)}
            >
              {isEdit ? t('offers.form.save') : t('offers.form.publish')}
            </Button>
          </Tooltip>
        </Group>
      </Group>
```
(Uwaga: w trybie edycji bramki nie ma — „Zapisz zmiany" idzie przez `updateOffer`, który nie zmienia statusu, więc nie dotyka backendowej bramki publikacji.)

- [ ] **Step 4: Typecheck + eslint + build**

Run: `cd frontend && npx tsc --noEmit && npx eslint src/pages/Account/offer src/core/locale/locale.ts && npx vite build`
Expected: brak błędów; build OK.

- [ ] **Step 5: Weryfikacja na żywo (AUTOR)**

Zaloguj się jako rolnik bez lokalizacji (wyzeruj na `/konto/lokalizacja`): wejdź w „Dodaj ofertę" → przycisk „Opublikuj ofertę" zablokowany (tooltip), widoczny Alert z linkiem; „Zapisz szkic" działa. Ustaw lokalizację → „Opublikuj" odblokowany i publikuje. (Fallback: gdyby usunąć lokalizację tuż przed publikacją, backend zwróci `api.offers.locationRequired` → notyfikacja na czerwono.)

- [ ] **Step 6: Checkpoint — autor commituje (front gotowy).**

---

## Self-Review (wykonane przy pisaniu planu)

- **Pokrycie specu:** `has_location` — B1 ✓; bramka `create_offer` (publish) — B2/Step1 ✓; bramka `restore_offer` — B2/Step2 ✓; klucz `api.offers.locationRequired` — F1 ✓; `hasLocation` w hooku — F2 ✓; Alert + blokada „Opublikuj" + link, „Zapisz szkic" działa — F3 ✓; fallback na błąd backendu — działa przez istniejącą obsługę `ApiError` w `useOfferForm.submit` (klucz i18n z F1), odnotowane w F3/Step5.
- **Spójność typów/nazw:** `has_location(userId): Promise<boolean>` używane jednakowo w create/restore; `hasLocation: boolean` z hooka konsumowane w `OfferForm`; klucz `api.offers.locationRequired` zwracany przez backend i tłumaczony na froncie (ten sam string).
- **Decyzja o testach:** B2 bez testów jednostkowych (DB-coupled, brak harnessu) — jawnie odnotowane, weryfikacja curl (autor). TDD tam, gdzie czyste (`has_location`, mock `pool`).
- **Zakres/edycja:** bramka UI tylko przy tworzeniu (`!isEdit`), bo edycja nie publikuje. Backendowa bramka i tak chroni `create_offer`/`restore_offer` niezależnie od UI.
- **Reużycie:** `getLocation` (istniejące API), wzorzec `fail()`/koperta, obsługa `ApiError` w `submit`. Brak duplikacji.
