# Strona gospodarstwa — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dodać publiczną stronę gospodarstwa (`/gospodarstwo/<slug>-<id>`) z danymi rolnika i wszystkimi jego aktywnymi ofertami; „Zobacz profil" na stronie oferty prowadzi tam zamiast otwierać modal.

**Architecture:** Backend reużywa istniejący katalog ofert (nowy filtr `?seller=<id>`) i dokłada lekki endpoint profilu rolnika + endpoint jego opinii. Frontend dodaje trasę `FarmerPage` (widok klonuje layout katalogu: panel boczny z danymi gospodarstwa zamiast filtrów + siatka ofert), z logiką w hookach. Wyszukiwarka na tej stronie działa globalnie (nawiguje do `/?q=`).

**Tech Stack:** Express + mysql2 (surowy SQL) + Zod + TypeScript; React + Vite + Mantine + react-router + i18next; Vitest.

## Global Constraints

- **Funkcje strzałkowe** wszędzie (`const fn = () => {}`), backend i front.
- **i18n obowiązkowe** — żadnych tekstów na sztywno w JSX; nowy klucz główny `farmer.*` w `frontend/src/core/locale/locale.ts`. Etykiety reputacji/adresu/bio reużywają istniejących `offer.seller.*`.
- **Widok oddzielony od logiki** — komponenty tylko prezentują, logika w custom hookach (`useFarmer`, `useFarmerMessage`).
- **Modale** używają wspólnego `forestModalHeaderStyles` (dotyczy reużywanych `MessageModal`, `ReviewsModal` — już zgodne).
- **Testy w `__test/`** współlokowane obok kodu; pliki `*.test.ts`.
- **Git: NIE commituj.** Wbrew domyślnym krokom skilla — autor commituje ręcznie po review. Każdy task kończy się **weryfikacją** (tsc/eslint/test) i przekazaniem do review; ŻADNYCH `git commit`/`git push`.
- **Typecheck:** backend `npm run build` (w `backend/`), front `npx tsc -b` (w `frontend/`) — `tsc --noEmit` NIE typuje src frontu. Testy: `npm test` w obu. Lint frontu: `npm run lint`.
- **DECIMAL z mysql2 wraca stringiem** → `Number()` przy mapowaniu (wzorzec w istniejących query).
- Testy integracyjne backendu uderzają w bazę dev i zakładają konta testowe z `CLAUDE.md` (`tester@`/`klient@prostozpola.local`).

---

## Plik — mapa zmian

**Backend (`backend/`):**
- Modyfikacja: `src/query/offers/get_public_offer.ts` — `sellerId` w bloku sprzedawcy.
- Modyfikacja: `src/query/offers/offer_catalog_select.ts` — filtr `sellerId` (parse + WHERE).
- Modyfikacja: `src/query/offers/__test/offer_catalog_select.test.ts` — pokrycie filtra + aktualizacja `toEqual`.
- Tworzenie: `src/query/farmers/get_public_farmer.ts` — profil rolnika.
- Tworzenie: `src/query/farmers/__test/get_public_farmer.test.ts`.
- Tworzenie: `src/query/offers/__test/get_public_offer.test.ts`.
- Modyfikacja: `src/routes/public_api.ts` — trasy `/farmers/:id` i `/farmers/:id/reviews`.
- Modyfikacja: `src/config/schemas.ts` — `sendMessageSchema` o wariant `farmerId`.
- Modyfikacja: `src/config/__test/message-schemas.test.ts` — pokrycie `farmerId`.
- Modyfikacja: `src/query/messages/send_message.ts` — `resolveFromFarmer`.
- Modyfikacja: `src/query/messages/__test/send_message.test.ts` — pokrycie wysyłki do rolnika.

**Frontend (`frontend/`):**
- Tworzenie: `src/pages/Farmer/slug.ts` + `src/pages/Farmer/__test/slug.test.ts`.
- Modyfikacja: `src/types/models.ts` — `OfferSeller.sellerId`, typ `PublicFarmer`.
- Modyfikacja: `src/api/offers.ts` — `getPublicFarmer`, `getFarmerOffers`, `getPublicFarmerReviews`.
- Modyfikacja: `src/api/messages.ts` — `sendMessageToFarmer`.
- Tworzenie: `src/pages/Farmer/useFarmer.ts`.
- Tworzenie: `src/pages/Farmer/useFarmerMessage.ts`.
- Modyfikacja: `src/pages/Offers/detail/ReviewsModal.tsx` — przyjmuje `fetchPage` (źródło-agnostyczny).
- Tworzenie: `src/pages/Farmer/FarmerSidebar.tsx` + `FarmerSidebar.module.css`.
- Tworzenie: `src/pages/Farmer/FarmerPage.tsx`.
- Modyfikacja: `src/core/locale/locale.ts` — klucz `farmer.*`.
- Modyfikacja: `src/core/router.tsx` — trasa `/gospodarstwo/:slugId`.
- Modyfikacja: `src/pages/Offers/OfferPage.tsx` + `src/pages/Offers/detail/SellerCard.tsx` — „Zobacz profil" → nawigacja; usunięcie profilu/recenzji.
- Usunięcie: `src/pages/Offers/detail/SellerProfileModal.tsx` + `SellerProfileModal.module.css`.

---

## Task 1: Backend — `sellerId` w danych sprzedawcy

**Files:**
- Modify: `backend/src/query/offers/get_public_offer.ts`
- Modify: `frontend/src/types/models.ts:103-113` (interfejs `OfferSeller`)
- Test: `backend/src/query/offers/__test/get_public_offer.test.ts` (nowy)

**Interfaces:**
- Produces: `OfferSeller.sellerId: number` (backend i front) — używane przez Task 3 (profil), Task 7 (link), Task 13 (nawigacja).

- [ ] **Step 1: Test integracyjny — oferta zwraca `seller.sellerId`**

Utwórz `backend/src/query/offers/__test/get_public_offer.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { get_public_offer } from '../get_public_offer';
import { pool } from '../../../db/pool';

describe('get_public_offer', () => {
  it('zwraca sellerId zgodny z seller_id oferty', async () => {
    const [[row]] = (await pool.query(
      `SELECT id, seller_id AS sellerId FROM offers WHERE status = 'active' LIMIT 1`,
    )) as [{ id: number; sellerId: number }[], unknown];
    const offer = await get_public_offer(row.id);
    expect(offer).not.toBeNull();
    expect(offer!.seller.sellerId).toBe(row.sellerId);
  });
});
```

- [ ] **Step 2: Uruchom test — ma PADAĆ**

Run: `cd backend && npm test -- get_public_offer`
Expected: FAIL — `sellerId` nie istnieje na `seller` (błąd typu/`undefined`).

- [ ] **Step 3: Dodaj `sellerId` w query i interfejsie**

W `backend/src/query/offers/get_public_offer.ts`:

W interfejsie `OfferSeller` dodaj pole (po `displayName`):
```ts
export interface OfferSeller {
  sellerId: number;
  displayName: string;
```

W `interface DbRow` dodaj (obok pozostałych `seller*`):
```ts
  sellerId: number;
```

W SELECT dodaj kolumnę (np. zaraz po `s.display_name AS sellerDisplayName,`):
```sql
            s.id AS sellerId,
```

W zwracanym obiekcie `seller` dodaj pierwsze pole:
```ts
    seller: {
      sellerId: Number(r.sellerId),
      displayName: r.sellerDisplayName,
```

- [ ] **Step 4: Dodaj pole w typie frontu**

