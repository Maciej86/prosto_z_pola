# Informacja o ukryciu oferty na rezerwacji — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pokazać klientowi na jego AKTYWNEJ rezerwacji komunikat, gdy powiązana oferta została świadomie ukryta — osobno dla ukrycia przez rolnika (z przyciskiem „Napisz do rolnika") i przez administrację (sam komunikat o naruszeniu regulaminu).

**Architecture:** Backend dokłada jeden goły fakt do wspólnego kształtu rezerwacji (`offerHiddenBy: 'farmer'|'admin'|null`), liczony czystą funkcją z kolumn `offers.moderated_by` + `offers.archived_reason`. Front trzyma reguły prezentacji w czystej funkcji decyzyjnej i renderuje `Alert` w `ReservationCard`, reużywając istniejącego modala pisania (`MessageModal` + `useStartMessage`).

**Tech Stack:** Express + mysql2 (surowy SQL) + TypeScript (backend); React + Mantine + i18next + Vitest (frontend).

## Global Constraints

- **Bez commitów przez Claude** (CLAUDE.md) — kroki „Weryfikacja" zamiast „Commit"; commit robi autor ręcznie po przeglądzie. Postęp śledź w `.superpowers/sdd/progress.md` (nowa sekcja dla tego planu).
- **Bez migracji bazy** — kolumny `offers.moderated_by` i `offers.archived_reason` już istnieją.
- **Funkcje strzałkowe** wszędzie (`const fn = () => {}`).
- **Testy w `__test/`** współlokowane obok kodu.
- **i18n obowiązkowe** — żadnych tekstów na sztywno w JSX; klucze pod istniejącym kluczem głównym `account.reservations.*` w `frontend/src/core/locale/locale.ts`.
- **Modale** używają `forestModalHeaderStyles` — spełnione przez reużycie istniejącego `MessageModal`.
- **Weryfikacja:** backend `npx tsc --noEmit` + `npx vitest run`; frontend `npx tsc -b` + `npx eslint` + `npx vitest run`.
- **Zakres wykrywania:** `moderated_by IS NOT NULL` → `'admin'` (pierwszeństwo); inaczej `archived_reason === 'manual'` → `'farmer'`; inaczej `null`. Auto-archiwizacja (`expired`/`sold_out`) → `null`.
- **Zakres prezentacji:** nakładka tylko dla `perspective === 'customer'`, status `pending`|`confirmed`, `offerHiddenBy !== null`.

---

## File Structure

**Backend:**
- `backend/src/query/reservations/reservation_select.ts` (MODIFY) — czysta funkcja `deriveOfferHiddenBy`, pola w `ReservationRow`/`ReservationDbRow`, kolumny w `RESERVATION_SELECT`, mapowanie.
- `backend/src/query/reservations/__test/reservation_select.test.ts` (CREATE) — testy `deriveOfferHiddenBy`.

**Frontend:**
- `frontend/src/types/models.ts` (MODIFY) — pole `offerHiddenBy` w `Reservation`.
- `frontend/src/pages/Account/reservations/offerHiddenNotice.ts` (CREATE) — czysta funkcja decyzyjna.
- `frontend/src/pages/Account/reservations/__test/offerHiddenNotice.test.ts` (CREATE) — testy decyzji.
- `frontend/src/core/locale/locale.ts` (MODIFY) — klucze `account.reservations.offerHidden.*`.
- `frontend/src/pages/Account/reservations/ReservationCard.tsx` (MODIFY) — `Alert` + reużycie `MessageModal`/`useStartMessage`.

---

## Task 1: Backend — `offerHiddenBy` na rezerwacji

**Files:**
- Modify: `backend/src/query/reservations/reservation_select.ts`
- Test: `backend/src/query/reservations/__test/reservation_select.test.ts`

**Interfaces:**
- Produces: `deriveOfferHiddenBy(moderatedBy: number | null, archivedReason: string | null): 'farmer' | 'admin' | null` oraz pole `offerHiddenBy: 'farmer' | 'admin' | null` w `ReservationRow`.

