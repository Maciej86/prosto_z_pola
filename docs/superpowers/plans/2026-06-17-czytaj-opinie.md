# „Czytaj opinie" — plan implementacji

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Przycisk „Czytaj opinie" w modalu profilu sprzedawcy otwiera modal z publiczną, stronicowaną listą opinii o tym sprzedawcy.

**Architecture:** Nowy publiczny endpoint `GET /api/public/offers/:id/reviews` ustala `seller_id` aktywnej oferty i reużywa istniejące `list_reviews_about`. Front dokłada cienki klient API + jeden modal (`ReviewsModal`) reużywający `ReviewCard`, `usePaginatedList`, `LoadMoreButton`. Modal opinii renderowany jest na wierzchu modala profilu (wyższy `zIndex`), pełna wysokość ekranu z przewijaną listą.

**Tech Stack:** Express + mysql2 (surowy SQL), TypeScript; React + Mantine + i18next; paginacja kursorowa.

**Konwencje repo (WAŻNE):**
- **Commity: autor robi ręcznie.** Kroki „Checkpoint" oznaczają „zmiany gotowe do review", NIE uruchamiaj `git commit`/`git push`.
- Weryfikacja = `tsc`/`eslint`/`build`; ręczny test w przeglądarce robi autor (front dev `:5175`, backend `:4000`).
- Warstwa zapytań DB w tym repo nie ma testów jednostkowych (brak harnessu DB) — świadomie nie dokładamy testu DB; bramką jakości jest `tsc --noEmit` (backend) i `tsc -b` + `eslint` (front).
- Funkcje strzałkowe; i18n bez hardcoded tekstów; logika w hookach.

**Frontend weryfikacja — z katalogu `frontend/`:** `npx tsc -b` typuje cały front (root `tsc --noEmit` NIE typuje src — to solucja z references).

---

### Task 1: Backend — zapytanie `list_reviews_for_offer`

**Files:**
- Create: `backend/src/query/offers/list_reviews_for_offer.ts`

- [ ] **Step 1: Utwórz zapytanie**

Plik `backend/src/query/offers/list_reviews_for_offer.ts`:

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { list_reviews_about } from '../reviews/list_reviews_about.js';
import type { ReviewRow } from '../reviews/review_select.js';
import type { Cursor, Page } from '../../lib/cursor.js';

interface SellerIdRow extends RowDataPacket {
  sellerId: number;
}

/**
 * Opinie o sprzedawcy danej AKTYWNEJ oferty (publiczny odczyt). Ustala seller_id
 * z oferty, po czym reużywa `list_reviews_about`. Zwraca `null`, gdy oferta nie
 * istnieje lub nie jest aktywna (trasa → 404).
 */