W `frontend/src/types/models.ts`, interfejs `OfferSeller` (linia ~103) — dodaj pierwsze pole:
```ts
export interface OfferSeller {
  sellerId: number;
  displayName: string;
```

- [ ] **Step 5: Uruchom test — ma PRZECHODZIĆ**

Run: `cd backend && npm test -- get_public_offer`
Expected: PASS

- [ ] **Step 6: Typecheck obu pakietów**

Run: `cd backend && npm run build` → bez błędów.
Run: `cd frontend && npx tsc -b` → bez błędów.

- [ ] **Step 7: Weryfikacja → przekaż do review (autor commituje ręcznie).**

---

## Task 2: Backend — filtr `seller` w katalogu ofert

**Files:**
- Modify: `backend/src/query/offers/offer_catalog_select.ts`
- Test: `backend/src/query/offers/__test/offer_catalog_select.test.ts`

**Interfaces:**
- Consumes: `parseCatalogQuery` jest już wołane przez `GET /api/public/offers` (route bez zmian).
- Produces: `CatalogFilters.sellerId: number | null`; `?seller=<id>` zawęża katalog do jednego rolnika. Używane przez Task 7 (`getFarmerOffers`).

- [ ] **Step 1: Testy — parsowanie i WHERE filtra `seller`**

W `backend/src/query/offers/__test/offer_catalog_select.test.ts`:

Najpierw **zaktualizuj** istniejący test „puste query → wartości domyślne" — dodaj `sellerId: null` do oczekiwanego obiektu `toEqual` (inaczej padnie po zmianie typu):
```ts
    expect(parseCatalogQuery({})).toEqual({
      q: null,
      categorySlugs: [],
      pickupCrate: false,
      pickupSelfHarvest: false,
      point: null,
      km: null,
      sort: 'newest',
      sellerId: null,
    });
```

Dodaj nowe testy w bloku `describe('parseCatalogQuery', …)`:
```ts
  it('seller=42 → sellerId 42', () => {
    expect(parseCatalogQuery({ seller: '42' }).sellerId).toBe(42);
  });
  it('seller niepoprawny → null', () => {
    expect(parseCatalogQuery({ seller: 'abc' }).sellerId).toBeNull();
    expect(parseCatalogQuery({ seller: '0' }).sellerId).toBeNull();
    expect(parseCatalogQuery({ seller: '-5' }).sellerId).toBeNull();
  });
```

Dodaj test WHERE (blok `describe('buildFilterWhere', …)` — jeśli nie istnieje, utwórz):
```ts
import { buildFilterWhere } from '../offer_catalog_select.js';

describe('buildFilterWhere — seller', () => {
  const base = {
    q: null, categorySlugs: [], pickupCrate: false, pickupSelfHarvest: false,
    point: null, km: null, sort: 'newest' as const,
  };
  it('sellerId dokłada warunek o.seller_id', () => {
    const w = buildFilterWhere({ ...base, sellerId: 42 });
    expect(w.sql).toContain('o.seller_id = :sellerId');
    expect(w.params.sellerId).toBe(42);
  });
  it('brak sellerId → brak warunku', () => {
    const w = buildFilterWhere({ ...base, sellerId: null });
    expect(w.sql).not.toContain('seller_id');
  });
});
```

- [ ] **Step 2: Uruchom testy — mają PADAĆ**

Run: `cd backend && npm test -- offer_catalog_select`
Expected: FAIL — `sellerId` nie istnieje w typie/parsowaniu.

- [ ] **Step 3: Dodaj `sellerId` do `CatalogFilters` + parsowanie + WHERE**

W `backend/src/query/offers/offer_catalog_select.ts`:

W interfejsie `CatalogFilters` dodaj:
```ts
  sort: CatalogSort;
  sellerId: number | null;
}
```

W `parseCatalogQuery`, przed `return`, dodaj parsowanie i pole w obiekcie zwracanym:
```ts
  const sellerRaw = Number(str(query.seller));
  const sellerId = Number.isInteger(sellerRaw) && sellerRaw > 0 ? sellerRaw : null;

  return { q, categorySlugs, pickupCrate, pickupSelfHarvest, point, km, sort, sellerId };
```

W `buildFilterWhere`, przed `return`, dodaj grupę warunku:
```ts
  if (f.sellerId) {
    parts.push('o.seller_id = :sellerId');
    params.sellerId = f.sellerId;
  }

  return { sql: parts.length ? ` AND ${parts.join(' AND ')}` : '', params };
```

- [ ] **Step 4: Uruchom testy — mają PRZECHODZIĆ**

Run: `cd backend && npm test -- offer_catalog_select`
Expected: PASS

- [ ] **Step 5: Typecheck backendu**

Run: `cd backend && npm run build` → bez błędów (sprawdza też, że wszystkie miejsca tworzące `CatalogFilters` mają komplet pól).

- [ ] **Step 6: Weryfikacja → przekaż do review.**

---

## Task 3: Backend — endpoint profilu gospodarstwa

**Files:**
- Create: `backend/src/query/farmers/get_public_farmer.ts`
- Create: `backend/src/query/farmers/__test/get_public_farmer.test.ts`
- Modify: `backend/src/routes/public_api.ts`

**Interfaces:**
- Consumes: `OfferSeller` z Task 1 (kształt zwrotki).
- Produces: `GET /api/public/farmers/:id` → `OfferSeller` (z `sellerId`); 404 gdy brak/nie-rolnik. Używane przez Task 7 (`getPublicFarmer`).

- [ ] **Step 1: Test integracyjny `get_public_farmer`**

Utwórz `backend/src/query/farmers/__test/get_public_farmer.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { get_public_farmer } from '../get_public_farmer';
import { pool } from '../../../db/pool';

describe('get_public_farmer', () => {
  it('zwraca profil dla istniejącego rolnika', async () => {
    const [[farmer]] = (await pool.query(
      `SELECT id FROM users WHERE email = 'tester@prostozpola.local'`,
    )) as [{ id: number }[], unknown];
    const profile = await get_public_farmer(farmer.id);
    expect(profile).not.toBeNull();
    expect(profile!.sellerId).toBe(farmer.id);
    expect(typeof profile!.displayName).toBe('string');
    expect(typeof profile!.activeOffers).toBe('number');
  });

  it('zwraca null dla nieistniejącego id', async () => {
    expect(await get_public_farmer(99999999)).toBeNull();
  });

  it('zwraca null dla konta nie-rolnika (klient)', async () => {
    const [[customer]] = (await pool.query(
      `SELECT id FROM users WHERE email = 'klient@prostozpola.local'`,
    )) as [{ id: number }[], unknown];
    expect(await get_public_farmer(customer.id)).toBeNull();
  });
});
```

- [ ] **Step 2: Uruchom test — ma PADAĆ**

Run: `cd backend && npm test -- get_public_farmer`
Expected: FAIL — moduł nie istnieje.

- [ ] **Step 3: Implementacja `get_public_farmer`**

Utwórz `backend/src/query/farmers/get_public_farmer.ts`:

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import type { OfferSeller } from '../offers/get_public_offer.js';

interface DbRow extends RowDataPacket {
  id: number;
  display_name: string;
  farm_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  thumbs_up: number;
  thumbs_down: number;
  loc_address: string | null;
  created_at: string | Date;
  activeOffers: number;
}

/**
 * Publiczny profil gospodarstwa (rolnika) do strony /gospodarstwo/:id. Kształt =
 * OfferSeller (ten sam blok co w szczegółach oferty). Zwraca `null`, gdy konto nie
 * istnieje lub nie jest rolnikiem (trasa → 404). Liczba aktywnych ofert liczona dynamicznie.
 */