- [ ] **Step 1: Napisz failing test**

Utwórz `backend/src/query/reservations/__test/reservation_select.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { deriveOfferHiddenBy } from '../reservation_select';

describe('deriveOfferHiddenBy', () => {
  it('aktywna oferta (brak moderacji, brak archiwizacji) → null', () => {
    expect(deriveOfferHiddenBy(null, null)).toBe(null);
  });

  it("ręczne 'Ukryj' rolnika (archived_reason='manual', bez moderacji) → 'farmer'", () => {
    expect(deriveOfferHiddenBy(null, 'manual')).toBe('farmer');
  });

  it('ukrycie przez admina (moderated_by ustawione) → admin', () => {
    expect(deriveOfferHiddenBy(7, null)).toBe('admin');
  });

  it('admin ma pierwszeństwo nawet przy archived_reason=manual', () => {
    expect(deriveOfferHiddenBy(7, 'manual')).toBe('admin');
  });

  it("auto-archiwizacja (expired/sold_out) → null", () => {
    expect(deriveOfferHiddenBy(null, 'expired')).toBe(null);
    expect(deriveOfferHiddenBy(null, 'sold_out')).toBe(null);
  });
});
```

- [ ] **Step 2: Uruchom test — ma NIE przejść**

Run: `cd backend && npx vitest run src/query/reservations/__test/reservation_select.test.ts`
Expected: FAIL — `deriveOfferHiddenBy is not a function` / brak eksportu.

- [ ] **Step 3: Dodaj czystą funkcję + pole interfejsu**

W `backend/src/query/reservations/reservation_select.ts`, w bloku interfejsu `ReservationRow`, po linii `customerBlocked: boolean;` dodaj:

```ts
  // Czy powiązana oferta jest świadomie ukryta i przez kogo (do komunikatu u klienta).
  // 'admin' = moderacja, 'farmer' = ręczne „Ukryj", null = aktywna/auto-wygasła.
  offerHiddenBy: 'farmer' | 'admin' | null;
```

Pod definicją interfejsu `ReservationRow` (przed `RESERVATION_SELECT`) dodaj czystą funkcję:

```ts
/**
 * Czy oferta powiązana z rezerwacją jest ŚWIADOMIE ukryta i przez kogo.
 * Admin ma pierwszeństwo (moderacja ważniejsza niż archiwizacja rolnika).
 * Tylko ręczne „Ukryj" (`manual`) liczy się jako ukrycie rolnika — auto
 * (`expired`/`sold_out`) zwraca null.
 */
export const deriveOfferHiddenBy = (
  moderatedBy: number | null,
  archivedReason: string | null,
): 'farmer' | 'admin' | null =>
  moderatedBy !== null ? 'admin' : archivedReason === 'manual' ? 'farmer' : null;
```

- [ ] **Step 4: Uruchom test — ma przejść**

Run: `cd backend && npx vitest run src/query/reservations/__test/reservation_select.test.ts`
Expected: PASS (6 asercji).

- [ ] **Step 5: Dociągnij kolumny w SELECT i zmapuj pole**

W `RESERVATION_SELECT`, w sekcji bloków oferty (po `, s.blocked_at AS farmerBlockedAt, cu.blocked_at AS customerBlockedAt`) dopisz nowy wiersz:

```sql
         , o.moderated_by AS offerModeratedBy, o.archived_reason AS offerArchivedReason
```

W interfejsie `ReservationDbRow`, po `customerBlockedAt: string | Date | null;` dodaj:

```ts
  offerModeratedBy: number | null;
  offerArchivedReason: string | null;
```

W `mapReservationRows`, w zwracanym obiekcie po `customerBlocked: r.customerBlockedAt !== null,` dodaj:

```ts
    offerHiddenBy: deriveOfferHiddenBy(r.offerModeratedBy, r.offerArchivedReason),
```

- [ ] **Step 6: Weryfikacja**

