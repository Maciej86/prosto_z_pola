# Oferty — Etap 1, Podkrok ② (formularz dodaj/edytuj + edytor opisu + jednostki) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Zasada repo (CLAUDE.md): Claude/worker NIE commituje.** Kroki „Checkpoint" = miejsce, gdzie AUTOR przegląda i commituje ręcznie. Worker NIE uruchamia `git commit`/`git push`.

**Goal:** Rolnik tworzy i edytuje ofertę: sekcje „Co oferujesz?" (nazwa, kategoria, opis w prostym edytorze) + „Cena i odbiór" (sposoby odbioru z cenami, jednostka z bazy, „opakowanie" = zawartość + ilość), zapis jako szkic lub publikacja.

**Architecture:** Backend dokłada zapytania `create_offer`/`update_offer`/`get_my_offer` + trasy POST/PATCH/GET pod istniejący chroniony router `offers_api`, walidacja zod (kształt + reguły odbioru/cen) i walidacja zależna od bazy (`is_package`) w zapytaniu; opis sanityzowany (`sanitize-html`). Front: edytor `@mantine/tiptap`, hook `useOfferForm` (ładowanie do edycji + submit), widok formularza w `AddOfferTab` (współdzielony dla nowej i edycji), trasa `/konto/oferty/:id/edytuj`.

**Tech Stack:** Express + mysql2 + zod v4 + sanitize-html (backend, Vitest); React + Mantine v9 + @mantine/tiptap + react-router + i18next (front).

**Zależności wymagające instalacji:**
- backend: `sanitize-html`, `@types/sanitize-html` (dev)
- frontend: `@mantine/tiptap`, `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/pm`

**Zakres ②:** tworzenie + edycja + zapis szkic/publikacja. **Poza ②:** akcje statusów (archiwizuj/przywróć/zakończ/usuń) → Podkrok ③; zdjęcia/lokalizacja/harmonogram → dalsze etapy.

---

## File Structure

**Backend — tworzone:**
- `backend/src/lib/sanitize-description.ts` — sanityzacja HTML opisu (biała lista tagów).
- `backend/src/lib/__test/sanitize-description.test.ts`
- `backend/src/config/__test/offer-schemas.test.ts`
- `backend/src/query/offers/get_my_offer.ts`
- `backend/src/query/offers/create_offer.ts`
- `backend/src/query/offers/update_offer.ts`

**Backend — modyfikowane:**
- `backend/src/config/schemas.ts` — `createOfferSchema`, `updateOfferSchema`.
- `backend/src/routes/offers_api.ts` — POST `/offers`, GET `/offers/:id`, PATCH `/offers/:id`.

**Frontend — tworzone:**
- `frontend/src/components/OfferDescriptionEditor.tsx`
- `frontend/src/pages/account/useOfferForm.ts`

**Frontend — modyfikowane:**
- `frontend/src/main.tsx` — import `@mantine/tiptap/styles.css`.
- `frontend/src/types/models.ts` — `OfferInput`, `OfferDetail`.
- `frontend/src/api/offers.ts` — `getMyOffer`, `createOffer`, `updateOffer`.
- `frontend/src/pages/account/tabs/AddOfferTab.tsx` — pełny formularz (nowa + edycja).
- `frontend/src/core/router.tsx` — trasa `/konto/oferty/:id/edytuj`.
- `frontend/src/pages/account/tabs/OffersTab.tsx` — link „Edytuj" na karcie.
- `frontend/src/core/locale/locale.ts` — `offers.form.*` + `api.validation.offer.*` + (istniejące `api.offers.*`).

---

## Task B0: Instalacja zależności backendu

**Files:** `backend/package.json`

- [ ] **Step 1: Zainstaluj sanitize-html**

Run:
```bash
cd /home/maciej/www/ogrodnik/backend
npm install sanitize-html
npm install -D @types/sanitize-html
```
Expected: dopisane do `package.json`, brak błędów.

- [ ] **Step 2: Checkpoint — autor commituje (lockfile + package.json)**

---

## Task B1: Sanityzacja opisu (`sanitize-description.ts`) — TDD

**Files:**
- Create: `backend/src/lib/sanitize-description.ts`
- Test: `backend/src/lib/__test/sanitize-description.test.ts`

- [ ] **Step 1: Napisz test**

Create `backend/src/lib/__test/sanitize-description.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { sanitizeDescription } from '../sanitize-description';

describe('sanitizeDescription', () => {
  it('zachowuje dozwolone tagi formatowania', () => {
    const html = '<p>Świeże <strong>jabłka</strong> i <em>gruszki</em></p><ul><li>raz</li></ul><ol><li>dwa</li></ol>';
    expect(sanitizeDescription(html)).toBe(html);
  });

  it('usuwa <script> i jego zawartość', () => {
    expect(sanitizeDescription('<p>ok</p><script>alert(1)</script>')).toBe('<p>ok</p>');
  });

  it('usuwa linki i obrazki (spoza białej listy)', () => {
    expect(sanitizeDescription('<a href="http://zlo">klik</a>')).toBe('klik');
    expect(sanitizeDescription('<img src="x" onerror="alert(1)">')).toBe('');
  });

  it('usuwa atrybuty zdarzeń (onclick itp.)', () => {
    expect(sanitizeDescription('<p onclick="evil()">tekst</p>')).toBe('<p>tekst</p>');
  });

  it('pusty/whitespace → pusty string', () => {
    expect(sanitizeDescription('   ')).toBe('');
    expect(sanitizeDescription('')).toBe('');
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/lib/__test/sanitize-description.test.ts`
Expected: FAIL (brak modułu).

- [ ] **Step 3: Implementacja**

Create `backend/src/lib/sanitize-description.ts`:
```ts
import sanitizeHtml from 'sanitize-html';

/**
 * Czyści HTML opisu oferty do BIAŁEJ LISTY tagów formatowania z edytora
 * (pogrubienie, kursywa, listy, akapity). Wszystko inne — linki, obrazki,
 * `<script>`, atrybuty zdarzeń, style — jest usuwane. Opis jest publiczny,
 * więc to nasza główna ochrona przed XSS. Wynik jest też przycięty (trim).
 */
export const sanitizeDescription = (raw: string): string =>
  sanitizeHtml(raw, {
    allowedTags: ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li'],
    allowedAttributes: {}, // żadnych atrybutów (w tym href, src, on*)
    disallowedTagsMode: 'discard',
  }).trim();
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/lib/__test/sanitize-description.test.ts`
Expected: PASS (5 testów).

- [ ] **Step 5: Checkpoint — autor commituje**

---

## Task B2: Schematy zod (`createOfferSchema`, `updateOfferSchema`) — TDD

**Files:**
- Modify: `backend/src/config/schemas.ts`
- Test: `backend/src/config/__test/offer-schemas.test.ts`

- [ ] **Step 1: Napisz test**

Create `backend/src/config/__test/offer-schemas.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { createOfferSchema } from '../schemas';

const base = {
  title: 'Jabłka Szampion',
  categoryId: 1,
  unitId: 1,
  description: null,
  packageUnit: null,
  packageAmount: null,
  pickupCrate: true,
  priceCrate: 2.4,
  pickupSelfHarvest: false,
  priceSelfHarvest: null,
  quantityAvailable: 100,
  minPurchase: 5,
  pesticideFree: true,
  publish: false,
};

describe('createOfferSchema', () => {
  it('akceptuje poprawną ofertę', () => {
    expect(createOfferSchema.safeParse(base).success).toBe(true);
  });

  it('odrzuca tytuł krótszy niż 2 znaki', () => {
    const r = createOfferSchema.safeParse({ ...base, title: 'a' });
    expect(r.success).toBe(false);
  });

  it('wymaga co najmniej jednego sposobu odbioru', () => {
    const r = createOfferSchema.safeParse({ ...base, pickupCrate: false, pickupSelfHarvest: false, priceCrate: null });
    expect(r.success).toBe(false);
  });

  it('wymaga ceny dla zaznaczonego odbioru w skrzynkach', () => {
    const r = createOfferSchema.safeParse({ ...base, pickupCrate: true, priceCrate: null });
    expect(r.success).toBe(false);
  });

  it('wymaga ceny dla zaznaczonego zbioru samodzielnego', () => {
    const r = createOfferSchema.safeParse({ ...base, pickupSelfHarvest: true, priceSelfHarvest: null });
    expect(r.success).toBe(false);
  });

  it('odrzuca ujemną cenę', () => {
    const r = createOfferSchema.safeParse({ ...base, priceCrate: -1 });
    expect(r.success).toBe(false);
  });
});
```

- [ ] **Step 2: Uruchom — FAIL**

Run: `cd backend && npx vitest run src/config/__test/offer-schemas.test.ts`
Expected: FAIL (brak `createOfferSchema`).

- [ ] **Step 3: Implementacja — dopisz na końcu `src/config/schemas.ts`**

```ts
/**
 * Pola oferty wspólne dla tworzenia i edycji. `message` = KLUCZ i18n.
 * UWAGA: reguła „jednostka=opakowanie wymaga package_*" NIE jest tu — zależy od
 * `units.is_package` z bazy, więc walidujemy ją w zapytaniu (create/update_offer).
 */
const offerObject = z.object({
  title: z.string().trim().min(2, 'api.validation.offer.titleMin').max(160, 'api.validation.offer.titleMax'),
  categoryId: z.number({ message: 'api.validation.offer.categoryRequired' }).int().positive('api.validation.offer.categoryRequired'),
  unitId: z.number({ message: 'api.validation.offer.unitRequired' }).int().positive('api.validation.offer.unitRequired'),
  description: z.string().max(20000, 'api.validation.offer.descriptionMax').nullable().optional(),
  packageUnit: z.enum(['kg', 'piece']).nullable().optional(),
  packageAmount: z.number().positive('api.validation.offer.packageAmount').nullable().optional(),
  pickupCrate: z.boolean(),
  priceCrate: z.number().positive('api.validation.offer.price').nullable().optional(),
  pickupSelfHarvest: z.boolean(),
  priceSelfHarvest: z.number().positive('api.validation.offer.price').nullable().optional(),
  quantityAvailable: z.number().nonnegative('api.validation.offer.nonNegative').nullable().optional(),
  minPurchase: z.number().nonnegative('api.validation.offer.nonNegative').nullable().optional(),
  pesticideFree: z.boolean(),
});

// Reguły zależności między polami (odbiór + ceny). Stosujemy do obu schematów.
const withPickupRules = <T extends typeof offerObject | ReturnType<typeof offerObject.extend>>(schema: T) =>
  schema
    .refine((v) => v.pickupCrate || v.pickupSelfHarvest, {
      message: 'api.validation.offer.pickupRequired',
      path: ['pickupCrate'],
    })
    .refine((v) => !v.pickupCrate || (v.priceCrate != null && v.priceCrate > 0), {
      message: 'api.validation.offer.priceCrateRequired',
      path: ['priceCrate'],
    })
    .refine((v) => !v.pickupSelfHarvest || (v.priceSelfHarvest != null && v.priceSelfHarvest > 0), {
      message: 'api.validation.offer.priceSelfHarvestRequired',
      path: ['priceSelfHarvest'],
    });

/** Tworzenie oferty: pola + flaga `publish` (true → status active, false → draft). */
export const createOfferSchema = withPickupRules(offerObject.extend({ publish: z.boolean().default(false) }));
export type CreateOfferInput = z.infer<typeof createOfferSchema>;

/** Edycja oferty: te same pola (bez `publish` — status zmienia osobna trasa w ③). */
export const updateOfferSchema = withPickupRules(offerObject);
export type UpdateOfferInput = z.infer<typeof updateOfferSchema>;
```

- [ ] **Step 4: Uruchom — PASS**

Run: `cd backend && npx vitest run src/config/__test/offer-schemas.test.ts && npx tsc --noEmit`
Expected: PASS (6 testów); tsc bez błędów.

- [ ] **Step 5: Checkpoint — autor commituje**

---

## Task B3: Zapytanie `get_my_offer`

**Files:** Create `backend/src/query/offers/get_my_offer.ts`

- [ ] **Step 1: Implementacja**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

/** Pełna oferta rolnika do formularza edycji. Wiąże `seller_id` (tylko własne). */
export interface OfferDetailRow {
  id: number;
  title: string;
  categoryId: number;
  description: string | null;
  unitId: number;
  packageUnit: 'kg' | 'piece' | null;
  packageAmount: number | null;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  minPurchase: number | null;
  pesticideFree: boolean;
  status: 'draft' | 'scheduled' | 'active' | 'archived' | 'finished';
}

interface DbRow extends RowDataPacket {
  id: number;
  title: string;
  category_id: number;
  description: string | null;
  unit_id: number;
  package_unit: 'kg' | 'piece' | null;
  package_amount: string | null;
  pickup_crate: number;
  price_crate: string | null;
  pickup_self_harvest: number;
  price_self_harvest: string | null;
  quantity_available: string | null;
  min_purchase: string | null;
  pesticide_free: number;
  status: OfferDetailRow['status'];
}

const num = (v: string | null): number | null => (v === null ? null : Number(v));

export const get_my_offer = async (sellerId: number, offerId: number): Promise<OfferDetailRow | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT id, title, category_id, description, unit_id, package_unit, package_amount,
            pickup_crate, price_crate, pickup_self_harvest, price_self_harvest,
            quantity_available, min_purchase, pesticide_free, status
       FROM offers
      WHERE id = :offerId AND seller_id = :sellerId
      LIMIT 1`,
    { offerId, sellerId },
  );
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    title: r.title,
    categoryId: r.category_id,
    description: r.description,
    unitId: r.unit_id,
    packageUnit: r.package_unit,
    packageAmount: num(r.package_amount),
    pickupCrate: r.pickup_crate === 1,
    priceCrate: num(r.price_crate),
    pickupSelfHarvest: r.pickup_self_harvest === 1,
    priceSelfHarvest: num(r.price_self_harvest),
    quantityAvailable: num(r.quantity_available),
    minPurchase: num(r.min_purchase),
    pesticideFree: r.pesticide_free === 1,
    status: r.status,
  };
};
```

- [ ] **Step 2: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task B4: Zapytanie `create_offer`

**Files:** Create `backend/src/query/offers/create_offer.ts`

Wprowadzamy wspólny helper walidacji „opakowania" (użyje go też `update_offer`).

- [ ] **Step 1: Implementacja**

```ts
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { sanitizeDescription } from '../../lib/sanitize-description.js';
import type { CreateOfferInput } from '../../config/schemas.js';

interface UnitFlagRow extends RowDataPacket {
  is_package: number;
}

/**
 * Walidacja zależna od bazy: jeśli wybrana jednostka to „opakowanie"
 * (`is_package=1`), wymaga `packageUnit` + dodatniego `packageAmount`; w przeciwnym
 * razie wymusza ich brak. Zwraca znormalizowane (packageUnit, packageAmount) lub błąd.
 */
const resolvePackage = async (
  unitId: number,
  packageUnit: 'kg' | 'piece' | null | undefined,
  packageAmount: number | null | undefined,
): Promise<{ ok: true; packageUnit: 'kg' | 'piece' | null; packageAmount: number | null } | { ok: false; messageKey: string }> => {
  const [rows] = await pool.execute<UnitFlagRow[]>(
    `SELECT is_package FROM units WHERE id = :unitId LIMIT 1`,
    { unitId },
  );
  const unit = rows[0];
  if (!unit) return { ok: false, messageKey: 'api.validation.offer.unitRequired' };
  if (unit.is_package === 1) {
    if (!packageUnit || packageAmount == null || packageAmount <= 0) {
      return { ok: false, messageKey: 'api.validation.offer.packageRequired' };
    }
    return { ok: true, packageUnit, packageAmount };
  }
  // zwykła jednostka → ignorujemy pola opakowania
  return { ok: true, packageUnit: null, packageAmount: null };
};

const sanitizeOrNull = (description: string | null | undefined): string | null => {
  if (!description) return null;
  const clean = sanitizeDescription(description);
  return clean.length === 0 ? null : clean;
};

export interface CreateOfferContext {
  sellerId: number;
  userEmail: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * Tworzy ofertę rolnika. `publish` → status 'active' + published_at=teraz,
 * inaczej 'draft'. Opis sanityzowany. Zwraca kopertę z { id }.
 */
export const create_offer = async (
  input: CreateOfferInput,
  ctx: CreateOfferContext,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    const pkg = await resolvePackage(input.unitId, input.packageUnit, input.packageAmount);
    if (!pkg.ok) return fail(pkg.messageKey);

    const description = sanitizeOrNull(input.description);
    if (description && description.length > 5000) return fail('api.validation.offer.descriptionMax');

    const status = input.publish ? 'active' : 'draft';
    const publishedAt = input.publish ? new Date() : null;

    let offerId: number;
    try {
      const [result] = await pool.execute<ResultSetHeader>(
        `INSERT INTO offers
           (seller_id, category_id, title, description, unit_id, package_unit, package_amount,
            pickup_crate, price_crate, pickup_self_harvest, price_self_harvest,
            quantity_available, min_purchase, pesticide_free, status, published_at)
         VALUES
           (:sellerId, :categoryId, :title, :description, :unitId, :packageUnit, :packageAmount,
            :pickupCrate, :priceCrate, :pickupSelfHarvest, :priceSelfHarvest,
            :quantityAvailable, :minPurchase, :pesticideFree, :status, :publishedAt)`,
        {
          sellerId: ctx.sellerId,
          categoryId: input.categoryId,
          title: input.title,
          description,
          unitId: input.unitId,
          packageUnit: pkg.packageUnit,
          packageAmount: pkg.packageAmount,
          pickupCrate: input.pickupCrate,
          priceCrate: input.priceCrate ?? null,
          pickupSelfHarvest: input.pickupSelfHarvest,
          priceSelfHarvest: input.priceSelfHarvest ?? null,
          quantityAvailable: input.quantityAvailable ?? null,
          minPurchase: input.minPurchase ?? null,
          pesticideFree: input.pesticideFree,
          status,
          publishedAt,
        },
      );
      offerId = result.insertId;
    } catch (e) {
      // FK kategorii (lub jednostki) nie istnieje → traktujemy jak błąd walidacji pola.
      if (typeof e === 'object' && e !== null && (e as { code?: string }).code === 'ER_NO_REFERENCED_ROW_2') {
        return fail('api.validation.offer.categoryRequired');
      }
      throw e;
    }

    try {
      await writeAudit({
        userId: ctx.sellerId,
        userEmail: ctx.userEmail,
        action: input.publish ? 'publish' : 'create',
        entityType: 'offer',
        entityId: offerId,
        dataAfter: { id: offerId, status },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt create_offer nieudany', { err: e, offerId });
    }

    return ok(input.publish ? 'api.offers.published' : 'api.offers.saved', { id: offerId });
  } catch (error) {
    logger.error('Błąd create_offer', { error });
    return fail('api.server.error');
  }
};
```

- [ ] **Step 2: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task B5: Zapytanie `update_offer`

**Files:** Create `backend/src/query/offers/update_offer.ts`

Reużywamy logikę „opakowania"/sanityzacji przez wydzielenie do `create_offer.ts`. Eksportujemy z `create_offer.ts` `resolvePackage` i `sanitizeOrNull`.

- [ ] **Step 1: Wyeksportuj helpery z `create_offer.ts`**

W `backend/src/query/offers/create_offer.ts` zmień `const resolvePackage` na `export const resolvePackage` oraz `const sanitizeOrNull` na `export const sanitizeOrNull` (tylko słowo `export` z przodu — reszta bez zmian).

- [ ] **Step 2: Implementacja `update_offer.ts`**

```ts
import type { ResultSetHeader } from 'mysql2';
import { pool } from '../../db/pool.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import { ok, fail, type ApiEnvelope } from '../../lib/response.js';
import { resolvePackage, sanitizeOrNull, type CreateOfferContext } from './create_offer.js';
import type { UpdateOfferInput } from '../../config/schemas.js';

/**
 * Edytuje ofertę rolnika (tylko własną — WHERE seller_id). Nie zmienia statusu
 * (to robi osobna trasa w ③). Opis sanityzowany, „opakowanie" walidowane jak przy
 * tworzeniu. Brak/cudza oferta → api.offers.notFound.
 */
export const update_offer = async (
  offerId: number,
  input: UpdateOfferInput,
  ctx: CreateOfferContext,
): Promise<ApiEnvelope<{ id: number } | null>> => {
  try {
    const pkg = await resolvePackage(input.unitId, input.packageUnit, input.packageAmount);
    if (!pkg.ok) return fail(pkg.messageKey);

    const description = sanitizeOrNull(input.description);
    if (description && description.length > 5000) return fail('api.validation.offer.descriptionMax');

    let affected: number;
    try {
      const [result] = await pool.execute<ResultSetHeader>(
        `UPDATE offers SET
            category_id = :categoryId, title = :title, description = :description,
            unit_id = :unitId, package_unit = :packageUnit, package_amount = :packageAmount,
            pickup_crate = :pickupCrate, price_crate = :priceCrate,
            pickup_self_harvest = :pickupSelfHarvest, price_self_harvest = :priceSelfHarvest,
            quantity_available = :quantityAvailable, min_purchase = :minPurchase,
            pesticide_free = :pesticideFree
          WHERE id = :offerId AND seller_id = :sellerId`,
        {
          offerId,
          sellerId: ctx.sellerId,
          categoryId: input.categoryId,
          title: input.title,
          description,
          unitId: input.unitId,
          packageUnit: pkg.packageUnit,
          packageAmount: pkg.packageAmount,
          pickupCrate: input.pickupCrate,
          priceCrate: input.priceCrate ?? null,
          pickupSelfHarvest: input.pickupSelfHarvest,
          priceSelfHarvest: input.priceSelfHarvest ?? null,
          quantityAvailable: input.quantityAvailable ?? null,
          minPurchase: input.minPurchase ?? null,
          pesticideFree: input.pesticideFree,
        },
      );
      affected = result.affectedRows;
    } catch (e) {
      if (typeof e === 'object' && e !== null && (e as { code?: string }).code === 'ER_NO_REFERENCED_ROW_2') {
        return fail('api.validation.offer.categoryRequired');
      }
      throw e;
    }

    if (affected === 0) return fail('api.offers.notFound');

    try {
      await writeAudit({
        userId: ctx.sellerId,
        userEmail: ctx.userEmail,
        action: 'update',
        entityType: 'offer',
        entityId: offerId,
        dataAfter: { id: offerId },
        ip: ctx.ip,
        userAgent: ctx.userAgent,
      });
    } catch (e) {
      logger.error('Audyt update_offer nieudany', { err: e, offerId });
    }

    return ok('api.offers.saved', { id: offerId });
  } catch (error) {
    logger.error('Błąd update_offer', { error });
    return fail('api.server.error');
  }
};
```

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 4: Checkpoint — autor commituje (B3–B5)**

---

## Task B6: Trasy POST/GET/PATCH + weryfikacja

**Files:** Modify `backend/src/routes/offers_api.ts`

- [ ] **Step 1: Dodaj importy i trasy**

W `backend/src/routes/offers_api.ts` dodaj importy:
```ts
import { createOfferSchema, updateOfferSchema } from '../config/schemas.js';
import { validationFields } from '../lib/validation.js';
import { get_my_offer } from '../query/offers/get_my_offer.js';
import { create_offer } from '../query/offers/create_offer.js';
import { update_offer } from '../query/offers/update_offer.js';
```
Dodaj trasy (po istniejącym `GET /offers`):
```ts
/** GET /api/offers/:id — moja oferta do edycji. */
offersApi.get('/offers/:id', async (req, res) => {
  try {
    const offer = await get_my_offer(req.user!.id, Number(req.params.id));
    if (!offer) return res.status(404).json(fail('api.offers.notFound'));
    res.send(ok('', offer));
  } catch (error) {
    logger.error('Błąd /offers/:id (get)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** POST /api/offers — utwórz ofertę (szkic lub publikacja wg `publish`). */
offersApi.post('/offers', async (req, res) => {
  try {
    const result = createOfferSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }
    const envelope = await create_offer(result.data, {
      sellerId: req.user!.id,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(envelope.error ? 400 : 201).json(envelope);
  } catch (error) {
    logger.error('Błąd /offers (post)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});

/** PATCH /api/offers/:id — edytuj moją ofertę. */
offersApi.patch('/offers/:id', async (req, res) => {
  try {
    const result = updateOfferSchema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json(fail('api.validation.failed', { fields: validationFields(result.error) }));
    }
    const envelope = await update_offer(Number(req.params.id), result.data, {
      sellerId: req.user!.id,
      userEmail: null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(envelope.error ? 400 : 200).json(envelope);
  } catch (error) {
    logger.error('Błąd /offers/:id (patch)', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```
Uwaga kolejności: `GET /offers/:id` musi być zarejestrowany — Express dopasowuje po metodzie, więc współistnieje z `GET /offers`. Zostaw istniejące `GET /offers` (lista) bez zmian.

- [ ] **Step 2: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 3: Weryfikacja end-to-end (curl)**

Serwer dev (`tsx watch`) auto-przeładuje. Zaloguj testera i utwórz ofertę:
```bash
cd /home/maciej/www/ogrodnik/backend
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login -H 'Content-Type: application/json' -c /tmp/cj.txt \
  -d '{"email":"tester@prostozpola.local","password":"Tester123!"}' | sed -n 's/.*"accessToken":"\([^"]*\)".*/\1/p')
# utwórz jako publikacja
curl -s -X POST http://localhost:4000/api/offers -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Jabłka Szampion","categoryId":1,"unitId":1,"description":"<p>Słodkie <strong>jabłka</strong></p><script>alert(1)</script>","packageUnit":null,"packageAmount":null,"pickupCrate":true,"priceCrate":2.4,"pickupSelfHarvest":false,"priceSelfHarvest":null,"quantityAvailable":100,"minPurchase":5,"pesticideFree":true,"publish":true}'; echo
# lista
curl -s http://localhost:4000/api/offers -H "Authorization: Bearer $TOKEN"; echo
```
Expected: POST → `{"message":"api.offers.published","error":false,"data":{"id":N}}` (201). Lista pokazuje ofertę ze statusem `active`. (Sprawdź też w bazie, że `description` nie zawiera `<script>`.)
```bash
# walidacja: opakowanie bez detali → błąd
curl -s -X POST http://localhost:4000/api/offers -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Jajka","categoryId":5,"unitId":4,"packageUnit":null,"packageAmount":null,"pickupCrate":true,"priceCrate":10,"pickupSelfHarvest":false,"pesticideFree":false}'; echo
```
Expected: `{"message":"api.validation.offer.packageRequired","error":true,...}` (400). (`unitId:4` to „opakowanie".)
```bash
# GET :id i PATCH (podstaw ID utworzonej oferty jako $OID)
OID=<id z pierwszego POST>
curl -s http://localhost:4000/api/offers/$OID -H "Authorization: Bearer $TOKEN"; echo
curl -s -X PATCH http://localhost:4000/api/offers/$OID -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"title":"Jabłka Szampion (II klasa)","categoryId":1,"unitId":1,"packageUnit":null,"packageAmount":null,"pickupCrate":true,"priceCrate":2.0,"pickupSelfHarvest":false,"pesticideFree":true}'; echo
```
Expected: GET → pełna oferta; PATCH → `api.offers.saved`.

Posprzątaj testową ofertę po weryfikacji (opcjonalnie): `DELETE FROM offers WHERE seller_id=(SELECT id FROM users WHERE email='tester@prostozpola.local');`

- [ ] **Step 4: Checkpoint — autor commituje (backend ② gotowy)**

---

## Task F0: Instalacja zależności frontu + style

**Files:** `frontend/package.json`, `frontend/src/main.tsx`

- [ ] **Step 1: Instalacja**

Run:
```bash
cd /home/maciej/www/ogrodnik/frontend
npm install @mantine/tiptap @tiptap/react @tiptap/starter-kit @tiptap/pm
```
Expected: dopisane do `package.json`.

- [ ] **Step 2: Import stylów edytora**

W `frontend/src/main.tsx` po `import '@mantine/notifications/styles.css';` dodaj:
```ts
import '@mantine/tiptap/styles.css';
```

- [ ] **Step 3: Build sanity**

Run: `cd frontend && npx vite build`
Expected: build OK (ostrzeżenia Node/chunk pre-existing).

- [ ] **Step 4: Checkpoint — autor commituje (deps)**

---

## Task F1: Komponent `OfferDescriptionEditor`

**Files:** Create `frontend/src/components/OfferDescriptionEditor.tsx`

- [ ] **Step 1: Implementacja**

```tsx
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { RichTextEditor } from '@mantine/tiptap';

/**
 * Prosty edytor opisu oferty (Tiptap przez @mantine/tiptap). Pasek: pogrubienie,
 * kursywa, listy. Bez linków/obrazków — backend i tak sanityzuje do białej listy.
 * Komponent kontrolowany: `value` (HTML) + `onChange(html)`.
 */
export const OfferDescriptionEditor = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (html: string) => void;
}) => {
  const editor = useEditor({
    extensions: [StarterKit],
    content: value,
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });

  return (
    <RichTextEditor editor={editor}>
      <RichTextEditor.Toolbar sticky stickyOffset={0}>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.Bold />
          <RichTextEditor.Italic />
        </RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup>
          <RichTextEditor.BulletList />
          <RichTextEditor.OrderedList />
        </RichTextEditor.ControlsGroup>
      </RichTextEditor.Toolbar>
      <RichTextEditor.Content />
    </RichTextEditor>
  );
};
```

- [ ] **Step 2: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task F2: Typy + API ofert (create/update/get)

**Files:** Modify `frontend/src/types/models.ts`, `frontend/src/api/offers.ts`

- [ ] **Step 1: Typy — dopisz w `types/models.ts`**

```ts
/** Dane formularza oferty wysyłane do API (create/update). */
export interface OfferInput {
  title: string;
  categoryId: number;
  unitId: number;
  description: string | null;
  packageUnit: PackageUnit | null;
  packageAmount: number | null;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  quantityAvailable: number | null;
  minPurchase: number | null;
  pesticideFree: boolean;
}

/** Pełna oferta zwracana do edycji (GET /api/offers/:id). */
export interface OfferDetail extends OfferInput {
  id: number;
  status: OfferStatus;
}
```

- [ ] **Step 2: API — dopisz w `api/offers.ts`**

```ts
import { apiGet, apiPost, apiSend } from './client';
import type { Category, Unit, OfferListItem, OfferInput, OfferDetail } from '../types/models';

// (istniejące getCategories/getUnits/getMyOffers zostają)

/** Oferta do edycji. */
export const getMyOffer = (id: number) => apiGet<OfferDetail>(`/api/offers/${id}`);

/** Utwórz ofertę (publish=true → publikacja, false → szkic). Zwraca { id }. */
export const createOffer = (input: OfferInput, publish: boolean) =>
  apiPost<{ id: number }>('/api/offers', { ...input, publish });

/** Edytuj ofertę. */
export const updateOffer = (id: number, input: OfferInput) =>
  apiSend<{ id: number }>('PATCH', `/api/offers/${id}`, input);
```
(Zaktualizuj górny import w pliku, łącząc `apiGet, apiPost, apiSend` i dodając typy `OfferInput, OfferDetail`.)

- [ ] **Step 3: Typecheck**

Run: `cd frontend && npx tsc --noEmit`
Expected: brak błędów.

---

## Task F3: Hook `useOfferForm`

**Files:** Create `frontend/src/pages/account/useOfferForm.ts`

- [ ] **Step 1: Implementacja**

```ts
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import {
  getCategories,
  getUnits,
  getMyOffer,
  createOffer,
  updateOffer,
} from '../../api/offers';
import type { Category, Unit, OfferInput } from '../../types/models';

const EMPTY: OfferInput = {
  title: '',
  categoryId: 0,
  unitId: 0,
  description: null,
  packageUnit: null,
  packageAmount: null,
  pickupCrate: true,
  priceCrate: null,
  pickupSelfHarvest: false,
  priceSelfHarvest: null,
  quantityAvailable: null,
  minPurchase: null,
  pesticideFree: false,
};

/**
 * Logika formularza oferty (widok: AddOfferTab). Ładuje słowniki (kategorie,
 * jednostki); w trybie edycji dociąga ofertę. `submit(publish)` tworzy lub edytuje
 * i wraca na listę. Błędy pól z backendu mapujemy na pola formularza.
 */
export const useOfferForm = (offerId?: number) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const tk = (key: string) => t(key as never);

  const [categories, setCategories] = useState<Category[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<OfferInput>({
    mode: 'controlled',
    initialValues: EMPTY,
    validate: {
      title: (v) => (v.trim().length >= 2 ? null : t('offers.form.errors.titleMin')),
      categoryId: (v) => (v > 0 ? null : t('offers.form.errors.categoryRequired')),
      unitId: (v) => (v > 0 ? null : t('offers.form.errors.unitRequired')),
    },
  });

  // Słowniki + (opcjonalnie) oferta do edycji — inline w efekcie, setState po await.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [cats, uns] = await Promise.all([getCategories(), getUnits()]);
        if (cancelled) return;
        setCategories(cats);
        setUnits(uns);
        if (offerId) {
          const offer = await getMyOffer(offerId);
          if (cancelled) return;
          const { id: _id, status: _status, ...values } = offer;
          form.setValues(values);
        }
      } catch (e) {
        if (!cancelled) {
          notifications.show({ color: 'red', message: tk(e instanceof ApiError ? e.message : 'api.server.error') });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offerId]);

  const selectedUnit = units.find((u) => u.id === form.values.unitId) ?? null;
  const isPackage = selectedUnit?.isPackage ?? false;

  const submit = async (publish: boolean) => {
    if (form.validate().hasErrors) return;
    setSubmitting(true);
    const input: OfferInput = {
      ...form.values,
      // jednostka niebędąca opakowaniem → czyścimy pola opakowania
      packageUnit: isPackage ? form.values.packageUnit : null,
      packageAmount: isPackage ? form.values.packageAmount : null,
    };
    try {
      const res = offerId ? await updateOffer(offerId, input) : await createOffer(input, publish);
      const msg = tk(res.message);
      if (msg) notifications.show({ color: 'green', message: msg });
      navigate('/konto/oferty');
    } catch (e) {
      if (e instanceof ApiError && e.fields) {
        e.fields.forEach((f) => form.setFieldError(f.path as keyof OfferInput, tk(f.message)));
      } else if (e instanceof ApiError) {
        notifications.show({ color: 'red', message: tk(e.message) });
      } else {
        notifications.show({ color: 'red', message: t('api.server.error') });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return { form, categories, units, isPackage, loading, submitting, submit, isEdit: Boolean(offerId) };
};
```

- [ ] **Step 2: Typecheck + eslint**

Run: `cd frontend && npx tsc --noEmit && npx eslint src/pages/account/useOfferForm.ts`
Expected: brak błędów.

---

## Task F4: Widok formularza (`AddOfferTab`) + trasa edycji

**Files:**
- Modify: `frontend/src/pages/account/tabs/AddOfferTab.tsx` (zastąp placeholder)
- Modify: `frontend/src/core/router.tsx` (trasa edycji)
- Modify: `frontend/src/pages/account/tabs/OffersTab.tsx` (link „Edytuj")

- [ ] **Step 1: Trasa edycji w `router.tsx`**

Dodaj `AddOfferTab` jako element edycji (ten sam komponent czyta `:id` z URL). W tablicy children `/konto` po `{ path: 'oferty/nowa', element: <AddOfferTab /> }` dodaj:
```tsx
      { path: 'oferty/:id/edytuj', element: <AddOfferTab /> },
```

- [ ] **Step 2: Formularz w `AddOfferTab.tsx`** (zastąp całość)

```tsx
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import {
  Button,
  Card,
  Center,
  Checkbox,
  Group,
  Loader,
  NumberInput,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useOfferForm } from '../useOfferForm';
import { OfferDescriptionEditor } from '../../../components/OfferDescriptionEditor';

export const AddOfferTab = () => {
  const { t } = useTranslation();
  const params = useParams();
  const offerId = params.id ? Number(params.id) : undefined;
  const { form, categories, units, isPackage, loading, submitting, submit, isEdit } =
    useOfferForm(offerId);

  if (loading) {
    return (
      <Center py="xl">
        <Loader color="tomato.6" />
      </Center>
    );
  }

  return (
    <Stack gap="lg" maw={680}>
      <div>
        <Title order={2} c="forest.9">
          {isEdit ? t('offers.form.editTitle') : t('offers.form.title')}
        </Title>
        <Text c="dimmed" mt={4}>
          {t('offers.form.lead')}
        </Text>
      </div>

      {/* Sekcja: Co oferujesz? */}
      <Card withBorder radius="lg" padding="lg">
        <Stack gap="md">
          <Title order={4} c="forest.9">
            {t('offers.form.sections.what')}
          </Title>
          <Select
            label={t('offers.form.fields.category')}
            placeholder={t('offers.form.fields.categoryPlaceholder')}
            data={categories.map((c) => ({
              value: String(c.id),
              label: `${c.icon ?? ''} ${c.name}`.trim(),
            }))}
            value={form.values.categoryId ? String(form.values.categoryId) : null}
            onChange={(v) => form.setFieldValue('categoryId', v ? Number(v) : 0)}
            error={form.errors.categoryId}
          />
          <TextInput
            label={t('offers.form.fields.title')}
            placeholder={t('offers.form.fields.titlePlaceholder')}
            {...form.getInputProps('title')}
          />
          <div>
            <Text fz="sm" fw={500} mb={4}>
              {t('offers.form.fields.description')}
            </Text>
            <OfferDescriptionEditor
              value={form.values.description ?? ''}
              onChange={(html) => form.setFieldValue('description', html)}
            />
          </div>
          <Checkbox
            label={t('offers.form.fields.pesticideFree')}
            checked={form.values.pesticideFree}
            onChange={(e) => form.setFieldValue('pesticideFree', e.currentTarget.checked)}
          />
        </Stack>
      </Card>

      {/* Sekcja: Cena i odbiór */}
      <Card withBorder radius="lg" padding="lg">
        <Stack gap="md">
          <Title order={4} c="forest.9">
            {t('offers.form.sections.price')}
          </Title>

          <Select
            label={t('offers.form.fields.unit')}
            placeholder={t('offers.form.fields.unitPlaceholder')}
            data={units.map((u) => ({ value: String(u.id), label: u.name }))}
            value={form.values.unitId ? String(form.values.unitId) : null}
            onChange={(v) => form.setFieldValue('unitId', v ? Number(v) : 0)}
            error={form.errors.unitId}
          />

          {isPackage && (
            <Group grow align="flex-start">
              <Select
                label={t('offers.form.fields.packageUnit')}
                placeholder={t('offers.form.fields.packageUnitPlaceholder')}
                data={[
                  { value: 'kg', label: t('offers.form.packageUnits.kg') },
                  { value: 'piece', label: t('offers.form.packageUnits.piece') },
                ]}
                value={form.values.packageUnit}
                onChange={(v) => form.setFieldValue('packageUnit', (v as 'kg' | 'piece' | null) ?? null)}
              />
              <NumberInput
                label={t('offers.form.fields.packageAmount')}
                min={0}
                value={form.values.packageAmount ?? ''}
                onChange={(v) => form.setFieldValue('packageAmount', v === '' ? null : Number(v))}
              />
            </Group>
          )}

          <Checkbox
            label={t('offers.form.fields.pickupCrate')}
            checked={form.values.pickupCrate}
            onChange={(e) => form.setFieldValue('pickupCrate', e.currentTarget.checked)}
          />
          {form.values.pickupCrate && (
            <NumberInput
              label={t('offers.form.fields.priceCrate')}
              min={0}
              decimalScale={2}
              value={form.values.priceCrate ?? ''}
              onChange={(v) => form.setFieldValue('priceCrate', v === '' ? null : Number(v))}
              error={form.errors.priceCrate}
            />
          )}

          <Checkbox
            label={t('offers.form.fields.pickupSelfHarvest')}
            checked={form.values.pickupSelfHarvest}
            onChange={(e) => form.setFieldValue('pickupSelfHarvest', e.currentTarget.checked)}
          />
          {form.values.pickupSelfHarvest && (
            <NumberInput
              label={t('offers.form.fields.priceSelfHarvest')}
              min={0}
              decimalScale={2}
              value={form.values.priceSelfHarvest ?? ''}
              onChange={(v) => form.setFieldValue('priceSelfHarvest', v === '' ? null : Number(v))}
              error={form.errors.priceSelfHarvest}
            />
          )}

          <Group grow>
            <NumberInput
              label={t('offers.form.fields.quantity')}
              min={0}
              value={form.values.quantityAvailable ?? ''}
              onChange={(v) => form.setFieldValue('quantityAvailable', v === '' ? null : Number(v))}
            />
            <NumberInput
              label={t('offers.form.fields.minPurchase')}
              min={0}
              value={form.values.minPurchase ?? ''}
              onChange={(v) => form.setFieldValue('minPurchase', v === '' ? null : Number(v))}
            />
          </Group>
        </Stack>
      </Card>

      <Group justify="flex-end">
        {!isEdit && (
          <Button variant="default" radius="xl" loading={submitting} onClick={() => void submit(false)}>
            {t('offers.form.saveDraft')}
          </Button>
        )}
        <Button color="tomato" radius="xl" loading={submitting} onClick={() => void submit(true)}>
          {isEdit ? t('offers.form.save') : t('offers.form.publish')}
        </Button>
      </Group>
    </Stack>
  );
};
```

Sekcja „Co oferujesz?" ma kolejno: `Select` kategoria → `TextInput` nazwa → opis (edytor) → checkbox „bez oprysków".

- [ ] **Step 3: Link „Edytuj" na karcie w `OffersTab.tsx`**

W `OfferCard` (w `OffersTab.tsx`) dodaj pod badge'em akcję edycji. Zaktualizuj import o `Anchor` i `RouterNavLink` (już jest), a w `<Card>` dodaj na dole:
```tsx
      <Group justify="flex-end" mt="xs">
        <Anchor component={RouterNavLink} to={`/konto/oferty/${offer.id}/edytuj`} fz="sm">
          {t('offers.list.edit')}
        </Anchor>
      </Group>
```
(Dodaj `Anchor` do importu z `@mantine/core`.)

- [ ] **Step 4: Typecheck + eslint + build**

Run: `cd frontend && npx tsc --noEmit && npx eslint src/pages/account src/components/OfferDescriptionEditor.tsx && npx vite build`
Expected: brak błędów; build OK.

---

## Task F5: i18n formularza

**Files:** Modify `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: Rozszerz klucz `offers`**

W obiekcie `offers` (top-level) dodaj `form` oraz w `offers.list` klucz `edit`:
```ts
    list: {
      priceCrate: "W skrzynkach: {{price}} zł",
      priceSelfHarvest: "Zbiór sam.: {{price}} zł",
      edit: "Edytuj",
    },
    form: {
      title: "Wystaw towar prosto z pola",
      editTitle: "Edytuj ofertę",
      lead: "Uzupełnij, co sprzedajesz i jak klient odbierze towar.",
      sections: { what: "Co oferujesz?", price: "Cena i odbiór" },
      fields: {
        title: "Nazwa produktu",
        titlePlaceholder: "np. Jabłka Szampion",
        category: "Kategoria",
        categoryPlaceholder: "Wybierz kategorię",
        description: "Opis",
        pesticideFree: "Bez oprysków",
        unit: "Jednostka",
        unitPlaceholder: "Wybierz jednostkę",
        packageUnit: "Opakowanie liczone w",
        packageUnitPlaceholder: "kg czy sztuki?",
        packageAmount: "Ile w opakowaniu",
        pickupCrate: "Odbiór w skrzynkach (gotowe)",
        priceCrate: "Cena za skrzynki",
        pickupSelfHarvest: "Zbiór samodzielny z pola",
        priceSelfHarvest: "Cena za zbiór samodzielny",
        quantity: "Dostępna ilość",
        minPurchase: "Minimalny zakup",
      },
      packageUnits: { kg: "kilogramy", piece: "sztuki" },
      saveDraft: "Zapisz szkic",
      publish: "Opublikuj ofertę",
      save: "Zapisz zmiany",
      errors: {
        titleMin: "Nazwa musi mieć min. 2 znaki",
        categoryRequired: "Wybierz kategorię",
        unitRequired: "Wybierz jednostkę",
      },
    },
```

- [ ] **Step 2: Klucze walidacji API**

W `api:` dodaj podsekcję `validation.offer` (wewnątrz istniejącego `validation`):
```ts
      offer: {
        titleMin: "Nazwa musi mieć min. 2 znaki.",
        titleMax: "Nazwa może mieć maksymalnie 160 znaków.",
        categoryRequired: "Wybierz poprawną kategorię.",
        unitRequired: "Wybierz poprawną jednostkę.",
        descriptionMax: "Opis jest za długi.",
        packageRequired: "Dla „opakowania” podaj zawartość (kg/sztuki) i ilość.",
        packageAmount: "Podaj poprawną ilość w opakowaniu.",
        price: "Cena musi być dodatnia.",
        priceCrateRequired: "Podaj cenę za skrzynki.",
        priceSelfHarvestRequired: "Podaj cenę za zbiór samodzielny.",
        pickupRequired: "Zaznacz przynajmniej jeden sposób odbioru.",
        nonNegative: "Wartość nie może być ujemna.",
      },
```
(`api.offers.saved`/`published`/`notFound` już istnieją z Podkroku ①.)

- [ ] **Step 3: Typecheck + build**

Run: `cd frontend && npx tsc --noEmit && npx vite build`
Expected: brak błędów; build OK.

- [ ] **Step 4: Weryfikacja na żywo (autor)**

Zaloguj testera, wejdź `/konto/oferty` → „Dodaj ofertę". Sprawdź: wybór kategorii i jednostki; po wybraniu „za opakowanie" pojawiają się pola zawartość+ilość; checkboxy odbioru odsłaniają ceny; edytor opisu formatuje (B/I/listy). „Opublikuj" → wraca na listę, oferta widoczna jako „Aktywna". Klik „Edytuj" na karcie → formularz wczytany danymi, „Zapisz zmiany" działa.

- [ ] **Step 5: Checkpoint — autor commituje (front ② gotowy)**

---

## Self-Review (wykonane przy pisaniu planu)

- **Pokrycie specu ②:** edytor opisu (Tiptap, B/I/listy) — F1 ✓; sanityzacja białą listą — B1 ✓; jednostki z bazy + „opakowanie" (zawartość+ilość, walidacja `is_package`) — B4/B5 + F3/F4 ✓; walidacja odbioru/cen (zod) — B2 ✓; tworzenie szkic/publikacja + edycja — B4/B5/B6 + F3/F4 ✓; audit create/publish/update — B4/B5 ✓; trasa edycji — F4 ✓; i18n — F5 ✓; testy zod + sanityzacja — B1/B2 ✓.
- **Spójność typów:** `OfferInput`/`OfferDetail` (front) ↔ `createOfferSchema`/`OfferDetailRow` (back) — te same pola camelCase ✓. `CreateOfferContext` współdzielony przez create/update ✓. `resolvePackage`/`sanitizeOrNull` eksportowane z `create_offer.ts` i używane w `update_offer.ts` ✓.
- **Placeholdery:** brak — pole nazwy to czysty `TextInput` przez `form.getInputProps('title')`; żadnych martwych elementów.
- **Uwaga wykonawcza:** `form.setValues(values)` w trybie edycji ustawia też `categoryId`/`unitId` jako liczby — `Select` (string) mapuje przez `String(id)`. Puste `NumberInput` trzyma `''`/`null` — przy submit `''` → `null`.
```