export const get_public_farmer = async (id: number): Promise<OfferSeller | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT u.id, u.display_name, u.farm_name, u.avatar_url, u.bio,
            u.thumbs_up, u.thumbs_down, u.loc_address, u.created_at,
            (SELECT COUNT(*) FROM offers WHERE seller_id = u.id AND status = 'active') AS activeOffers
       FROM users u
      WHERE u.id = :id AND u.role = 'farmer'
      LIMIT 1`,
    { id },
  );
  const r = rows[0];
  if (!r) return null;
  return {
    sellerId: r.id,
    displayName: r.display_name,
    farmName: r.farm_name,
    avatarUrl: r.avatar_url,
    bio: r.bio,
    thumbsUp: Number(r.thumbs_up),
    thumbsDown: Number(r.thumbs_down),
    locAddress: r.loc_address,
    memberSince: new Date(r.created_at).getFullYear(),
    activeOffers: Number(r.activeOffers),
  };
};
```

- [ ] **Step 4: Dodaj trasę `GET /api/public/farmers/:id`**

W `backend/src/routes/public_api.ts` dodaj import:
```ts
import { get_public_farmer } from '../query/farmers/get_public_farmer.js';
```

I trasę (np. po trasie `/offers/:id/reviews`):
```ts
/** GET /api/public/farmers/:id — publiczny profil gospodarstwa (do strony /gospodarstwo). */
publicApi.get('/farmers/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.farmer.notFound'));
    const farmer = await get_public_farmer(id);
    if (!farmer) return res.status(404).json(fail('api.farmer.notFound'));
    res.json(ok('', farmer));
  } catch (error) {
    logger.error('Błąd /public/farmers/:id', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 5: Uruchom test — ma PRZECHODZIĆ**

Run: `cd backend && npm test -- get_public_farmer`
Expected: PASS

- [ ] **Step 6: Typecheck backendu**

Run: `cd backend && npm run build` → bez błędów.

- [ ] **Step 7: Weryfikacja → przekaż do review.**

---

## Task 4: Backend — opinie gospodarstwa (endpoint dla strony)

**Files:**
- Modify: `backend/src/routes/public_api.ts`

**Interfaces:**
- Consumes: `list_reviews_about(sellerId, cursor, limit)` (istnieje), `get_public_farmer` (Task 3) do walidacji istnienia rolnika.
- Produces: `GET /api/public/farmers/:id/reviews` → `Page<ReviewRow>`; 404 gdy nie-rolnik. Używane przez Task 7 (`getPublicFarmerReviews`).

- [ ] **Step 1: Dodaj trasę opinii rolnika**

W `backend/src/routes/public_api.ts` dodaj importy:
```ts
import { list_reviews_about } from '../query/reviews/list_reviews_about.js';
```
(`get_public_farmer` i `decodeCursor` są już zaimportowane po Task 3 / w pliku.)

Dodaj trasę zaraz po `/farmers/:id`:
```ts
/** GET /api/public/farmers/:id/reviews — opinie o gospodarstwie (publiczny odczyt, stronicowane). */
publicApi.get('/farmers/:id/reviews', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.farmer.notFound'));
    // Walidacja: opinie pokazujemy tylko dla istniejącego rolnika (spójnie z /farmers/:id).
    if (!(await get_public_farmer(id))) return res.status(404).json(fail('api.farmer.notFound'));
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const limit = Number(req.query.limit) || 15;
    res.json(ok('', await list_reviews_about(id, cursor, limit)));
  } catch (error) {
    logger.error('Błąd /public/farmers/:id/reviews', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

- [ ] **Step 2: Sprawdź sygnaturę `list_reviews_about`**

Run: `cd backend && sed -n '1,30p' src/query/reviews/list_reviews_about.ts`
Expected: potwierdź `(sellerId: number, cursor?, limit?) => Promise<Page<ReviewRow>>`. Jeśli nazwa/parametry inne — dostosuj wywołanie w Step 1.

- [ ] **Step 3: Typecheck backendu**

Run: `cd backend && npm run build` → bez błędów.

- [ ] **Step 4: Smoke test ręczny (opcjonalny, autor) lub integracyjny.**

Jeśli backend dev działa: `curl 'http://localhost:4000/api/public/farmers/<ID_TESTERA>/reviews'` → koperta `{ error:false, data:{ items, nextCursor } }`.

- [ ] **Step 5: Weryfikacja → przekaż do review.**

---

## Task 5: Backend — wiadomość do rolnika (bez oferty)

**Files:**
- Modify: `backend/src/config/schemas.ts` (`sendMessageSchema`)
- Modify: `backend/src/config/__test/message-schemas.test.ts`
- Modify: `backend/src/query/messages/send_message.ts`
- Modify: `backend/src/query/messages/__test/send_message.test.ts`
- Modify: `frontend/src/api/messages.ts`

**Interfaces:**
- Produces: `POST /api/messages` przyjmuje `{ farmerId, body }` (dokładnie jeden z `offerId`/`conversationId`/`farmerId`); `sendMessageToFarmer(farmerId, body)` na froncie. Używane przez Task 9 (`useFarmerMessage`).

- [ ] **Step 1: Testy schematu — wariant `farmerId`**

W `backend/src/config/__test/message-schemas.test.ts` dodaj:
```ts
  it('przyjmuje wiadomość z farmerId', () => {
    const r = sendMessageSchema.safeParse({ farmerId: 7, body: 'Dzień dobry' });
    expect(r.success).toBe(true);
  });
  it('odrzuca podanie dwóch celów (farmerId + offerId)', () => {
    const r = sendMessageSchema.safeParse({ farmerId: 7, offerId: 5, body: 'Hej' });
    expect(r.success).toBe(false);
  });
  it('odrzuca trzy cele naraz', () => {
    const r = sendMessageSchema.safeParse({ farmerId: 7, offerId: 5, conversationId: 3, body: 'Hej' });
    expect(r.success).toBe(false);
  });
```

- [ ] **Step 2: Uruchom — mają PADAĆ**

Run: `cd backend && npm test -- message-schemas`
Expected: FAIL — `farmerId` nieobsługiwane; refine wpuszcza/odrzuca źle.

- [ ] **Step 3: Rozszerz `sendMessageSchema` na trzy cele**

W `backend/src/config/schemas.ts` zastąp obiekt i `refine`:
```ts
export const sendMessageSchema = z
  .object({
    offerId: z.number().int().positive().optional(),
    conversationId: z.number().int().positive().optional(),
    farmerId: z.number().int().positive().optional(),
    body: z.string().trim().min(1, 'api.validation.message.required').max(2000, 'api.validation.message.max'),
  })
  .refine(
    (d) => [d.offerId, d.conversationId, d.farmerId].filter((v) => v != null).length === 1,
    { message: 'api.validation.message.targetRequired', path: ['body'] },
  );
```

- [ ] **Step 4: Uruchom — mają PRZECHODZIĆ**

Run: `cd backend && npm test -- message-schemas`
Expected: PASS (łącznie z istniejącymi testami offerId/conversationId).

- [ ] **Step 5: Test integracyjny wysyłki do rolnika**

W `backend/src/query/messages/__test/send_message.test.ts` dodaj:
```ts
  it('do rolnika (bez oferty): tworzy wątek bez tokenu oferty', async () => {
    const { farmerId, customerId } = await ctxIds();
    const env = await send_message({ farmerId, body: 'Pytanie ogólne' }, { senderId: customerId, userEmail: null });
    expect(env.error).toBe(false);
    expect(env.data?.conversationId).toBeGreaterThan(0);
    const [[msg]] = (await pool.query(
      `SELECT body FROM messages WHERE id = ?`,
      [env.data!.messageId],
    )) as [{ body: string }[], unknown];
    expect(msg.body).not.toContain('[[offer:');
    expect(msg.body).toContain('Pytanie ogólne');
  });

  it('do samego siebie: odmawia', async () => {
    const { farmerId } = await ctxIds();
    const env = await send_message({ farmerId, body: 'test' }, { senderId: farmerId, userEmail: null });
    expect(env.error).toBe(true);
  });
```

- [ ] **Step 6: Uruchom — ma PADAĆ**

Run: `cd backend && npm test -- send_message`
Expected: FAIL — `farmerId` nieobsługiwane w `send_message`.

- [ ] **Step 7: Dodaj `resolveFromFarmer` i gałąź w `send_message`**

W `backend/src/query/messages/send_message.ts` dodaj funkcję obok `resolveFromOffer`:
```ts
/**
 * Ustala wątek dla wiadomości DO ROLNIKA (bez oferty): nadawca = customer (inicjator),
 * cel = rolnik. Znajdź-lub-utwórz po parze (UNIQUE). Bez tokenu oferty.
 */
const resolveFromFarmer = async (
  conn: PoolConnection,
  farmerId: number,
  senderId: number,
): Promise<{ conversationId: number } | ApiEnvelope<null>> => {
  if (farmerId === senderId) return fail('api.messages.ownOffer');
  const [farmers] = await conn.execute<RowDataPacket[]>(
    `SELECT id FROM users WHERE id = :farmerId AND role = 'farmer' LIMIT 1`,
    { farmerId },
  );
  if (!farmers[0]) return fail('api.farmer.notFound');

  await conn.execute<ResultSetHeader>(
    `INSERT INTO conversations (customer_id, farmer_id)
       VALUES (:customerId, :farmerId)
       ON DUPLICATE KEY UPDATE id = id`,
    { customerId: senderId, farmerId },
  );
  const [convs] = await conn.execute<ConvRow[]>(
    `SELECT id FROM conversations WHERE customer_id = :customerId AND farmer_id = :farmerId LIMIT 1`,
    { customerId: senderId, farmerId },
  );
  return { conversationId: convs[0]!.id };
};
```

W `send_message`, w łańcuchu `if (input.offerId != null) {…} else {…}`, dodaj gałąź `farmerId` przed gałęzią `conversationId`:
```ts
      if (input.offerId != null) {
        const r = await resolveFromOffer(conn, input.offerId, body, ctx.senderId);
        if ('error' in r) { await conn.rollback(); return r; }
        conversationId = r.conversationId;
        body = r.body;
      } else if (input.farmerId != null) {
        const r = await resolveFromFarmer(conn, input.farmerId, ctx.senderId);
        if ('error' in r) { await conn.rollback(); return r; }
        conversationId = r.conversationId;
      } else {
        const r = await resolveFromConversation(conn, input.conversationId!, ctx.senderId);
        if ('error' in r) { await conn.rollback(); return r; }
        conversationId = r.conversationId;
      }
```

- [ ] **Step 8: Uruchom — mają PRZECHODZIĆ**

Run: `cd backend && npm test -- send_message`
Expected: PASS

- [ ] **Step 9: Dodaj klient frontu `sendMessageToFarmer`**

W `frontend/src/api/messages.ts` dodaj:
```ts
/** Wyślij wiadomość do rolnika bez kontekstu oferty (strona gospodarstwa). */
export const sendMessageToFarmer = (farmerId: number, body: string) =>
  apiPost<{ conversationId: number; messageId: number }>('/api/messages', { farmerId, body });
```

- [ ] **Step 10: Typecheck obu pakietów**

Run: `cd backend && npm run build` → bez błędów.
Run: `cd frontend && npx tsc -b` → bez błędów.

- [ ] **Step 11: Weryfikacja → przekaż do review.**

---

## Task 6: Frontend — helpery slugu URL

**Files:**
- Create: `frontend/src/pages/Farmer/slug.ts`
- Create: `frontend/src/pages/Farmer/__test/slug.test.ts`

**Interfaces:**
- Produces:
  - `slugify(name: string): string` — ASCII, lowercase, `-`.
  - `buildFarmerPath(id: number, farmName: string | null): string` — `/gospodarstwo/<slug>-<id>` lub `/gospodarstwo/<id>` gdy slug pusty.
  - `parseFarmerId(slugId: string): number | null` — wyciąga końcowy numer.
  Używane przez Task 8 (`useFarmer`), Task 12 (`FarmerPage`), Task 13 (`OfferPage`).

- [ ] **Step 1: Testy helperów**

Utwórz `frontend/src/pages/Farmer/__test/slug.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { slugify, buildFarmerPath, parseFarmerId } from '../slug';

describe('slugify', () => {
  it('zamienia polskie znaki na ASCII', () => {
    expect(slugify('Zielone Pole Łąka')).toBe('zielone-pole-laka');
  });
  it('usuwa znaki specjalne i scala myślniki', () => {
    expect(slugify('Gospodarstwo „Pod Różą"!!!')).toBe('gospodarstwo-pod-roza');
  });
  it('pusty wynik dla samych znaków spoza zakresu', () => {
    expect(slugify('🍎🍎')).toBe('');
    expect(slugify('   ')).toBe('');
  });
});

describe('buildFarmerPath', () => {
  it('slug + id, gdy jest nazwa', () => {
    expect(buildFarmerPath(42, 'Zielone Pole')).toBe('/gospodarstwo/zielone-pole-42');
  });
  it('samo id, gdy nazwa pusta lub bez liter', () => {
    expect(buildFarmerPath(42, null)).toBe('/gospodarstwo/42');
    expect(buildFarmerPath(42, '🍎')).toBe('/gospodarstwo/42');
  });
});

describe('parseFarmerId', () => {
  it('wyciąga końcowy numer ze slugu', () => {
    expect(parseFarmerId('zielone-pole-42')).toBe(42);
    expect(parseFarmerId('42')).toBe(42);
  });
  it('null, gdy brak końcowego numeru', () => {
    expect(parseFarmerId('zielone-pole')).toBeNull();
    expect(parseFarmerId('')).toBeNull();
  });
});
```

- [ ] **Step 2: Uruchom — ma PADAĆ**

Run: `cd frontend && npm test -- slug`
Expected: FAIL — moduł nie istnieje.

- [ ] **Step 3: Implementacja**

Utwórz `frontend/src/pages/Farmer/slug.ts`:
```ts
// Helpery adresu strony gospodarstwa: /gospodarstwo/<slug>-<id> (slug dekoracyjny,
// wyszukiwanie po końcowym <id>). Czyste funkcje — testowalne bez Reacta.

const PL_MAP: Record<string, string> = {
  ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ż: 'z', ź: 'z',
};

/** Nazwa → slug ASCII: polskie znaki zmapowane, lowercase, spacje/znaki → '-'. */
export const slugify = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[ąćęłńóśżź]/g, (c) => PL_MAP[c] ?? c)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** Kanoniczny adres gospodarstwa. Pusty slug → samo id. */
export const buildFarmerPath = (id: number, farmName: string | null): string => {
  const slug = farmName ? slugify(farmName) : '';
  return slug ? `/gospodarstwo/${slug}-${id}` : `/gospodarstwo/${id}`;
};

/** Wyciąga końcowy numer (id) z parametru trasy `<slug>-<id>` lub `<id>`. */
export const parseFarmerId = (slugId: string): number | null => {
  const m = slugId.match(/(\d+)$/);
  return m ? Number(m[1]) : null;
};
```

- [ ] **Step 4: Uruchom — ma PRZECHODZIĆ**

Run: `cd frontend && npm test -- slug`
Expected: PASS

- [ ] **Step 5: Weryfikacja → przekaż do review.**

---

## Task 7: Frontend — klient API gospodarstwa + typ

**Files:**
- Modify: `frontend/src/types/models.ts`
- Modify: `frontend/src/api/offers.ts`

**Interfaces:**
- Consumes: `OfferSeller` (z `sellerId`, Task 1), `PublicOffer`, `Page`, `Review`, `CatalogSort`.
- Produces:
  - typ `PublicFarmer = OfferSeller`.
  - `getPublicFarmer(id): Promise<PublicFarmer>`.
  - `getFarmerOffers(farmerId, sort, cursor?): Promise<Page<PublicOffer>>`.
  - `getPublicFarmerReviews(farmerId, cursor?): Promise<Page<Review>>`.
  Używane przez Task 8 (`useFarmer`) i Task 11/12 (recenzje).

- [ ] **Step 1: Dodaj typ `PublicFarmer`**

W `frontend/src/types/models.ts`, pod interfejsem `OfferSeller`, dodaj:
```ts
/** Publiczny profil gospodarstwa (strona /gospodarstwo) — kształt jak OfferSeller. */
export type PublicFarmer = OfferSeller;
```

- [ ] **Step 2: Dodaj funkcje API**

W `frontend/src/api/offers.ts`:

Rozszerz import typów o `PublicFarmer` i `CatalogSort`:
```ts
import type {
  ...
  Review,
  PublicFarmer,
} from '../types/models';
import type { CatalogSort } from '../pages/Offers/catalogParams';
```

Dodaj funkcje (np. po `getPublicOfferReviews`):
```ts
/** Publiczny profil gospodarstwa (strona /gospodarstwo/:id). */
export const getPublicFarmer = (id: number) =>
  apiGet<PublicFarmer>(`/api/public/farmers/${id}`);

/** Aktywne oferty danego gospodarstwa — reużywa katalog z filtrem ?seller=. */
export const getFarmerOffers = (farmerId: number, sort: CatalogSort, cursor?: string) => {
  const p = new URLSearchParams({ seller: String(farmerId) });
  if (sort !== 'newest') p.set('sort', sort);
  if (cursor) p.set('cursor', cursor);
  return apiGet<Page<PublicOffer>>(`/api/public/offers?${p.toString()}`);
};

/** Opinie o gospodarstwie (paginacja kursorowa). */
export const getPublicFarmerReviews = (farmerId: number, cursor?: string) =>
  apiGet<Page<Review>>(
    `/api/public/farmers/${farmerId}/reviews${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
  );
```

- [ ] **Step 3: Typecheck frontu**

Run: `cd frontend && npx tsc -b` → bez błędów.

- [ ] **Step 4: Weryfikacja → przekaż do review.**

---

## Task 8: Frontend — hook `useFarmer`

**Files:**
- Create: `frontend/src/pages/Farmer/useFarmer.ts`

**Interfaces:**
- Consumes: `getPublicFarmer`, `getFarmerOffers` (Task 7), `usePaginatedList`, `CatalogSort`.
- Produces: `useFarmer(id: number)` → `{ farmer, loadingFarmer, notFound, sort, setSort, items, loading, loadingMore, error, hasMore, loadMore }`. Używane przez Task 12 (`FarmerPage`).

- [ ] **Step 1: Implementacja hooka**

Utwórz `frontend/src/pages/Farmer/useFarmer.ts`:
```ts
import { useCallback, useEffect, useState } from 'react';
import { usePaginatedList } from '../../hooks/usePaginatedList';
import { getFarmerOffers, getPublicFarmer } from '../../api/offers';
import { ApiError } from '../../api/client';
import type { PublicFarmer, PublicOffer } from '../../types/models';
import type { CatalogSort } from '../Offers/catalogParams';

/**
 * Logika strony gospodarstwa: profil (jednorazowo) + lista jego ofert (paginacja
 * kursorowa, sort lokalny). `notFound` ⇒ 404 z API (brak/nie-rolnik). Sort tylko
 * 'newest'|'cheapest' ('nearest' nie ma sensu dla jednego rolnika).
 */
export const useFarmer = (id: number) => {
  const [farmer, setFarmer] = useState<PublicFarmer | null>(null);
  const [loadingFarmer, setLoadingFarmer] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [sort, setSort] = useState<CatalogSort>('newest');

  useEffect(() => {
    let alive = true;
    setLoadingFarmer(true);
    setNotFound(false);
    void (async () => {
      try {
        const data = await getPublicFarmer(id);
        if (alive) setFarmer(data);
      } catch (e) {
        if (alive && e instanceof ApiError) setNotFound(true);
      } finally {
        if (alive) setLoadingFarmer(false);
      }
    })();
    return () => { alive = false; };
  }, [id]);

  // fetchPage MUSI być stabilny; zmiana id/sort = świadomy reload pierwszej strony.
  const fetchPage = useCallback(
    (cursor?: string) => getFarmerOffers(id, sort, cursor),
    [id, sort],
  );
  const list = usePaginatedList<PublicOffer>(fetchPage, { showLoaderOnReload: true });

  return { farmer, loadingFarmer, notFound, sort, setSort, ...list };
};
```

- [ ] **Step 2: Typecheck frontu**

Run: `cd frontend && npx tsc -b` → bez błędów.

- [ ] **Step 3: Weryfikacja → przekaż do review.**

---

## Task 9: Frontend — hook `useFarmerMessage`

**Files:**
- Create: `frontend/src/pages/Farmer/useFarmerMessage.ts`

**Interfaces:**
- Consumes: `sendMessageToFarmer` (Task 5), `useAuthGate`.
- Produces: `useFarmerMessage(farmerId)` → ten sam kształt co `useStartMessage` (`{ opened, body, setBody, submitting, canSubmit, open, close, submit, authGate }`), żeby zasilić istniejący `MessageModal`. Używane przez Task 12.

- [ ] **Step 1: Implementacja (mirror `useStartMessage`, ale wysyłka do rolnika)**

Utwórz `frontend/src/pages/Farmer/useFarmerMessage.ts`:
```ts
import { useCallback, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { sendMessageToFarmer } from '../../api/messages';
import { ApiError } from '../../api/client';
import { useAuthGate } from '../../hooks/useAuthGate';

/**
 * „Napisz wiadomość" ze strony gospodarstwa (bez kontekstu oferty). Anonim → modal
 * logowania; zalogowany → modal pisania; po wysłaniu backend znajduje/tworzy wątek z rolnikiem.
 * Kształt zwrotki = useStartMessage (zasila ten sam MessageModal).
 */
export const useFarmerMessage = (farmerId: number) => {
  const { t } = useTranslation();
  const gate = useAuthGate();
  const [opened, setOpened] = useState(false);
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const open = useCallback(() => gate.requireAuth(() => setOpened(true)), [gate]);
  const close = useCallback(() => { setOpened(false); setBody(''); }, []);
  const canSubmit = body.trim().length > 0;

  const submit = useCallback(async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const env = await sendMessageToFarmer(farmerId, body.trim());
      notifications.show({ color: 'green', message: t(env.message as never) });
      close();
    } catch (e) {
      notifications.show({
        color: 'red',
        message: t((e instanceof ApiError ? e.message : 'api.server.error') as never),
      });
    } finally {
      setSubmitting(false);
    }
  }, [canSubmit, farmerId, body, t, close]);

  return { opened, body, setBody, submitting, canSubmit, open, close, submit, authGate: gate };
};
```

- [ ] **Step 2: Typecheck frontu**

Run: `cd frontend && npx tsc -b` → bez błędów.

- [ ] **Step 3: Weryfikacja → przekaż do review.**

---

## Task 10: Frontend — uogólnienie `ReviewsModal` (źródło-agnostyczne)

**Files:**
- Modify: `frontend/src/pages/Offers/detail/ReviewsModal.tsx`

**Interfaces:**
- Produces: `ReviewsModal` przyjmuje `fetchPage: (cursor?: string) => Promise<Page<Review>>` zamiast `offerId`. Używane przez Task 11 (`FarmerSidebar`). Po Task 13 `OfferPage` przestaje go używać.

- [ ] **Step 1: Zmień props z `offerId` na `fetchPage`**

W `frontend/src/pages/Offers/detail/ReviewsModal.tsx`:

`ReviewsModalBody` — zamień sygnaturę i źródło:
```ts
import type { Page, Review } from '../../../types/models';

const ReviewsModalBody = ({ fetchPage }: { fetchPage: (cursor?: string) => Promise<Page<Review>> }) => {
  const { t } = useTranslation();
  const list = usePaginatedList<Review>(fetchPage);
  ...
```
Usuń import `getPublicOfferReviews` z tego pliku (przeniesione do wołającego).

W komponencie `ReviewsModal` (eksport) zamień prop `offerId: number` na `fetchPage` i przekaż dalej do `ReviewsModalBody`:
```ts
export const ReviewsModal = ({
  fetchPage,
  sellerName,
  opened,
  onClose,
}: {
  fetchPage: (cursor?: string) => Promise<Page<Review>>;
  sellerName: string;
  opened: boolean;
  onClose: () => void;
}) => {
  ...
  {opened && <ReviewsModalBody fetchPage={fetchPage} />}
  ...
};
```
(Reszta — tytuł z `sellerName`, `forestModalHeaderStyles` — bez zmian.)

- [ ] **Step 2: Typecheck — oczekiwany błąd w `OfferPage` (jeszcze stare użycie)**

Run: `cd frontend && npx tsc -b`
Expected: błąd TYLKO w `OfferPage.tsx` (przekazuje `offerId`). To naprawia Task 13 — na razie zostaw, ale jeśli wykonujesz pojedynczo, tymczasowo dostosuj wywołanie w `OfferPage` do `fetchPage={(c)=>getPublicOfferReviews(offer.id,c)}` (Task 13 i tak je usunie).

> Wskazówka kolejności: jeśli wykonujesz task-po-tasku, połącz weryfikację Task 10 z Task 13 (ten sam plik `OfferPage` znika z użycia recenzji). Najpewniej: w Step 1 od razu zaktualizuj wywołanie w `OfferPage` na `fetchPage`, by `tsc -b` był czysty.

- [ ] **Step 3: Doprowadź `tsc -b` do zera błędów** (tymczasowy adapter w OfferPage albo realizacja razem z Task 13).

- [ ] **Step 4: Weryfikacja → przekaż do review.**

---

## Task 11: Frontend — `FarmerSidebar` + i18n `farmer.*`

**Files:**
- Create: `frontend/src/pages/Farmer/FarmerSidebar.tsx`
- Create: `frontend/src/pages/Farmer/FarmerSidebar.module.css`
- Modify: `frontend/src/core/locale/locale.ts`

**Interfaces:**
- Consumes: `PublicFarmer`, `ThumbsScore`, `reputationPercent`, `assetUrl`/`thumbUrlOf`.
- Produces: `<FarmerSidebar farmer onMessage onReadReviews />`. Używane przez Task 12.

- [ ] **Step 1: Dodaj klucz `farmer.*` do słownika**

W `frontend/src/core/locale/locale.ts`, jako nowy klucz główny najwyższego poziomu (np. po `offer: {…}`), dodaj:
```ts
  farmer: {
    hero: {
      eyebrow: "Gospodarstwo",
      titleHtml: "Oferty gospodarstwa <em>{{farm}}</em>",
      subtitle: "Wszystkie aktywne oferty tego gospodarstwa.",
      searchPlaceholder: "Szukaj wśród wszystkich ofert…",
      searchCta: "Szukaj",
    },
    message: "Napisz wiadomość",
    results: {
      countSuffix: "ofert tego gospodarstwa",
      sort: { newest: "Najnowsze", cheapest: "Najtańsze" },
    },
    empty: "To gospodarstwo nie ma teraz aktywnych ofert.",
    notFound: "Nie znaleziono takiego gospodarstwa.",
    backToCatalog: "Wróć do katalogu",
  },
```

- [ ] **Step 2: Komponent panelu**

Utwórz `frontend/src/pages/Farmer/FarmerSidebar.tsx` (treść = blok z `SellerProfileModal`, ale jako panel boczny; etykiety z `offer.seller.*`):
```tsx
import { useTranslation } from 'react-i18next';
import { Avatar, Button, Card, Stack } from '@mantine/core';
import { MapPin, MessageSquareText, Warehouse } from 'lucide-react';
import { assetUrl, thumbUrlOf } from '../../api/uploads';
import { ThumbsScore } from '../Account/shared/ThumbsScore';
import { reputationPercent } from '../Offers/detail/reputation';
import classes from './FarmerSidebar.module.css';
import type { PublicFarmer } from '../../types/models';

/** Panel boczny strony gospodarstwa (w miejscu filtrów): tożsamość, reputacja (łapki ↑/↓),
 *  adres, bio + akcje. Widok-only; dane z PublicFarmer. */
export const FarmerSidebar = ({
  farmer,
  onMessage,
  onReadReviews,
}: {
  farmer: PublicFarmer;
  onMessage: () => void;
  onReadReviews: () => void;
}) => {
  const { t } = useTranslation();
  const reviews = farmer.thumbsUp + farmer.thumbsDown;
  const percent = reputationPercent(farmer.thumbsUp, farmer.thumbsDown);
  const avatarSrc = farmer.avatarUrl ? assetUrl(thumbUrlOf(farmer.avatarUrl)) : null;

  return (
    <Card radius={24} padding="lg" className={classes.panel}>
      <Stack gap="md">
        <Stack gap={6} align="center">
          <Avatar src={avatarSrc} size={84} radius="50%">🧑‍🌾</Avatar>
          <h2 className={classes.name}>{farmer.displayName}</h2>
          {farmer.farmName && <p className={classes.farm}>{farmer.farmName}</p>}
        </Stack>

        {percent === null ? (
          <p className={classes.noReviews}>{t('offer.seller.noReviews')}</p>
        ) : (
          <Stack gap={8} align="center">
            <ThumbsScore up={farmer.thumbsUp} down={farmer.thumbsDown} size={18} />
            <span className={classes.repCaption}>
              {percent}% · {t('offer.seller.reviews', { count: reviews })}
            </span>
            <Button
              variant="light"
              color="forest"
              radius="md"
              size="xs"
              leftSection={<MessageSquareText size={15} />}
              onClick={onReadReviews}
            >
              {t('offer.seller.readReviews')}
            </Button>
          </Stack>
        )}

        <span className={classes.offersChip}>
          📦 {t('offer.seller.activeOffers', { count: farmer.activeOffers })}
        </span>

        {farmer.locAddress && (
          <div>
            <span className={classes.label}><MapPin size={14} color="#e0a219" /> {t('offer.seller.address')}</span>
            <p className={classes.addressText}>{farmer.locAddress}</p>
          </div>
        )}

        {farmer.bio && (
          <div>
            <span className={classes.label}><Warehouse size={14} color="#e0a219" /> {t('offer.seller.farm')}</span>
            <div className={classes.bioText} dangerouslySetInnerHTML={{ __html: farmer.bio }} />
          </div>
        )}

        <Button
          fullWidth
          radius="xl"
          styles={{ root: { backgroundColor: 'var(--mantine-color-honey-6)', color: '#21402C' } }}
          onClick={onMessage}
        >
          {t('farmer.message')}
        </Button>
      </Stack>
    </Card>
  );
};
```

- [ ] **Step 3: Style panelu**

Utwórz `frontend/src/pages/Farmer/FarmerSidebar.module.css`:
```css
.panel { position: sticky; top: 24px; background: #fbf8f0; border: 1px solid rgba(33,64,44,0.1); }
.name { margin: 0; font-family: 'Fraunces', serif; font-size: 1.4rem; color: #21402c; text-align: center; }
.farm { margin: 0; color: #6f8c5a; font-size: 0.9rem; text-align: center; }
.noReviews { color: #8a8a7a; font-size: 0.85rem; text-align: center; margin: 0; }
.repCaption { color: #6f8c5a; font-size: 0.85rem; }
.offersChip { align-self: center; background: rgba(33,64,44,0.07); border-radius: 999px; padding: 4px 12px; font-size: 0.85rem; color: #21402c; }
.label { display: inline-flex; align-items: center; gap: 6px; font-size: 0.75rem; text-transform: uppercase; font-weight: 700; color: #21402c; letter-spacing: 0.04em; }
.addressText { margin: 4px 0 0; color: #4a5c3a; font-size: 0.9rem; }
.bioText { margin-top: 4px; color: #4a5c3a; font-size: 0.9rem; line-height: 1.55; }
```

- [ ] **Step 4: Typecheck + lint**

Run: `cd frontend && npx tsc -b && npm run lint` → bez błędów.

- [ ] **Step 5: Weryfikacja → przekaż do review.**

---

## Task 12: Frontend — `FarmerPage` + trasa

**Files:**
- Create: `frontend/src/pages/Farmer/FarmerPage.tsx`
- Modify: `frontend/src/core/router.tsx`

**Interfaces:**
- Consumes: `useFarmer` (Task 8), `useFarmerMessage` (Task 9), `FarmerSidebar` (Task 11), `ReviewsModal` (Task 10), `useReserve`, `ReserveModal`, `OfferCard`, `LoadMoreButton`, `MessageModal`, `AuthRequiredModal`, `parseFarmerId`/`buildFarmerPath` (Task 6), `getPublicFarmerReviews` (Task 7), klasy z `OffersPage.module.css`.
- Produces: trasa `/gospodarstwo/:slugId` → `FarmerPage`.

- [ ] **Step 1: Komponent strony**

Utwórz `frontend/src/pages/Farmer/FarmerPage.tsx`:
```tsx
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { Alert, Anchor, Center, Loader, Stack } from '@mantine/core';
import { useFarmer } from './useFarmer';
import { useFarmerMessage } from './useFarmerMessage';
import { FarmerSidebar } from './FarmerSidebar';
import { parseFarmerId, buildFarmerPath } from './slug';
import { useReserve } from '../Offers/useReserve';
import { ReserveModal } from '../Offers/ReserveModal';
import { MessageModal } from '../Offers/MessageModal';
import { ReviewsModal } from '../Offers/detail/ReviewsModal';
import { getPublicFarmerReviews } from '../../api/offers';
import { OfferCard } from '../../components/OfferCard';
import { LoadMoreButton } from '../../components/LoadMoreButton';
import { AuthRequiredModal } from '../../components/AuthRequiredModal/AuthRequiredModal';
import classes from '../Offers/OffersPage.module.css';

/** Strona gospodarstwa (/gospodarstwo/:slugId) — widok; logika w useFarmer/useFarmerMessage. */
export const FarmerPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { slugId } = useParams();
  const id = parseFarmerId(slugId ?? '') ?? 0;
  const { farmer, loadingFarmer, notFound, sort, setSort, items, loading, loadingMore, error, hasMore, loadMore } =
    useFarmer(id);
  const message = useFarmerMessage(id);
  const reserve = useReserve();
  const [search, setSearch] = useState('');
  const [reviewsOpen, setReviewsOpen] = useState(false);

  // Szukajka GLOBALNA — wychodzi do pełnego katalogu.
  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/?q=${encodeURIComponent(q)}` : '/');
  };

  // Slug kanoniczny — jeśli ktoś wszedł ze złym/pustym slugiem, podmień URL (bez reloadu).
  if (farmer && slugId && slugId !== buildFarmerPath(id, farmer.farmName).split('/').pop()) {
    navigate(buildFarmerPath(id, farmer.farmName), { replace: true });
  }

  if (loadingFarmer) {
    return <Center py="xl"><Loader color="forest" /></Center>;
  }
  if (notFound || !farmer) {
    return (
      <Stack align="center" gap="md" py="xl">
        <Alert color="honey" variant="light">{t('farmer.notFound')}</Alert>
        <Anchor component={Link} to="/">{t('farmer.backToCatalog')}</Anchor>
      </Stack>
    );
  }

  const sortOptions = ['newest', 'cheapest'] as const;

  return (
    <>
      <section className={classes.hero}>
        <span className={classes.blob} aria-hidden />
        <div className={classes.heroInner}>
          <p className={classes.eyebrow}>{t('farmer.hero.eyebrow')}</p>
          <h1 className={classes.title}>
            <Trans
              i18nKey="farmer.hero.titleHtml"
              components={{ em: <em /> }}
              values={{ farm: farmer.farmName ?? farmer.displayName }}
            />
          </h1>
          <form className={classes.searchbar} onSubmit={submitSearch}>
            <div className={classes.searchField}>
              <input
                value={search}
                onChange={(e) => setSearch(e.currentTarget.value)}
                placeholder={t('farmer.hero.searchPlaceholder')}
              />
            </div>
            <button type="submit" className={classes.searchBtn}>{t('farmer.hero.searchCta')}</button>
          </form>
        </div>
      </section>

      <div className={classes.browse}>
        <aside className={classes.aside}>
          <FarmerSidebar farmer={farmer} onMessage={message.open} onReadReviews={() => setReviewsOpen(true)} />
        </aside>

        <section>
          <div className={classes.resultsBar}>
            <p className={classes.resultsCount}>
              <strong>{items.length}</strong> {t('farmer.results.countSuffix')}
            </p>
            <div className={classes.resultsTools}>
              <select
                className={classes.select}
                value={sort}
                onChange={(e) => setSort(e.currentTarget.value === 'cheapest' ? 'cheapest' : 'newest')}
              >
                {sortOptions.map((s) => (
                  <option key={s} value={s}>{t(`farmer.results.sort.${s}` as never)}</option>
                ))}
              </select>
            </div>
          </div>

          {loading && <Center py="xl"><Loader color="forest" /></Center>}
          {!loading && error && <Alert color="tomato" variant="light">{t('browse.error')}</Alert>}
          {!loading && !error && items.length === 0 && (
            <Alert color="honey" variant="light">{t('farmer.empty')}</Alert>
          )}
          {!loading && !error && items.length > 0 && (
            <div className={classes.cards}>
              {items.map((offer) => (
                <OfferCard
                  key={offer.id}
                  to={`/oferta/${offer.id}`}
                  onReserve={() => reserve.open(offer)}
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
            </div>
          )}

          <LoadMoreButton hasMore={hasMore} loading={loadingMore} onClick={loadMore} label={t('browse.loadMore')} />
        </section>
      </div>

      <ReviewsModal
        fetchPage={(c) => getPublicFarmerReviews(id, c)}
        sellerName={farmer.farmName ?? farmer.displayName}
        opened={reviewsOpen}
        onClose={() => setReviewsOpen(false)}
      />

      <ReserveModal
        offer={reserve.offer}
        methods={reserve.methods}
        crate={reserve.crate}
        self={reserve.self}
        canSubmit={reserve.canSubmit}
        submitting={reserve.submitting}
        onClose={reserve.close}
        onSubmit={() => void reserve.submit()}
      />

      <MessageModal
        opened={message.opened}
        recipientName={farmer.farmName ?? farmer.displayName}
        body={message.body}
        setBody={message.setBody}
        submitting={message.submitting}
        canSubmit={message.canSubmit}
        onClose={message.close}
        onSubmit={() => void message.submit()}
      />

      <AuthRequiredModal opened={reserve.authGate.opened} onClose={reserve.authGate.close} />
      <AuthRequiredModal opened={message.authGate.opened} onClose={message.authGate.close} />
    </>
  );
};
```

> Klasy potwierdzone w `OffersPage.module.css`: `hero blob heroInner eyebrow title searchbar searchField searchBtn browse aside resultsBar resultsCount resultsTools select cards`. Wszystkie użyte wyżej istnieją.

- [ ] **Step 2: Zarejestruj trasę**

W `frontend/src/core/router.tsx` dodaj import:
```ts
import { FarmerPage } from '../pages/Farmer/FarmerPage';
```
I trasę w grupie publicznej (`element: <Layout />` → `children`), obok `/oferta/:id`:
```ts
      { path: '/gospodarstwo/:slugId', element: <FarmerPage /> },
```

- [ ] **Step 3: Typecheck + lint + build**

Run: `cd frontend && npx tsc -b && npm run lint` → bez błędów.

- [ ] **Step 4: Weryfikacja w przeglądarce (autor).**

Backend dev `:4000`, front `:5175`. Wejdź na `/gospodarstwo/<id-testera>`: nagłówek z nazwą gospodarstwa, panel boczny (łapki, adres, bio, „Czytaj opinie", „Napisz wiadomość"), siatka ofert, sort, „Pokaż więcej". Szukajka → wpisz frazę → ląduje w `/?q=...`. Zły slug → URL podmienia się na kanoniczny.

- [ ] **Step 5: Przekaż do review.**

---

## Task 13: Frontend — „Zobacz profil" → strona; usunięcie modalu profilu

**Files:**
- Modify: `frontend/src/pages/Offers/OfferPage.tsx`
- Modify: `frontend/src/pages/Offers/detail/SellerCard.tsx` (bez zmian API, jeśli zostaje `onViewProfile`)
- Delete: `frontend/src/pages/Offers/detail/SellerProfileModal.tsx`
- Delete: `frontend/src/pages/Offers/detail/SellerProfileModal.module.css`

**Interfaces:**
- Consumes: `buildFarmerPath` (Task 6), `seller.sellerId` (Task 1).
- Produces: na stronie oferty „Zobacz profil" nawiguje do `/gospodarstwo/<slug>-<id>`; modal profilu i recenzji znikają z `OfferPage`.

- [ ] **Step 1: Przełącz `onViewProfile` na nawigację i usuń modale z `OfferPage`**

W `frontend/src/pages/Offers/OfferPage.tsx`:

Dodaj importy:
```ts
import { Link, useNavigate, useParams } from 'react-router-dom';
import { buildFarmerPath } from '../Farmer/slug';
```
Usuń importy: `SellerProfileModal`, `ReviewsModal` (oraz `useState` jeśli nie jest już używany — zostaje? `profileOpen`/`reviewsOpen` znikają; sprawdź pozostałe użycia `useState`).

W komponencie:
- Dodaj `const navigate = useNavigate();`.
- Usuń `const [profileOpen, setProfileOpen] = useState(false);` i `const [reviewsOpen, setReviewsOpen] = useState(false);`.
- W `<SellerCard … onViewProfile={() => navigate(buildFarmerPath(offer.seller.sellerId, offer.seller.farmName))} />`.
- Usuń bloki `<SellerProfileModal … />` i `<ReviewsModal … />`.

Reszta (`MessageModal`, `ReserveModal`, `AuthRequiredModal`) bez zmian.

- [ ] **Step 2: Usuń pliki modalu profilu**

```bash
rm frontend/src/pages/Offers/detail/SellerProfileModal.tsx
rm frontend/src/pages/Offers/detail/SellerProfileModal.module.css
```

- [ ] **Step 3: Sprawdź brak innych importów `SellerProfileModal`**

Run: `cd frontend && grep -rn "SellerProfileModal" src` → brak wyników.

- [ ] **Step 4: Typecheck + lint**

Run: `cd frontend && npx tsc -b && npm run lint` → bez błędów (potwierdza też, że uogólniony `ReviewsModal` z Task 10 nie ma już konsumenta z `offerId`).

- [ ] **Step 5: Weryfikacja w przeglądarce (autor).**

Strona oferty: „Zobacz profil" przenosi na `/gospodarstwo/...`. „Napisz wiadomość" działa jak wcześniej. Brak modalu profilu.

- [ ] **Step 6: Pełny zestaw testów obu pakietów.**

Run: `cd backend && npm test` → zielone.
Run: `cd frontend && npm test` → zielone.

- [ ] **Step 7: Przekaż do review.**

---

## Self-Review (autor planu)

**Pokrycie spec:**
- B1 sellerId → Task 1. B2 filtr seller → Task 2. B3 profil → Task 3. B4 wiadomość bez oferty → Task 5. (Opinie gospodarstwa — Task 4, wymagane przez „Czytaj opinie" w panelu, którego źródło per-oferta nie obsłuży bez offerId.)
- F1 trasa + slug → Task 6 + Task 12. F2 useFarmer → Task 8. F3 FarmerPage + hero globalny → Task 12. F4 FarmerSidebar + ThumbsScore → Task 11. F5 refaktor oferty + usunięcie modalu → Task 13. F6 i18n farmer.* → Task 11. F7 brzegi (404, pusto, auth) → Task 8/11/12.
- YAGNI: brak lokalnych filtrów/szukajki, brak osobnego endpointu listy (reuse `?seller=`), brak vanity-slug w ustawieniach — utrzymane.

**Uwagi wykonawcze:**
- Klucze i18n `api.farmer.notFound` (backend) — dodaj do słownika błędów `api.*` we froncie, jeśli front mapuje komunikaty błędów; sprawdź `grep -n "api.offer.notFound" frontend/src/core/locale/locale.ts` i dołóż analogiczny `api.farmer.notFound`. (Dotyczy Task 3/5 — dopisz przy Task 11 i18n.)
- Kolejność wykonania: 1→2→3→4→5 (backend), potem 6→7→8→9→10→11→12→13 (front). Task 10 i 13 dotykają `OfferPage` — domknij `tsc -b` łącznie.
- Reputacja/etykiety panelu reużywają `offer.seller.*` — potwierdź obecność kluczy `noReviews`, `reviews`, `readReviews`, `address`, `farm`, `activeOffers` (są w locale).