Run: `cd backend && npx tsc --noEmit && npx vitest run`
Expected: tsc czysty; wszystkie testy PASS (m.in. nowe `deriveOfferHiddenBy`).
Zaznacz Task 1 jako zrobiony w `.superpowers/sdd/progress.md`. (Commit robi autor.)

---

## Task 2: Frontend — typ, klucze i18n, czysta funkcja decyzyjna

**Files:**
- Modify: `frontend/src/types/models.ts`
- Modify: `frontend/src/core/locale/locale.ts`
- Create: `frontend/src/pages/Account/reservations/offerHiddenNotice.ts`
- Test: `frontend/src/pages/Account/reservations/__test/offerHiddenNotice.test.ts`

**Interfaces:**
- Consumes: pole `offerHiddenBy` z backendu (Task 1).
- Produces: `offerHiddenNotice(perspective, status, offerHiddenBy): { kind: 'farmer' | 'admin'; showMessageButton: boolean } | null` oraz pole `offerHiddenBy: 'farmer' | 'admin' | null` w typie `Reservation`.

- [ ] **Step 1: Dodaj pole do typu `Reservation`**

W `frontend/src/types/models.ts`, w interfejsie `Reservation`, po linii `customerBlocked: boolean; // klient zablokowany — ostrzeżenie w panelu rolnika` dodaj:

```ts
  offerHiddenBy: 'farmer' | 'admin' | null; // oferta świadomie ukryta: 'farmer'=„Ukryj", 'admin'=moderacja, null=widoczna
```

- [ ] **Step 2: Dodaj klucze i18n**

W `frontend/src/core/locale/locale.ts`, w obiekcie `account.reservations`, zaraz po bloku `blocked: { … },` dodaj:

```ts
      offerHidden: {
        farmer: {
          title: 'Oferta ukryta przez rolnika',
          body: 'Oferta została ukryta przez rolnika. Potwierdź rezerwację w wiadomości.',
        },
        admin: {
          title: 'Oferta ukryta przez administrację',
          body: 'Oferta została ukryta przez administrację z powodu naruszenia regulaminu.',
        },
        messageFarmer: 'Napisz do rolnika',
      },
```

- [ ] **Step 3: Napisz failing test czystej funkcji**

Utwórz `frontend/src/pages/Account/reservations/__test/offerHiddenNotice.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { offerHiddenNotice } from '../offerHiddenNotice';

describe('offerHiddenNotice', () => {
  it('klient + aktywna (pending) + ukryta przez rolnika → wariant farmer Z przyciskiem', () => {
    expect(offerHiddenNotice('customer', 'pending', 'farmer')).toEqual({
      kind: 'farmer',
      showMessageButton: true,
    });
  });

  it('klient + aktywna (confirmed) + ukryta przez admina → wariant admin BEZ przycisku', () => {
    expect(offerHiddenNotice('customer', 'confirmed', 'admin')).toEqual({
      kind: 'admin',
      showMessageButton: false,
    });
  });

  it('oferta niewykryta jako ukryta → null', () => {
    expect(offerHiddenNotice('customer', 'pending', null)).toBe(null);
  });

  it('perspektywa rolnika → null (nakładka tylko u klienta)', () => {
    expect(offerHiddenNotice('farmer', 'pending', 'farmer')).toBe(null);
  });

  it('rezerwacja nieaktywna (fulfilled/rejected/cancelled) → null', () => {
    expect(offerHiddenNotice('customer', 'fulfilled', 'farmer')).toBe(null);
    expect(offerHiddenNotice('customer', 'rejected', 'admin')).toBe(null);
    expect(offerHiddenNotice('customer', 'cancelled', 'farmer')).toBe(null);
  });
});
```

- [ ] **Step 4: Uruchom test — ma NIE przejść**

Run: `cd frontend && npx vitest run src/pages/Account/reservations/__test/offerHiddenNotice.test.ts`
Expected: FAIL — brak modułu `../offerHiddenNotice`.

- [ ] **Step 5: Zaimplementuj czystą funkcję**

Utwórz `frontend/src/pages/Account/reservations/offerHiddenNotice.ts`:

```ts
import type { ReservationStatus } from '../../../types/models';

/** Decyzja o nakładce „oferta ukryta" na karcie rezerwacji. null = nie pokazuj. */
export interface OfferHiddenNotice {
  kind: 'farmer' | 'admin';
  showMessageButton: boolean; // przycisk „Napisz do rolnika" tylko przy ukryciu przez rolnika
}

/**
 * Czy i jak pokazać nakładkę o ukryciu oferty. Tylko u KLIENTA, tylko dla
 * AKTYWNEJ rezerwacji (pending/confirmed) i tylko gdy oferta jest świadomie ukryta.
 */
export const offerHiddenNotice = (
  perspective: 'farmer' | 'customer',
  status: ReservationStatus,
  offerHiddenBy: 'farmer' | 'admin' | null,
): OfferHiddenNotice | null => {
  if (perspective !== 'customer') return null;
  if (status !== 'pending' && status !== 'confirmed') return null;
  if (offerHiddenBy === null) return null;
  return { kind: offerHiddenBy, showMessageButton: offerHiddenBy === 'farmer' };
};
```

> Uwaga: upewnij się, że `ReservationStatus` jest eksportowany z `frontend/src/types/models.ts` (jest — używa go interfejs `Reservation`). Jeśli nie, zaimportuj właściwy typ statusu.

- [ ] **Step 6: Uruchom test — ma przejść**

Run: `cd frontend && npx vitest run src/pages/Account/reservations/__test/offerHiddenNotice.test.ts`
Expected: PASS (5 testów).

- [ ] **Step 7: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Account/reservations/offerHiddenNotice.ts src/pages/Account/reservations/__test/offerHiddenNotice.test.ts src/types/models.ts`
Expected: tsc czysty; eslint czysty.
Zaznacz Task 2 w ledgerze.

---

## Task 3: Frontend — nakładka w `ReservationCard` + przycisk wiadomości

**Files:**
- Modify: `frontend/src/pages/Account/reservations/ReservationCard.tsx`

**Interfaces:**
- Consumes: `offerHiddenNotice` (Task 2), pole `r.offerHiddenBy` (Task 1/2), istniejące `MessageModal` (`frontend/src/pages/Offers/MessageModal.tsx`) i `useStartMessage` (`frontend/src/pages/Offers/useStartMessage.ts`).

> Ten task to wpięcie widoku. Logika decyzji jest już pokryta testem czystej funkcji (Task 2); poprawność wiringu weryfikujemy `tsc -b` + `eslint` (wzór jak przy `OfferForm` — logika w hooku/funkcji testowana, widok weryfikowany typami). Nie dodajemy kruchego testu renderu.

- [ ] **Step 1: Dodaj importy**

W `frontend/src/pages/Account/reservations/ReservationCard.tsx`:

- Do importu z `@mantine/core` dodaj `Stack`:
  `import { Alert, Badge, Button, Group, Stack, Text } from '@mantine/core';`
- Do importu z `lucide-react` dodaj `EyeOff` i `Mail`:
  `import { Check, EyeOff, Mail, MapPin, QrCode, ShoppingBasket, Sprout, Star, User, X } from 'lucide-react';`
- Po imporcie `isCounterpartyBlocked` dodaj:
  ```ts
  import { offerHiddenNotice } from './offerHiddenNotice';
  import { MessageModal } from '../../Offers/MessageModal';
  import { useStartMessage } from '../../Offers/useStartMessage';
  ```

- [ ] **Step 2: Policz nakładkę i podłącz hook pisania**

W ciele komponentu `ReservationCard`, obok istniejącego `const blockedWarning = isCounterpartyBlocked(perspective, r);` dodaj:

```ts
  const hiddenNotice = offerHiddenNotice(perspective, r.status, r.offerHiddenBy);
  // Hook pisania wołany bezurunkowo (reguły hooków); modal otwiera się tylko z przycisku.
  // W /konto klient jest zalogowany, więc bramka logowania useStartMessage nigdy się nie otwiera.
  const message = useStartMessage(r.offerId);