export const list_reviews_for_offer = async (
  offerId: number,
  cursor: Cursor | null = null,
  limit = 15,
): Promise<Page<ReviewRow> | null> => {
  const [rows] = await pool.execute<SellerIdRow[]>(
    `SELECT seller_id AS sellerId FROM offers WHERE id = :offerId AND status = 'active' LIMIT 1`,
    { offerId },
  );
  const sellerId = rows[0]?.sellerId;
  if (sellerId == null) return null;
  return list_reviews_about(sellerId, cursor, limit);
};
```

- [ ] **Step 2: Typecheck backendu**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów (exit 0, brak outputu).

- [ ] **Step 3: Checkpoint (zmiany gotowe — commit robi autor)**

```bash
git add backend/src/query/offers/list_reviews_for_offer.ts
```

---

### Task 2: Backend — publiczna trasa `GET /offers/:id/reviews`

**Files:**
- Modify: `backend/src/routes/public_api.ts`

- [ ] **Step 1: Dodaj import zapytania**

W `backend/src/routes/public_api.ts`, do bloku importów (obok `get_public_offer`), dodaj:

```ts
import { list_reviews_for_offer } from '../query/offers/list_reviews_for_offer.js';
```

- [ ] **Step 2: Dodaj trasę**

Bezpośrednio PO trasie `publicApi.get('/offers/:id', …)` (przed `'/categories'`), wstaw:

```ts
/** GET /api/public/offers/:id/reviews — opinie o sprzedawcy oferty (publiczny odczyt, stronicowane). */
publicApi.get('/offers/:id/reviews', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.offer.notFound'));
    const cursor = decodeCursor(typeof req.query.cursor === 'string' ? req.query.cursor : '');
    const limit = Number(req.query.limit) || 15;
    const page = await list_reviews_for_offer(id, cursor, limit);
    if (!page) return res.status(404).json(fail('api.offer.notFound'));
    res.json(ok('', page));
  } catch (error) {
    logger.error('Błąd /public/offers/:id/reviews', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

(`ok`, `fail`, `decodeCursor`, `logger` są już zaimportowane w tym pliku.)

- [ ] **Step 3: Typecheck backendu**

Run: `cd backend && npx tsc --noEmit`
Expected: brak błędów.

- [ ] **Step 4: Ręczny sanity-check trasy (opcjonalnie, autor)**

Run (przy działającym backendzie `:4000`, podstaw realny `:id` aktywnej oferty):
`curl -s "http://localhost:4000/api/public/offers/1/reviews" | head`
Expected: JSON koperta `{ "data": { "items": [...], "nextCursor": ... } }` (lub pusta lista). Zły id → 404.

- [ ] **Step 5: Checkpoint**

```bash
git add backend/src/routes/public_api.ts
```

---

### Task 3: Frontend — klient API `getPublicOfferReviews`

**Files:**
- Modify: `frontend/src/api/offers.ts`

- [ ] **Step 1: Dodaj `Review` do importu typów**

W `frontend/src/api/offers.ts`, w imporcie z `'../types/models'`, dodaj `Review` do listy (obok `Page`):

```ts
import type {
  Category,
  Unit,
  OfferListItem,
  OfferInput,
  OfferDetail,
  PublicOffer,
  PublicOfferDetail,
  Page,
  Review,
} from '../types/models';
```

- [ ] **Step 2: Dodaj funkcję klienta**

Pod `getPublicOffer` (przed `getPublicCategories`) dodaj:

```ts
/** Opinie o sprzedawcy danej oferty (publiczny odczyt, paginacja kursorowa). */
export const getPublicOfferReviews = (offerId: number, cursor?: string) =>
  apiGet<Page<Review>>(
    `/api/public/offers/${offerId}/reviews${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`,
  );
```

- [ ] **Step 3: Typecheck + lint**

Run: `cd frontend && npx tsc -b && npx eslint src/api/offers.ts`
Expected: brak błędów.

- [ ] **Step 4: Checkpoint**

```bash
git add frontend/src/api/offers.ts
```

---

### Task 4: Frontend — klucze i18n `offer.reviews`

**Files:**
- Modify: `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: Dodaj klucze pod modułem `offer`**

W `frontend/src/core/locale/locale.ts` znajdź koniec bloku `seller` w module `offer`:

```ts
      noReviews: "Brak opinii",
    },
  },
```

Zamień na (dokładając `reviews` jako rodzeństwo `seller`, wewnątrz `offer`):

```ts
      noReviews: "Brak opinii",
    },
    reviews: {
      title: "Opinie o {{name}}",
      empty: "Brak opinii",
    },
  },
