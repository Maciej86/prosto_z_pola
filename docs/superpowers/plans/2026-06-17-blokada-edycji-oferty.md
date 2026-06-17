# Blokada edycji oferty + „ostatnia operacja" + snapshot ceny — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Zablokować edycję oferty z aktywnymi rezerwacjami (z powodem w formularzu), pokazać w karcie rezerwacji „zdarzenie + datę ostatniej operacji", oraz zamrozić cenę z chwili rezerwacji.

**Architecture:** A — guard po stronie `update_offer` + flaga `editable` z `get_my_offer`, front pokazuje Alert i wyłącza formularz. B — `reservation_select` dorzuca `updated_at`, karta renderuje etykietę zdarzenia + datę. C — nowe kolumny `price_*` w `reservations` (snapshot przy `create_reservation`), karta liczy cenę jednostkową + sumę.

**Tech Stack:** Express + mysql2 (surowy SQL), TypeScript; React + Mantine + i18next.

**Konwencje repo (WAŻNE):**
- **Commity: autor robi ręcznie.** Kroki „Checkpoint" = „gotowe do review", NIE uruchamiaj `git commit`.
- Weryfikacja: backend `cd backend && npx tsc --noEmit`; frontend `cd frontend && npx tsc -b` + `npx eslint <pliki>`. Brak harnessu DB dla zapytań → bramką jest tsc/eslint + ręczny test autora.
- Funkcje strzałkowe; importy backendu z `.js`; i18n bez hardcoded tekstów; logika w hookach.
- **Migracja DB (część C) — odpala autor** (podane w Task C1).

---

## CZĘŚĆ A — Blokada edycji oferty

### Task A1: Zapytanie `offer_has_active_reservations`

**Files:**
- Create: `backend/src/query/offers/offer_has_active_reservations.ts`

- [ ] **Step 1: Utwórz plik**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';

interface BlockedRow extends RowDataPacket {
  blocked: number;
}

/**
 * Czy oferta ma rezerwację „w toku" (pending/confirmed) — taka blokuje edycję.
 * fulfilled/rejected/cancelled NIE blokują. Zwraca boolean.
 */