```

- [ ] **Step 3: Wyrenderuj Alert pod istniejącym `blockedWarning`**

W JSX, zaraz po bloku `{blockedWarning && ( … )}` (wewnątrz `<div className={classes.body}>`) dodaj:

```tsx
        {hiddenNotice && (
          <Alert
            color="tomato"
            variant="light"
            icon={<EyeOff size={18} />}
            title={t(`account.reservations.offerHidden.${hiddenNotice.kind}.title` as never)}
          >
            <Stack gap="xs" align="flex-start">
              <Text fz="sm">
                {t(`account.reservations.offerHidden.${hiddenNotice.kind}.body` as never)}
              </Text>
              {hiddenNotice.showMessageButton && (
                <Button
                  size="xs"
                  variant="light"
                  color="forest"
                  radius="md"
                  leftSection={<Mail size={15} />}
                  onClick={message.open}
                >
                  {t('account.reservations.offerHidden.messageFarmer')}
                </Button>
              )}
            </Stack>
          </Alert>
        )}
```

- [ ] **Step 4: Wyrenderuj modal pisania obok mapy**

W JSX, zaraz po `<ReservationMapModal … />` (przed zamykającym `</>`) dodaj:

```tsx
    <MessageModal
      opened={message.opened}
      recipientName={r.farmName ?? ''}
      body={message.body}
      setBody={message.setBody}
      submitting={message.submitting}
      canSubmit={message.canSubmit}
      onClose={message.close}
      onSubmit={message.submit}
    />
```

- [ ] **Step 5: Weryfikacja**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Account/reservations/ReservationCard.tsx && npx vitest run`
Expected: tsc czysty; eslint czysty; wszystkie testy PASS.

- [ ] **Step 6: Weryfikacja ręczna (autor, w przeglądarce)**

Scenariusz dla autora:
1. Zaloguj klienta (`klient@prostozpola.local`), złóż rezerwację na ofercie testera (status pending/confirmed).
2. Jako rolnik (`tester@prostozpola.local`) kliknij „Ukryj" tę ofertę → u klienta na rezerwacji pojawia się żółto-czerwony Alert „Oferta ukryta przez rolnika" + przycisk „Napisz do rolnika" (otwiera modal pisania).
3. Przywróć ofertę; jako admin ukryj ją z panelu moderacji → u klienta Alert „Oferta ukryta przez administrację z powodu naruszenia regulaminu" BEZ przycisku.
4. Sprawdź, że na rezerwacjach nieaktywnych (odrzucona/anulowana/odebrana) oraz w widoku rolnika nakładka się nie pojawia.

Zaznacz Task 3 w ledgerze. Commit robi autor po przeglądzie.

---

## Self-Review (autor planu)

**Spec coverage:**
- Wykrywanie `offerHiddenBy` (admin > farmer > null, auto pomijane) → Task 1. ✅
- Tylko aktywne + tylko klient → Task 2 (`offerHiddenNotice`) + Task 3 (render warunkowy). ✅
- Wariant farmer z przyciskiem „Napisz do rolnika" (reużycie `MessageModal`/`useStartMessage`) → Task 3. ✅
- Wariant admin bez przycisku (komunikat o regulaminie) → Task 2/3. ✅
- Perspektywa rolnika pominięta → `offerHiddenNotice` zwraca null dla `farmer`. ✅
- i18n bez hardcodów, klucze pod `account.reservations.*` → Task 2. ✅
- Bez migracji bazy → kolumny istnieją. ✅

**Placeholder scan:** brak „TBD/TODO"; każdy krok ma konkretny kod i komendę. ✅

**Type consistency:** `deriveOfferHiddenBy(number|null, string|null)` i pole `offerHiddenBy: 'farmer'|'admin'|null` spójne między backendem (Task 1) a frontem (Task 2/3); `offerHiddenNotice` zwraca `{ kind, showMessageButton }` użyte 1:1 w Task 3. `MessageModal` props zgodne z jego definicją (`recipientName`, `body`, `setBody`, `submitting`, `canSubmit`, `onClose`, `onSubmit`). ✅