```

- [ ] **Step 2: Typecheck (typowane i18n — sprawdza istnienie kluczy)**

Run: `cd frontend && npx tsc -b`
Expected: brak błędów.

- [ ] **Step 3: Checkpoint**

```bash
git add frontend/src/core/locale/locale.ts
```

---

### Task 5: Frontend — komponent `ReviewsModal`

**Files:**
- Create: `frontend/src/pages/Offers/detail/ReviewsModal.tsx`

Reuse: `ReviewCard` (`../../Account/reviews/ReviewCard`), `usePaginatedList` (`../../../hooks/usePaginatedList`), `LoadMoreButton` (`../../../components/LoadMoreButton`), `getPublicOfferReviews` (Task 3), klucz `browse.loadMore` (istnieje).

Styl nagłówka (gradient + miodowy tytuł) i krzyżyk — inline przez `styles`, jak w `ReserveModal.tsx`. Layout pełnej wysokości: `content` = kolumna flex z `maxHeight: '90dvh'`, nagłówek `flexShrink:0`, `body` przewijane (`overflowY:auto; flex:1`).

- [ ] **Step 1: Utwórz komponent**

Plik `frontend/src/pages/Offers/detail/ReviewsModal.tsx`:

```tsx
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Center, Loader, Modal, Stack, Text } from '@mantine/core';
import { usePaginatedList } from '../../../hooks/usePaginatedList';
import { getPublicOfferReviews } from '../../../api/offers';
import { ReviewCard } from '../../Account/reviews/ReviewCard';
import { LoadMoreButton } from '../../../components/LoadMoreButton';
import type { Review } from '../../../types/models';

/**
 * Lista opinii — w osobnym komponencie, montowanym dopiero gdy modal otwarty
 * (`{opened && <ReviewsModalBody/>}`), żeby `usePaginatedList` pobierał pierwszą
 * stronę dopiero po kliknięciu „Czytaj opinie", a nie przy każdym otwarciu oferty.
 */
const ReviewsModalBody = ({ offerId }: { offerId: number }) => {
  const { t } = useTranslation();
  const fetchPage = useCallback(
    (cursor?: string) => getPublicOfferReviews(offerId, cursor),
    [offerId],
  );
  const list = usePaginatedList<Review>(fetchPage);

  if (list.loading) {
    return (
      <Center py="xl">
        <Loader color="forest" />
      </Center>
    );
  }
  if (list.items.length === 0) {
    return (
      <Text c="dimmed" ta="center" py="xl">
        {t('offer.reviews.empty')}
      </Text>
    );
  }
  return (
    <Stack gap="sm">
      {list.items.map((r) => (
        <ReviewCard key={r.id} review={r} perspective="aboutMe" />
      ))}
      <LoadMoreButton
        hasMore={list.hasMore}
        loading={list.loadingMore}
        onClick={list.loadMore}
        label={t('browse.loadMore')}
      />
    </Stack>
  );
};

/** Modal z opiniami o sprzedawcy — na wierzchu profilu (zIndex), pełna wysokość ekranu. */
export const ReviewsModal = ({
  offerId,
  sellerName,
  opened,
  onClose,
}: {
  offerId: number;
  sellerName: string;
  opened: boolean;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t('offer.reviews.title', { name: sellerName })}
      centered
      size={560}
      radius={24}
      zIndex={300}
      overlayProps={{ blur: 3, backgroundOpacity: 0.5, color: '#20271f' }}
      styles={{
        content: {
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '90dvh',
          overflow: 'hidden',
        },
        header: {
          flexShrink: 0,
          background:
            'radial-gradient(420px 200px at 86% -30%, rgba(224,162,25,0.32), transparent 70%), ' +
            'radial-gradient(360px 220px at 12% 120%, rgba(111,140,90,0.4), transparent 70%), ' +
            '#21402c',
          padding: '18px 22px',
        },
        title: {
          fontFamily: "'Fraunces', Georgia, serif",
          fontWeight: 600,
          fontSize: '1.25rem',
          color: '#e0a219',
        },
        close: { color: '#fbf8f0' },
        body: { flex: 1, overflowY: 'auto', padding: 'var(--mantine-spacing-md)' },
      }}
    >
      {opened && <ReviewsModalBody offerId={offerId} />}
    </Modal>
  );
};
```

- [ ] **Step 2: Typecheck + lint**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Offers/detail/ReviewsModal.tsx`
Expected: brak błędów.

- [ ] **Step 3: Checkpoint**

```bash
git add frontend/src/pages/Offers/detail/ReviewsModal.tsx
```

---

### Task 6: Frontend — podpięcie przycisku i modala

**Files:**
- Modify: `frontend/src/pages/Offers/detail/SellerProfileModal.tsx`
- Modify: `frontend/src/pages/Offers/OfferPage.tsx`