export const offer_has_active_reservations = async (offerId: number): Promise<boolean> => {
  const [rows] = await pool.execute<BlockedRow[]>(
    `SELECT EXISTS(
        SELECT 1 FROM reservations
         WHERE offer_id = :offerId AND status IN ('pending','confirmed')
      ) AS blocked`,
    { offerId },
  );
  return rows[0]?.blocked === 1;
};
```

- [ ] **Step 2: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 3: Checkpoint**

```bash
git add backend/src/query/offers/offer_has_active_reservations.ts
```

---

### Task A2: Guard w `update_offer`

**Files:**
- Modify: `backend/src/query/offers/update_offer.ts`

- [ ] **Step 1: Dodaj import**

W bloku importów `update_offer.ts` dodaj:

```ts
import { offer_has_active_reservations } from './offer_has_active_reservations.js';
```

- [ ] **Step 2: Sprawdź blokadę przed UPDATE**

W `update_offer`, na początku bloku `try {` (zaraz po `try {`, przed `const pkg = await resolvePackage(...)`), wstaw:

```ts
    if (await offer_has_active_reservations(offerId)) {
      return fail('api.offers.lockedByReservations');
    }
```

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 4: Checkpoint**

```bash
git add backend/src/query/offers/update_offer.ts
```

---

### Task A3: `get_my_offer` zwraca `editable`

**Files:**
- Modify: `backend/src/query/offers/get_my_offer.ts`

- [ ] **Step 1: Dodaj import + pole do typu**

W `get_my_offer.ts` dodaj import:

```ts
import { offer_has_active_reservations } from './offer_has_active_reservations.js';
```

W interfejsie `OfferDetailRow`, po polu `photos: string[];` (przed `}`), dodaj:

```ts
  editable: boolean; // false, gdy oferta ma rezerwacje pending/confirmed
```

- [ ] **Step 2: Policz i zwróć `editable`**

W ciele `get_my_offer`, między pobraniem zdjęć a `return {`, dodaj:

```ts
  const editable = !(await offer_has_active_reservations(offerId));
```

W obiekcie `return { ... }`, po `photos: photoRows.map((p) => p.url),`, dodaj:

```ts
    editable,
```

- [ ] **Step 3: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 4: Checkpoint**

```bash
git add backend/src/query/offers/get_my_offer.ts
```

---

### Task A4: i18n — komunikaty blokady (front)

**Files:**
- Modify: `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: Klucz w module `offers.form`**

Znajdź w `locale.ts` (moduł `offers.form`):

```ts
      locationRequired: "Aby opublikować ofertę, najpierw ustaw lokalizację gospodarstwa.",
```

Tuż nad nim dodaj:

```ts
      lockedByReservations: "Oferta ma rezerwacje bez zatwierdzonego odbioru — nie można jej teraz edytować.",
```

- [ ] **Step 2: Klucz w gałęzi błędów API `api.offers`**

Znajdź w `locale.ts` (gałąź `api.offers`):

```ts
      notFound: "Nie znaleziono oferty.",
```

(to pierwsze wystąpienie wewnątrz `api: { ... offers: {`). Tuż pod nim dodaj:

```ts
      lockedByReservations: "Oferta ma rezerwacje bez zatwierdzonego odbioru — nie można jej teraz edytować.",
```

- [ ] **Step 3: Typecheck (typowane i18n)**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów.

- [ ] **Step 4: Checkpoint**

```bash
git add frontend/src/core/locale/locale.ts
```

---

### Task A5: Front — typ `OfferDetail` + `useOfferForm` udostępnia `editable`

**Files:**
- Modify: `frontend/src/types/models.ts`
- Modify: `frontend/src/pages/Account/offer/useOfferForm.ts`

- [ ] **Step 1: Pole `editable` w `OfferDetail`**

W `models.ts` zamień:

```ts
export interface OfferDetail extends OfferInput {
  id: number;
  status: OfferStatus;
}
```

na:

```ts
export interface OfferDetail extends OfferInput {
  id: number;
  status: OfferStatus;
  editable: boolean; // false, gdy oferta ma rezerwacje pending/confirmed (blokada edycji)
}
```

- [ ] **Step 2: `useOfferForm` — stan `editable` i jego ekspozycja**

W `useOfferForm.ts` dodaj stan obok innych `useState` (np. po `const [loading, setLoading] = useState(...)`; jeśli nazwa inna — dołóż w tej samej grupie):

```ts
  const [editable, setEditable] = useState(true);
```

W bloku ładowania zamień:

```ts
          const offer = await getMyOffer(offerId);
          if (cancelled) return;
          // odrzucamy id/status — formularz trzyma tylko pola OfferInput
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { id: _id, status: _status, ...values } = offer;
          form.setValues(values);
```

na:

```ts
          const offer = await getMyOffer(offerId);
          if (cancelled) return;
          // odrzucamy id/status/editable — formularz trzyma tylko pola OfferInput
          // eslint-disable-next-line @typescript-eslint/no-unused-vars
          const { id: _id, status: _status, editable: ed, ...values } = offer;
          setEditable(ed);
          form.setValues(values);
```

W obiekcie `return { ... }` hooka dodaj `editable,` (np. obok `isEdit`):

```ts
    isEdit: Boolean(offerId),
    editable,
```

- [ ] **Step 3: Typecheck + lint**

Run: `cd frontend && npx tsc -b && npx eslint src/types/models.ts src/pages/Account/offer/useOfferForm.ts`
Expected: brak błędów.

- [ ] **Step 4: Checkpoint**

```bash
git add frontend/src/types/models.ts frontend/src/pages/Account/offer/useOfferForm.ts
```

---

### Task A6: Front — `OfferForm` Alert + blokada pól i zapisu

**Files:**
- Modify: `frontend/src/pages/Account/offer/OfferForm.tsx`

- [ ] **Step 1: Odbierz `editable` z hooka**

Znajdź linię (ok. 91):

```ts
  const { form, categories, units, isPackage, canPublish, hasLocation, loading, submitting, submittingMode, submit, isEdit } =
```

Dodaj `editable` do destrukturyzacji:

```ts
  const { form, categories, units, isPackage, canPublish, hasLocation, loading, submitting, submittingMode, submit, isEdit, editable } =
```

- [ ] **Step 2: Alert blokady + opakowanie pól w fieldset**

W `return (`, zaraz po bloku nagłówka (po zamykającym `</div>` nagłówka, tj. po linii `<Text c="dimmed">{t('offers.form.lead')}</Text>` i jej `</div>`), a PRZED `{/* Krok 1: Co oferujesz? */}`, wstaw Alert oraz OTWARCIE fieldsetu:

```tsx
      {isEdit && !editable && (
        <Alert color="yellow" variant="light" icon={<Lock size={18} />}>
          {t('offers.form.lockedByReservations')}
        </Alert>
      )}

      <fieldset
        disabled={isEdit && !editable}
        style={{ border: 0, padding: 0, margin: 0, minInlineSize: 'auto', display: 'contents' }}
      >
```

Następnie znajdź koniec ostatniego kroku formularza — linię `</Step>` bezpośrednio przed blokiem `{!isEdit && !hasLocation && (` (Alert lokalizacji). Po tym `</Step>` ZAMKNIJ fieldset:

```tsx
      </Step>
      </fieldset>
```

(Uwaga: `display: 'contents'` sprawia, że fieldset nie zaburza layoutu `Stack`, a `disabled` nadal wyłącza wszystkie kontrolki w środku.)

- [ ] **Step 3: Dodaj import ikony `Lock`**

W imporcie z `lucide-react` (gdzie są `Eye`, `MapPin`…) dodaj `Lock`:

```ts
import { Eye, MapPin, Lock } from 'lucide-react';
```

(Jeśli lista importów lucide jest inna — dołóż `Lock` do istniejącej listy z `lucide-react`.)

- [ ] **Step 4: Wyłącz przycisk zapisu przy blokadzie**

W przycisku publikacji/zapisu (ok. linia 363) zamień:

```tsx
              disabled={!canPublish || submitting || (!isEdit && !hasLocation)}
```

na:

```tsx
              disabled={!canPublish || submitting || (!isEdit && !hasLocation) || (isEdit && !editable)}
```

- [ ] **Step 5: Typecheck + lint**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Account/offer/OfferForm.tsx`
Expected: brak błędów.

- [ ] **Step 6: Checkpoint**

```bash
git add frontend/src/pages/Account/offer/OfferForm.tsx
```

---

## CZĘŚĆ B — „Ostatnia operacja" w karcie rezerwacji

### Task B1: Backend — `reservation_select` dorzuca `updatedAt`

**Files:**
- Modify: `backend/src/query/reservations/reservation_select.ts`

- [ ] **Step 1: SELECT — dodaj `updated_at`**

W `RESERVATION_SELECT` zamień fragment:

```ts
  SELECT r.id, r.status, r.code, r.created_at AS createdAt,
```

na:

```ts
  SELECT r.id, r.status, r.code, r.created_at AS createdAt, r.updated_at AS updatedAt,
```

- [ ] **Step 2: Typy — `ReservationRow` i `ReservationDbRow`**

W interfejsie `ReservationRow`, po `createdAt: string;` dodaj:

```ts
  updatedAt: string;
```

W interfejsie `ReservationDbRow`, po `createdAt: string | Date;` dodaj:

```ts
  updatedAt: string | Date;
```

- [ ] **Step 3: Mapowanie**

W `mapReservationRows`, w zwracanym obiekcie po `createdAt: new Date(r.createdAt).toISOString(),` dodaj:

```ts
    updatedAt: new Date(r.updatedAt).toISOString(),
```

- [ ] **Step 4: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 5: Checkpoint**

```bash
git add backend/src/query/reservations/reservation_select.ts
```

---

### Task B2: i18n — etykiety zdarzeń `lastOp`

**Files:**
- Modify: `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: Dodaj zestaw `lastOp` obok `status` rezerwacji**

Znajdź w `locale.ts` (moduł `account.reservations`) blok statusu karty:

```ts
      status: {
        pending: "Oczekuje",
        confirmed: "Potwierdzona",
        fulfilled: "Odebrana",
        cancelled: "Anulowana",
        rejected: "Odrzucona",
      },
```

Bezpośrednio PO jego zamykającym `},` dodaj:

```ts
      lastOp: {
        pending: "Zarezerwowano",
        confirmed: "Potwierdzono",
        fulfilled: "Odebrano",
        cancelled: "Anulowano",
        rejected: "Odrzucono",
      },
      total: "Razem",
```

- [ ] **Step 2: Typecheck**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów.

- [ ] **Step 3: Checkpoint**

```bash
git add frontend/src/core/locale/locale.ts
```

---

### Task B3: Front — typ `Reservation` + linia „zdarzenie + data" w karcie

**Files:**
- Modify: `frontend/src/types/models.ts`
- Modify: `frontend/src/pages/Account/reservations/ReservationCard.tsx`

- [ ] **Step 1: Pole `updatedAt` w typie `Reservation`**

W `models.ts`, w interfejsie `Reservation`, po `createdAt: string;` dodaj:

```ts
  updatedAt: string;
```

- [ ] **Step 2: Karta — zamień datę `createdAt` na „zdarzenie – data ostatniej operacji"**

W `ReservationCard.tsx` zamień:

```tsx
          <Text fz="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
            {formatDate(r.createdAt)}
          </Text>
```

na:

```tsx
          <Text fz="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
            {t(`account.reservations.lastOp.${r.status}` as never)} – {formatDate(r.updatedAt)}
          </Text>
```

- [ ] **Step 3: Typecheck + lint**

Run: `cd frontend && npx tsc -b && npx eslint src/types/models.ts src/pages/Account/reservations/ReservationCard.tsx`
Expected: brak błędów.

- [ ] **Step 4: Checkpoint**

```bash
git add frontend/src/types/models.ts frontend/src/pages/Account/reservations/ReservationCard.tsx
```

---

## CZĘŚĆ C — Snapshot ceny na rezerwacji

### Task C1: Schema + migracja DB

**Files:**
- Modify: `backend/db/schema.sql`

- [ ] **Step 1: Dodaj kolumny do `CREATE TABLE reservations`**

W `schema.sql` znajdź:

```sql
  qty_self_harvest DECIMAL(12,2)  NULL,                         -- samodzielny zbiór z pola
```

Tuż pod nim dodaj:

```sql
  price_crate        DECIMAL(10,2) NULL,                        -- snapshot ceny jednostkowej (skrzynka) z chwili rezerwacji
  price_self_harvest DECIMAL(10,2) NULL,                        -- snapshot ceny jednostkowej (samozbiór) z chwili rezerwacji
```

- [ ] **Step 2: Migracja istniejącej bazy (ODPALA AUTOR)**

Autor uruchamia na bazie dev:

```sql
ALTER TABLE reservations
  ADD COLUMN price_crate        DECIMAL(10,2) NULL AFTER qty_self_harvest,
  ADD COLUMN price_self_harvest DECIMAL(10,2) NULL AFTER price_crate;
```

(Albo odtworzenie ze `schema.sql` / `npm run db:seed:fresh` na bazie dev.)

- [ ] **Step 3: Checkpoint**

```bash
git add backend/db/schema.sql
```

---

### Task C2: `create_reservation` zapisuje snapshot ceny

**Files:**
- Modify: `backend/src/query/reservations/create_reservation.ts`

- [ ] **Step 1: Rozszerz typ `OfferRow` o ceny**

W `create_reservation.ts`, w interfejsie `OfferRow`, po `pickup_self_harvest: number;` dodaj:

```ts
  price_crate: string | null;
  price_self_harvest: string | null;
```

- [ ] **Step 2: SELECT oferty — dobierz ceny**

Zamień:

```ts
      `SELECT seller_id, status, pickup_crate, pickup_self_harvest
         FROM offers WHERE id = :offerId LIMIT 1`,
```

na:

```ts
      `SELECT seller_id, status, pickup_crate, pickup_self_harvest, price_crate, price_self_harvest
         FROM offers WHERE id = :offerId LIMIT 1`,
```

- [ ] **Step 3: INSERT — zapisz snapshot (tylko dla zarezerwowanych sposobów)**

Zamień blok INSERT:

```ts
          `INSERT INTO reservations
             (offer_id, customer_id, qty_crate, qty_self_harvest, message, code, status)
           VALUES (:offerId, :customerId, :qtyCrate, :qtySelfHarvest, :message, :code, 'pending')`,
          {
            offerId: input.offerId,
            customerId: ctx.customerId,
            qtyCrate: input.qtyCrate ?? null,
            qtySelfHarvest: input.qtySelfHarvest ?? null,
            message: input.message?.trim() || null,
            code,
          },
```

na:

```ts
          `INSERT INTO reservations
             (offer_id, customer_id, qty_crate, qty_self_harvest, price_crate, price_self_harvest, message, code, status)
           VALUES (:offerId, :customerId, :qtyCrate, :qtySelfHarvest, :priceCrate, :priceSelfHarvest, :message, :code, 'pending')`,
          {
            offerId: input.offerId,
            customerId: ctx.customerId,
            qtyCrate: input.qtyCrate ?? null,
            qtySelfHarvest: input.qtySelfHarvest ?? null,
            // Snapshot ceny jednostkowej z chwili rezerwacji — tylko dla wybranych sposobów.
            priceCrate: input.qtyCrate != null ? offer.price_crate : null,
            priceSelfHarvest: input.qtySelfHarvest != null ? offer.price_self_harvest : null,
            message: input.message?.trim() || null,
            code,
          },
```

- [ ] **Step 4: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 5: Checkpoint**

```bash
git add backend/src/query/reservations/create_reservation.ts
```

---

### Task C3: `reservation_select` zwraca ceny snapshotu

**Files:**
- Modify: `backend/src/query/reservations/reservation_select.ts`

- [ ] **Step 1: SELECT — dobierz ceny**

W `RESERVATION_SELECT` zamień:

```ts
         o.seller_id AS farmerId,
```

na:

```ts
         o.seller_id AS farmerId,
         r.price_crate AS priceCrate, r.price_self_harvest AS priceSelfHarvest,
```

- [ ] **Step 2: Typy**

W `ReservationRow`, po `qtySelfHarvest: number | null;` dodaj:

```ts
  priceCrate: number | null;
  priceSelfHarvest: number | null;
```

W `ReservationDbRow`, po `qtySelfHarvest: string | null;` dodaj:

```ts
  priceCrate: string | null;
  priceSelfHarvest: string | null;
```

- [ ] **Step 3: Mapowanie**

W `mapReservationRows`, po `qtySelfHarvest: num(r.qtySelfHarvest),` dodaj:

```ts
    priceCrate: num(r.priceCrate),
    priceSelfHarvest: num(r.priceSelfHarvest),
```

- [ ] **Step 4: Typecheck**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 5: Checkpoint**

```bash
git add backend/src/query/reservations/reservation_select.ts
```

---

### Task C4: Front — typ `Reservation` + cena (jednostkowa + suma) w karcie

**Files:**
- Modify: `frontend/src/types/models.ts`
- Modify: `frontend/src/pages/Account/reservations/ReservationCard.tsx`

- [ ] **Step 1: Pola cen w typie `Reservation`**

W `models.ts`, w interfejsie `Reservation`, po `qtySelfHarvest: number | null;` dodaj:

```ts
  priceCrate: number | null; // cena jednostkowa zamrożona z chwili rezerwacji (skrzynka)
  priceSelfHarvest: number | null; // …samozbiór
```

- [ ] **Step 2: Karta — dołóż cenę do rozpiski + sumę łączną**

W `ReservationCard.tsx` zamień definicję `breakdown` i `total`:

```tsx
  const breakdown = [
    r.qtyCrate != null && { key: 'crate', icon: '🧺', qty: r.qtyCrate },
    r.qtySelfHarvest != null && { key: 'selfHarvest', icon: '🍂', qty: r.qtySelfHarvest },
  ].filter(Boolean) as { key: string; icon: string; qty: number }[];
  const total = (r.qtyCrate ?? 0) + (r.qtySelfHarvest ?? 0);
```

na:

```tsx
  const zl = (v: number): string => v.toFixed(2).replace('.', ',');
  const breakdown = [
    r.qtyCrate != null && { key: 'crate', icon: '🧺', qty: r.qtyCrate, price: r.priceCrate },
    r.qtySelfHarvest != null && {
      key: 'selfHarvest',
      icon: '🍂',
      qty: r.qtySelfHarvest,
      price: r.priceSelfHarvest,
    },
  ].filter(Boolean) as { key: string; icon: string; qty: number; price: number | null }[];
  const total = (r.qtyCrate ?? 0) + (r.qtySelfHarvest ?? 0);
  // Suma łączna z zamrożonych cen (tylko pozycje, które mają snapshot ceny).
  const grandTotal = breakdown.reduce((s, b) => s + (b.price != null ? b.qty * b.price : 0), 0);
  const hasPrice = breakdown.some((b) => b.price != null);
```

- [ ] **Step 3: Karta — render ceny w rozpisce + linia „Razem"**

W `ReservationCard.tsx` zamień blok rozpiski:

```tsx
        <Group gap="md" wrap="wrap">
          {breakdown.map((b) => (
            <Text key={b.key} fz="sm" c="forest.9">
              {b.icon}{' '}
              <Text span fz="xs" c="dimmed">
                {t(`account.reservations.pickup.${b.key}` as never)}:
              </Text>{' '}
              {formatQuantity(b.qty, r.unitForms, r.unitName)}
            </Text>
          ))}
        </Group>
```

na:

```tsx
        <Group gap="md" wrap="wrap">
          {breakdown.map((b) => (
            <Text key={b.key} fz="sm" c="forest.9">
              {b.icon}{' '}
              <Text span fz="xs" c="dimmed">
                {t(`account.reservations.pickup.${b.key}` as never)}:
              </Text>{' '}
              {formatQuantity(b.qty, r.unitForms, r.unitName)}
              {b.price != null && (
                <Text span c="dimmed">
                  {' '}× {zl(b.price)} zł = <Text span fw={600}>{zl(b.qty * b.price)} zł</Text>
                </Text>
              )}
            </Text>
          ))}
        </Group>

        {hasPrice && breakdown.length > 1 && (
          <Text fz="sm" fw={700} c="forest.9">
            {t('account.reservations.total')}: {zl(grandTotal)} zł
          </Text>
        )}
```

- [ ] **Step 4: Typecheck + lint**

Run: `cd frontend && npx tsc -b && npx eslint src/types/models.ts src/pages/Account/reservations/ReservationCard.tsx`
Expected: brak błędów.

- [ ] **Step 5: Ręczny test (autor)**

- Edycja oferty z rezerwacją `pending`/`confirmed` → Alert „Oferta ma rezerwacje…", pola wyszarzone, „Zapisz" wyłączone. Oferta bez aktywnych rezerwacji → edycja działa.
- Ukrycie/usunięcie oferty z rezerwacjami → nadal działa (bez blokady).
- Karta rezerwacji (klient i rolnik): „{zdarzenie} – data" (np. „Odebrano – 20.06.2026") + cena „… × 2,00 zł = 10,00 zł" + „Razem" przy dwóch sposobach.
- Po podniesieniu ceny oferty (gdy znów edytowalna) stara rezerwacja pokazuje cenę sprzed zmiany.

- [ ] **Step 6: Checkpoint**

```bash
git add frontend/src/types/models.ts frontend/src/pages/Account/reservations/ReservationCard.tsx
```

---

## Self-review (autor planu)

- **Pokrycie specu:** A — `offer_has_active_reservations` (A1) + guard `update_offer` (A2) + flaga `editable` w `get_my_offer` (A3) + i18n (A4) + front typ/hook (A5) + Alert/blokada (A6) ✓. Ukrycie/usunięcie bez guardu (nie tykamy `archive`/`delete`) ✓. B — `updatedAt` (B1) + i18n `lastOp`/`total` (B2) + typ/karta (B3) ✓. C — schema+migracja (C1) + snapshot w create (C2) + select (C3) + typ/karta (C4) ✓.
- **Spójność typów:** `editable: boolean` w `OfferDetailRow` (A3) ↔ `OfferDetail` (A5) ↔ destrukturyzacja w `useOfferForm`. `updatedAt: string` w `ReservationRow`/`ReservationDbRow`/`Reservation`. `priceCrate`/`priceSelfHarvest` (number|null front, string|null DbRow) spójne w create/select/typie/karcie. Klucze i18n: `offers.form.lockedByReservations`, `api.offers.lockedByReservations`, `account.reservations.lastOp.*`, `account.reservations.total`.
- **Brak placeholderów:** każdy krok ma realny kod i komendę.
- **Odstępstwo od TDD:** świadome — brak harnessu DB dla zapytań (jak reszta warstwy); bramka tsc/eslint + ręczny test (konwencja repo). Commity wykonuje autor.