- [ ] **Step 1: `SellerProfileModal` — nowy prop `onReadReviews`**

W sygnaturze propsów `SellerProfileModal` dodaj `onReadReviews`:

```tsx
export const SellerProfileModal = ({
  seller,
  opened,
  onClose,
  onReadReviews,
}: {
  seller: OfferSeller;
  opened: boolean;
  onClose: () => void;
  onReadReviews: () => void;
}) => {
```

- [ ] **Step 2: `SellerProfileModal` — podłącz przycisk**

Znajdź przycisk „Czytaj opinie" i dodaj `onClick={onReadReviews}`:

```tsx
              <Button
                variant="light"
                color="forest"
                radius="md"
                leftSection={<MessageSquareText size={16} />}
                onClick={onReadReviews}
              >
                {t('offer.seller.readReviews')}
              </Button>
```

- [ ] **Step 3: `OfferPage` — import + stan + render modala**

W `frontend/src/pages/Offers/OfferPage.tsx` dodaj import (obok `SellerProfileModal`):

```tsx
import { ReviewsModal } from './detail/ReviewsModal';
```

Dodaj stan obok `profileOpen`:

```tsx
  const [profileOpen, setProfileOpen] = useState(false);
  const [reviewsOpen, setReviewsOpen] = useState(false);
```

Przekaż `onReadReviews` do `SellerProfileModal` i dorenderuj `ReviewsModal` zaraz po nim:

```tsx
      <SellerProfileModal
        seller={offer.seller}
        opened={profileOpen}
        onClose={() => setProfileOpen(false)}
        onReadReviews={() => setReviewsOpen(true)}
      />

      <ReviewsModal
        offerId={offer.id}
        sellerName={offer.seller.farmName ?? offer.seller.displayName}
        opened={reviewsOpen}
        onClose={() => setReviewsOpen(false)}
      />
```

- [ ] **Step 4: Typecheck + lint**

Run: `cd frontend && npx tsc -b && npx eslint src/pages/Offers/detail/SellerProfileModal.tsx src/pages/Offers/OfferPage.tsx`
Expected: brak błędów.

- [ ] **Step 5: Ręczny test w przeglądarce (autor)**

Na `/oferta/:id` (oferta sprzedawcy z opiniami): „Zobacz profil" → „Czytaj opinie" → modal opinii na wierzchu, lista przewija się wewnątrz, „Pokaż więcej" dociąga; zamknięcie opinii wraca do profilu. Sprzedawca bez opinii → „Brak opinii". Na telefonie: wysokość = ekran, przewijanie wewnątrz.

- [ ] **Step 6: Checkpoint (całość gotowa do commita przez autora)**

```bash
git add frontend/src/pages/Offers/detail/SellerProfileModal.tsx frontend/src/pages/Offers/OfferPage.tsx
```

---

## Self-review (autor planu)

- **Pokrycie specu:** publiczny endpoint (Task 1–2) ✓; klient API (Task 3) ✓; i18n (Task 4) ✓; `ReviewsModal` z reużyciem `ReviewCard`/`usePaginatedList`/`LoadMoreButton`, leniwe ładowanie, pełna wysokość + przewijanie (Task 5) ✓; prop `onReadReviews` + stos modali w `OfferPage` (Task 6) ✓; v1 bez filtra ✓.
- **Spójność typów:** `list_reviews_for_offer` → `Page<ReviewRow> | null`; trasa zwraca `Page<ReviewRow>`; front `Page<Review>` (kształt zgodny — `ReviewRow`↔`Review`). `getPublicOfferReviews(offerId, cursor?)` używane w `ReviewsModalBody`. Nazwa propa `onReadReviews` spójna między Task 6 Step 1/2/3.
- **Brak placeholderów:** każdy krok ma realny kod i komendę.
- **Odstępstwo od TDD:** świadome — warstwa zapytań DB w repo nie ma testów (brak harnessu DB); bramką jest `tsc`/`eslint` + ręczny test (zgodnie z konwencją repo i pamięcią projektu).
