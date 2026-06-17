# Strona pojedynczej oferty — plan implementacji

> **Dla wykonawcy:** WYMAGANY SUB-SKILL: `superpowers:subagent-driven-development`
> (zalecane) lub `superpowers:executing-plans`. Kroki używają checkboxów (`- [ ]`).

**Cel:** Publiczna strona `/oferta/:id` (szczegóły oferty + modal profilu
sprzedawcy) z szablonu `theme/oferta.html`, na Mantine, z reużyciem
`ReserveModal`/`useReserve`/`ThumbsScore`.

**Architektura:** Nowy publiczny endpoint `GET /api/public/offers/:id` zwraca
ofertę (nadzbiór `PublicOffer`) + zagnieżdżony blok `seller`. Front: hook
`useOffer(id)` + widok złożony z małych komponentów prezentacyjnych; rezerwacja
przez istniejący `ReserveModal`; mapa read-only współdzielona.

**Tech stack:** Express + mysql2 (backend); React + Mantine + react-leaflet +
TypeScript (front; weryfikacja `tsc -b`/`eslint`/`build` — brak runnera testów
frontu). Spec: `docs/superpowers/specs/2026-06-16-strona-oferty-design.md`.

> **GIT — WAŻNE (CLAUDE.md):** **NIE commituj.** W miejscu kroku „Commit"
> wykonuj WERYFIKACJĘ (tsc/eslint/build/smoke). Commit robi autor ręcznie.

> **Konwencje (CLAUDE.md):** funkcje strzałkowe; logika w hookach, komponent =
> prezentacja; i18n bez tekstów na sztywno (klucze w `core/locale/locale.ts`,
> klucz główny modułu `offer.*`); backend ESM (import z `.js`).

---

## Struktura plików

**Backend (tworzone):** `src/query/offers/get_public_offer.ts`.
**Backend (modyfikowane):** `src/routes/public_api.ts` (+ trasa `/offers/:id`).

**Frontend (tworzone):**
- `src/components/LocationMap/LocationMap.tsx` + `index.ts` (przeniesienie z
  `ReservationMap`).
- `src/pages/Offers/useOffer.ts`
- `src/pages/Offers/detail/reputation.ts`
- `src/pages/Offers/detail/OfferGallery.tsx`
- `src/pages/Offers/detail/OfferPricing.tsx`
- `src/pages/Offers/detail/OfferPickup.tsx`
- `src/pages/Offers/detail/OfferDescription.tsx`
- `src/pages/Offers/detail/OfferLocation.tsx`
- `src/pages/Offers/detail/SellerCard.tsx`
- `src/pages/Offers/detail/SellerProfileModal.tsx`
- `src/pages/Offers/detail/OfferDetail.module.css`

**Frontend (modyfikowane):** `src/types/models.ts`, `src/api/offers.ts`,
`src/pages/Offers/OfferPage.tsx` (rewrite), `src/core/locale/locale.ts`,
importery `ReservationMap` (`ReservationCard.tsx`, `ReservationMapModal.tsx`),
`src/pages/Account/reservations/ReservationMap.tsx` (usuwany po przeniesieniu).

---

## FAZA A — Backend

### Task 1: Zapytanie `get_public_offer`

**Files:** Create `backend/src/query/offers/get_public_offer.ts`

- [ ] **Step 1: Utwórz plik z zapytaniem**

```ts
import type { RowDataPacket } from 'mysql2';
import { pool } from '../../db/pool.js';
import { fetch_photos_by_offer } from './fetch_photos.js';
import type { UnitForms } from '../../lib/units-pl.js';

/** Sprzedawca w szczegółach oferty (karta „O sprzedawcy" + modal profilu). */
export interface OfferSeller {
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  thumbsUp: number;
  thumbsDown: number;
  locAddress: string | null;
  memberSince: number; // rok z users.created_at
  activeOffers: number;
}

/** Pełne szczegóły PUBLICZNEJ oferty — nadzbiór PublicOffer + dodatki + sprzedawca. */
export interface PublicOfferDetailRow {
  id: number;
  title: string;
  description: string | null;
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  unitForms: UnitForms;
  pickupCrate: boolean;
  priceCrate: number | null;
  pickupSelfHarvest: boolean;
  priceSelfHarvest: number | null;
  farmName: string | null;
  publishedAt: string | null;
  photos: string[];
  address: string | null;
  directions: string | null;
  lat: number | null;
  lng: number | null;
  minPurchase: number | null;
  quantityAvailable: number | null;
  packageAmount: number | null;
  seller: OfferSeller;
}

interface DbRow extends RowDataPacket {
  id: number;
  title: string;
  description: string | null;
  categoryName: string;
  categoryIcon: string | null;
  unitName: string;
  unitSlug: string;
  unitNameOne: string;
  unitNameFew: string;
  unitNameMany: string;
  pickup_crate: number;
  price_crate: string | null;
  pickup_self_harvest: number;
  price_self_harvest: string | null;
  farmName: string | null;
  published_at: string | null;
  address: string | null;
  directions: string | null;
  lat: string | null;
  lng: string | null;
  minPurchase: string | null;
  quantityAvailable: string | null;
  packageAmount: string | null;
  sellerId: number;
  sellerDisplayName: string;
  sellerFarmName: string | null;
  sellerAvatarUrl: string | null;
  sellerBio: string | null;
  sellerThumbsUp: number;
  sellerThumbsDown: number;
  sellerLocAddress: string | null;
  sellerCreatedAt: string | Date;
  sellerActiveOffers: number;
}

const num = (v: string | null): number | null => (v === null ? null : Number(v));

/**
 * Jedna aktywna oferta do publicznego widoku szczegółów + blok sprzedawcy. Zwraca `null`
 * gdy brak/nieaktywna (route → 404). DECIMAL z mysql2 wraca stringiem → Number(). Zdjęcia
 * dociągamy jednym IN (reużycie `fetch_photos_by_offer`).
 */
export const get_public_offer = async (id: number): Promise<PublicOfferDetailRow | null> => {
  const [rows] = await pool.execute<DbRow[]>(
    `SELECT o.id, o.title, o.description,
            c.name AS categoryName, c.icon AS categoryIcon,
            u.name AS unitName, u.slug AS unitSlug,
            u.name_one AS unitNameOne, u.name_few AS unitNameFew, u.name_many AS unitNameMany,
            o.pickup_crate, o.price_crate, o.pickup_self_harvest, o.price_self_harvest,
            COALESCE(NULLIF(s.farm_name, ''), s.display_name) AS farmName,
            o.published_at,
            o.address, o.directions, o.lat, o.lng,
            o.min_purchase AS minPurchase, o.quantity_available AS quantityAvailable,
            o.package_amount AS packageAmount,
            s.id AS sellerId, s.display_name AS sellerDisplayName, s.farm_name AS sellerFarmName,
            s.avatar_url AS sellerAvatarUrl, s.bio AS sellerBio,
            s.thumbs_up AS sellerThumbsUp, s.thumbs_down AS sellerThumbsDown,
            s.loc_address AS sellerLocAddress, s.created_at AS sellerCreatedAt,
            (SELECT COUNT(*) FROM offers WHERE seller_id = s.id AND status = 'active') AS sellerActiveOffers
       FROM offers o
       JOIN categories c ON c.id = o.category_id
       JOIN units u      ON u.id = o.unit_id
       JOIN users s      ON s.id = o.seller_id
      WHERE o.id = :id AND o.status = 'active'
      LIMIT 1`,
    { id },
  );

  const r = rows[0];
  if (!r) return null;

  const photosByOffer = await fetch_photos_by_offer([r.id]);

  return {
    id: r.id,
    title: r.title,
    description: r.description,
    categoryName: r.categoryName,
    categoryIcon: r.categoryIcon,
    unitName: r.unitName,
    unitSlug: r.unitSlug,
    unitForms: { one: r.unitNameOne, few: r.unitNameFew, many: r.unitNameMany },
    pickupCrate: r.pickup_crate === 1,
    priceCrate: num(r.price_crate),
    pickupSelfHarvest: r.pickup_self_harvest === 1,
    priceSelfHarvest: num(r.price_self_harvest),
    farmName: r.farmName,
    publishedAt: r.published_at,
    photos: photosByOffer.get(r.id) ?? [],
    address: r.address,
    directions: r.directions,
    lat: num(r.lat),
    lng: num(r.lng),
    minPurchase: num(r.minPurchase),
    quantityAvailable: num(r.quantityAvailable),
    packageAmount: num(r.packageAmount),
    seller: {
      displayName: r.sellerDisplayName,
      farmName: r.sellerFarmName,
      avatarUrl: r.sellerAvatarUrl,
      bio: r.sellerBio,
      thumbsUp: Number(r.sellerThumbsUp),
      thumbsDown: Number(r.sellerThumbsDown),
      locAddress: r.sellerLocAddress,
      memberSince: new Date(r.sellerCreatedAt).getFullYear(),
      activeOffers: Number(r.sellerActiveOffers),
    },
  };
};
```

- [ ] **Step 2: Weryfikacja**

Run (z `backend/`): `npx tsc --noEmit`
Expected: błąd tylko w `public_api.ts` jeśli już importuje (jeszcze nie) — tu
powinno być czysto (plik niezaimportowany). Jeśli błąd o `units-pl`/`fetch_photos`
ścieżce — sprawdź, że istnieją (`src/lib/units-pl.ts`, `src/query/offers/fetch_photos.ts`).

---

### Task 2: Trasa `GET /api/public/offers/:id`

**Files:** Modify `backend/src/routes/public_api.ts`

- [ ] **Step 1: Dodaj import**

W bloku importów `public_api.ts` dodaj:

```ts
import { get_public_offer } from '../query/offers/get_public_offer.js';
```

- [ ] **Step 2: Dodaj trasę (po `GET /offers`, przed `/categories`)**

```ts
/** GET /api/public/offers/:id — szczegóły jednej aktywnej oferty + sprzedawca. */
publicApi.get('/offers/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).json(fail('api.offer.notFound'));
    const offer = await get_public_offer(id);
    if (!offer) return res.status(404).json(fail('api.offer.notFound'));
    res.json(ok('', offer));
  } catch (error) {
    logger.error('Błąd /public/offers/:id', { error });
    res.status(500).json(fail('api.server.error'));
  }
});
```

> Trasy `/offers` (lista) i `/offers/:id` (szczegóły) nie kolidują (różne ścieżki).

- [ ] **Step 3: Weryfikacja + smoke-test**

Run (z `backend/`): `npx tsc --noEmit && npm test`
Expected: zero błędów typów; istniejące testy zielone.

Uruchom `npm run dev` i sprawdź (drugi terminal — podstaw realne id aktywnej oferty):

```bash
curl -s "http://localhost:4000/api/public/offers/1" | head -c 500
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:4000/api/public/offers/999999"
curl -s -o /dev/null -w "%{http_code}\n" "http://localhost:4000/api/public/offers/abc"
```

Expected: pierwsze → `{"message":"","error":false,"data":{...,"seller":{...}}}`;
dwa kolejne → `404`. (NIE commituj.)

---

## FAZA B — Frontend: dane i reużycia

### Task 3: Typy + API `getPublicOffer`

**Files:** Modify `frontend/src/types/models.ts`, `frontend/src/api/offers.ts`

- [ ] **Step 1: Dodaj typy w `models.ts` (po `PublicOffer`)**

```ts
/** Sprzedawca w szczegółach oferty (karta + modal profilu). */
export interface OfferSeller {
  displayName: string;
  farmName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  thumbsUp: number;
  thumbsDown: number;
  locAddress: string | null;
  memberSince: number;
  activeOffers: number;
}

/** Szczegóły publicznej oferty — nadzbiór PublicOffer (działa z useReserve.open). */
export interface PublicOfferDetail extends PublicOffer {
  address: string | null;
  directions: string | null;
  lat: number | null;
  lng: number | null;
  minPurchase: number | null;
  quantityAvailable: number | null;
  packageAmount: number | null;
  seller: OfferSeller;
}
```

- [ ] **Step 2: Dodaj funkcję API w `api/offers.ts`**

W imporcie typów dodaj `PublicOfferDetail`, a obok `getPublicOffers`:

```ts
/** Szczegóły pojedynczej publicznej oferty (strona /oferta/:id). */
export const getPublicOffer = (id: number) =>
  apiGet<PublicOfferDetail>(`/api/public/offers/${id}`);
```

- [ ] **Step 3: Weryfikacja**

Run (z `frontend/`): `npx tsc -b`
Expected: zero błędów (nowy typ/funkcja samodzielne).

---

### Task 4: Przeniesienie mapy do `components/LocationMap`

**Files:** Create `frontend/src/components/LocationMap/LocationMap.tsx`,
`index.ts`; Delete `frontend/src/pages/Account/reservations/ReservationMap.tsx`;
Modify `ReservationCard.tsx`, `ReservationMapModal.tsx`

- [ ] **Step 1: Przenieś plik i przemianuj komponent**

```bash
mkdir -p src/components/LocationMap
git mv src/pages/Account/reservations/ReservationMap.tsx src/components/LocationMap/LocationMap.tsx
```

W `src/components/LocationMap/LocationMap.tsx` zmień nazwę eksportu
`ReservationMap` → `LocationMap` (sam komponent bez zmian logiki):

```ts
export const LocationMap = ({ lat, lng }: { lat: number; lng: number }) => (
```

(reszta pliku — importy leaflet, `icon`, `InvalidateOnMount`, `MapContainer` —
bez zmian).

- [ ] **Step 2: Barrel**

Utwórz `src/components/LocationMap/index.ts`:

```ts
export * from './LocationMap';
```

- [ ] **Step 3: Zaktualizuj importery**

W `src/pages/Account/reservations/ReservationCard.tsx` i
`src/pages/Account/reservations/ReservationMapModal.tsx`:
- zmień import z `'./ReservationMap'` na `'../../../components/LocationMap'`,
- zmień użycie `<ReservationMap ... />` → `<LocationMap ... />` oraz nazwę w
  imporcie (`ReservationMap` → `LocationMap`).

Sprawdź: `grep -rn "ReservationMap" src` → brak trafień.

- [ ] **Step 4: Weryfikacja**

Run (z `frontend/`): `npx tsc -b && npx eslint src`
Expected: czysto.

---

### Task 5: i18n — klucz główny `offer.*`

**Files:** Modify `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: Dodaj blok `offer` (obok innych kluczy głównych, np. po `browse`)**

```ts
  offer: {
    loading: "Ładowanie oferty…",
    notFound: "Nie znaleziono takiej oferty.",
    backToCatalog: "Wróć do ofert",
    by: "Gospodarstwo",
    reserve: "Zarezerwuj odbiór",
    sections: {
      about: "O tej ofercie",
      where: "Gdzie odebrać",
      seller: "O sprzedawcy",
    },
    facts: {
      minPurchase: "Min. zakup",
      available: "Dostępność",
      package: "Opakowanie",
    },
    route: "Wyznacz trasę",
    seller: {
      verified: "Sprzedawca",
      activeOffers: "Aktywnych ofert: {{count}}",
      message: "Napisz wiadomość",
      messageSoon: "Wiadomości — wkrótce",
      viewProfile: "Zobacz profil",
      farm: "O gospodarstwie",
      address: "Adres gospodarstwa",
      reputation: "Reputacja",
      reviews: "Opinii: {{count}}",
      noReviews: "Brak opinii",
      memberSince: "Sprzedawca od {{year}}",
    },
  },
```

- [ ] **Step 2: Dodaj klucz błędu API (w istniejącym bloku `api`)**

W bloku `api` (top-level) dodaj pod-klucz:

```ts
    offer: { notFound: "Nie znaleziono oferty." },
```

- [ ] **Step 3: Weryfikacja**

Run (z `frontend/`): `npx tsc -b`
Expected: czysto (sam słownik). Jeśli `tsc` zgłasza duplikat klucza `offer`/`api`
— scal z istniejącym blokiem zamiast dodawać drugi.

---

### Task 6: Hook `useOffer` + util `reputation`

**Files:** Create `frontend/src/pages/Offers/useOffer.ts`,
`frontend/src/pages/Offers/detail/reputation.ts`

- [ ] **Step 1: Util procentu reputacji**

Utwórz `src/pages/Offers/detail/reputation.ts`:

```ts
/** Procent pozytywnych opinii; null gdy brak jakichkolwiek (0/0). */
export const reputationPercent = (up: number, down: number): number | null =>
  up + down === 0 ? null : Math.round((up / (up + down)) * 100);
```

- [ ] **Step 2: Hook pobierania oferty**

Utwórz `src/pages/Offers/useOffer.ts`:

```ts
import { useEffect, useState } from 'react';
import { notifications } from '@mantine/notifications';
import { useTranslation } from 'react-i18next';
import { getPublicOffer } from '../../api/offers';
import { ApiError } from '../../api/client';
import type { PublicOfferDetail } from '../../types/models';

// Logika strony oferty: pobranie szczegółów; 404 → notFound (własny ekran), inny błąd → toast.
export const useOffer = (id: number) => {
  const { t } = useTranslation();
  const [offer, setOffer] = useState<PublicOfferDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    void (async () => {
      try {
        const data = await getPublicOffer(id);
        if (!cancelled) setOffer(data);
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

  return { offer, loading, notFound };
};
```

- [ ] **Step 3: Weryfikacja**

Run (z `frontend/`): `npx tsc -b && npx eslint src/pages/Offers/useOffer.ts src/pages/Offers/detail/reputation.ts`
Expected: czysto.

---

## FAZA C — Frontend: komponenty widoku

### Task 7: Galeria, cennik, sposób odbioru

**Files:** Create `OfferGallery.tsx`, `OfferPricing.tsx`, `OfferPickup.tsx`,
`OfferDetail.module.css` (w `src/pages/Offers/detail/`)

- [ ] **Step 1: CSS modułu (galeria + mapa)**

Utwórz `src/pages/Offers/detail/OfferDetail.module.css`:

```css
.galleryMain {
  aspect-ratio: 4 / 3;
  border-radius: 18px;
  overflow: hidden;
  background: #ece4d2;
  display: flex;
  align-items: center;
  justify-content: center;
}
.galleryMain img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.galleryEmpty {
  font-size: 3rem;
}
.thumbs {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
.thumb {
  width: 64px;
  height: 64px;
  border-radius: 12px;
  overflow: hidden;
  border: 2px solid transparent;
  background: #ece4d2;
  cursor: pointer;
  padding: 0;
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.thumbActive {
  border-color: #21402c;
}
.mapBox {
  height: 220px;
  border-radius: 16px;
  overflow: hidden;
}
```

- [ ] **Step 2: `OfferGallery.tsx`**

```tsx
import { useState } from 'react';
import { assetUrl } from '../../../api/uploads';
import classes from './OfferDetail.module.css';

/** Galeria zdjęć oferty: duże zdjęcie + miniatury. Fallback (ikona kategorii) gdy brak zdjęć. */
export const OfferGallery = ({
  photos,
  fallbackIcon,
}: {
  photos: string[];
  fallbackIcon: string | null;
}) => {
  const [active, setActive] = useState(0);
  const current = active < photos.length ? active : 0;

  if (photos.length === 0) {
    return (
      <div className={classes.galleryMain}>
        <span className={classes.galleryEmpty}>{fallbackIcon ?? '🧺'}</span>
      </div>
    );
  }

  return (
    <div>
      <div className={classes.galleryMain}>
        <img src={assetUrl(photos[current])} alt="" />
      </div>
      {photos.length > 1 && (
        <div className={classes.thumbs}>
          {photos.map((p, i) => (
            <button
              key={p}
              type="button"
              className={`${classes.thumb} ${i === current ? classes.thumbActive : ''}`}
              onClick={() => setActive(i)}
              aria-label={`Zdjęcie ${i + 1}`}
            >
              <img src={assetUrl(p)} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
```

- [ ] **Step 3: `OfferPricing.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Group, Stack, Text } from '@mantine/core';
import { ICON_CRATE, ICON_SELF } from '../../../components/pickupIcons';
import type { PublicOfferDetail } from '../../../types/models';

const fmt = (v: number | null): string | null =>
  v == null || v <= 0 ? null : v.toFixed(2).replace('.', ',');

/** Cennik: tylko dostępne warianty odbioru; brak ceny → „cena u rolnika". */
export const OfferPricing = ({ offer }: { offer: PublicOfferDetail }) => {
  const { t } = useTranslation();
  const crate = offer.pickupCrate ? fmt(offer.priceCrate) : null;
  const self = offer.pickupSelfHarvest ? fmt(offer.priceSelfHarvest) : null;

  const rows = [
    crate && { icon: ICON_CRATE, label: t('browse.card.pickupCrate'), value: crate },
    self && { icon: ICON_SELF, label: t('browse.card.pickupSelfHarvest'), value: self },
  ].filter(Boolean) as { icon: string; label: string; value: string }[];

  if (rows.length === 0) {
    return <Text c="dimmed">{t('browse.card.noPrice')}</Text>;
  }

  return (
    <Stack gap="xs">
      {rows.map((r) => (
        <Group key={r.label} justify="space-between" wrap="nowrap">
          <Text>
            {r.icon} {r.label}
          </Text>
          <Text fw={700}>
            {r.value} zł <Text span c="dimmed" fz="sm">{offer.unitName}</Text>
          </Text>
        </Group>
      ))}
    </Stack>
  );
};
```

- [ ] **Step 4: `OfferPickup.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Button, Stack } from '@mantine/core';
import { OfferPricing } from './OfferPricing';
import type { PublicOfferDetail } from '../../../types/models';

/** Sekcja ceny + odbioru + CTA „Zarezerwuj odbiór" (otwiera ReserveModal w rodzicu). */
export const OfferPickup = ({
  offer,
  onReserve,
}: {
  offer: PublicOfferDetail;
  onReserve: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <Stack gap="md">
      <OfferPricing offer={offer} />
      <Button color="tomato" radius="xl" size="md" onClick={onReserve}>
        {t('offer.reserve')} →
      </Button>
    </Stack>
  );
};
```

- [ ] **Step 5: Weryfikacja**

Run (z `frontend/`): `npx tsc -b && npx eslint src/pages/Offers/detail`
Expected: czysto.

---

### Task 8: Opis, lokalizacja, karta sprzedawcy

**Files:** Create `OfferDescription.tsx`, `OfferLocation.tsx`, `SellerCard.tsx`
(w `src/pages/Offers/detail/`)

- [ ] **Step 1: `OfferDescription.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Card, List, Stack, Text, Title } from '@mantine/core';
import type { PublicOfferDetail } from '../../../types/models';

const nz = (s: string | null): boolean => !!s && s.replace(/<[^>]*>/g, '').trim().length > 0;

/** Opis oferty + lista faktów z dostępnych pól. Cała sekcja znika, gdy nie ma czego pokazać. */
export const OfferDescription = ({ offer }: { offer: PublicOfferDetail }) => {
  const { t } = useTranslation();

  const facts = [
    offer.minPurchase != null && {
      label: t('offer.facts.minPurchase'),
      value: `${offer.minPurchase} ${offer.unitName}`,
    },
    offer.quantityAvailable != null && {
      label: t('offer.facts.available'),
      value: `${offer.quantityAvailable} ${offer.unitName}`,
    },
    offer.packageAmount != null && {
      label: t('offer.facts.package'),
      value: `${offer.packageAmount} ${offer.unitName}`,
    },
  ].filter(Boolean) as { label: string; value: string }[];

  if (!nz(offer.description) && facts.length === 0) return null;

  return (
    <Card withBorder radius="lg" padding="lg">
      <Stack gap="sm">
        <Title order={3} fz="h4">
          {t('offer.sections.about')}
        </Title>
        {nz(offer.description) && (
          <Text dangerouslySetInnerHTML={{ __html: offer.description as string }} />
        )}
        {facts.length > 0 && (
          <List spacing="xs" listStyleType="none" withPadding={false}>
            {facts.map((f) => (
              <List.Item key={f.label}>
                <Text span c="dimmed">{f.label}: </Text>
                <Text span fw={600}>{f.value}</Text>
              </List.Item>
            ))}
          </List>
        )}
      </Stack>
    </Card>
  );
};
```

> Uwaga: `offer.description` to sanityzowany HTML (jak w panelu rolnika) — render
> przez `dangerouslySetInnerHTML` jest zgodny z istniejącym podejściem; treść jest
> sanityzowana przy zapisie po stronie backendu.

- [ ] **Step 2: `OfferLocation.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Button, Card, Stack, Text, Title } from '@mantine/core';
import { Navigation } from 'lucide-react';
import { LocationMap } from '../../../components/LocationMap';
import classes from './OfferDetail.module.css';
import type { PublicOfferDetail } from '../../../types/models';

/** „Gdzie odebrać": mapa (gdy są współrzędne) + adres odbioru + link nawigacji. */
export const OfferLocation = ({ offer }: { offer: PublicOfferDetail }) => {
  const { t } = useTranslation();
  const hasPoint = offer.lat != null && offer.lng != null;

  if (!hasPoint && !offer.address) return null;

  return (
    <Card withBorder radius="lg" padding="lg">
      <Stack gap="sm">
        <Title order={3} fz="h4">
          {t('offer.sections.where')}
        </Title>
        {hasPoint && (
          <div className={classes.mapBox}>
            <LocationMap lat={offer.lat as number} lng={offer.lng as number} />
          </div>
        )}
        {offer.address && (
          <Text>
            <Text span fw={600}>{offer.address}</Text>
            {offer.directions && (
              <>
                <br />
                <Text span c="dimmed" fz="sm">{offer.directions}</Text>
              </>
            )}
          </Text>
        )}
        {hasPoint && (
          <Button
            component="a"
            href={`https://www.google.com/maps/dir/?api=1&destination=${offer.lat},${offer.lng}`}
            target="_blank"
            rel="noreferrer"
            variant="light"
            color="forest"
            leftSection={<Navigation size={16} />}
          >
            {t('offer.route')}
          </Button>
        )}
      </Stack>
    </Card>
  );
};
```

- [ ] **Step 3: `SellerCard.tsx`**

```tsx
import { useTranslation } from 'react-i18next';
import { Avatar, Button, Card, Group, Stack, Text, Tooltip } from '@mantine/core';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import { ThumbsScore } from '../../Account/shared/ThumbsScore';
import type { OfferSeller } from '../../../types/models';

/** Karta „O sprzedawcy": avatar, gospodarstwo, reputacja (kciuki), aktywne oferty + akcje. */
export const SellerCard = ({
  seller,
  onViewProfile,
}: {
  seller: OfferSeller;
  onViewProfile: () => void;
}) => {
  const { t } = useTranslation();
  const name = seller.farmName ?? seller.displayName;

  return (
    <Card withBorder radius="lg" padding="lg">
      <Group align="flex-start" wrap="nowrap" justify="space-between">
        <Group align="flex-start" wrap="nowrap">
          <Avatar
            src={seller.avatarUrl ? assetUrl(thumbUrlOf(seller.avatarUrl)) : null}
            size={64}
            radius="50%"
          >
            🧑‍🌾
          </Avatar>
          <Stack gap={4}>
            <Text c="dimmed" fz="xs" tt="uppercase" fw={700}>
              {t('offer.seller.verified')}
            </Text>
            <Text fw={700} fz="lg" ff="'Fraunces', serif">
              {name}
            </Text>
            <Group gap="lg" mt={4}>
              <ThumbsScore up={seller.thumbsUp} down={seller.thumbsDown} />
              <Text c="dimmed" fz="sm">
                {t('offer.seller.activeOffers', { count: seller.activeOffers })}
              </Text>
            </Group>
          </Stack>
        </Group>
        <Stack gap="xs">
          <Tooltip label={t('offer.seller.messageSoon')}>
            <Button color="forest.9" disabled data-disabled>
              {t('offer.seller.message')}
            </Button>
          </Tooltip>
          <Button variant="default" onClick={onViewProfile}>
            {t('offer.seller.viewProfile')}
          </Button>
        </Stack>
      </Group>
    </Card>
  );
};
```

- [ ] **Step 4: Weryfikacja**

Run (z `frontend/`): `npx tsc -b && npx eslint src/pages/Offers/detail`
Expected: czysto.

---

### Task 9: Modal profilu sprzedawcy (skill frontend-design)

**Files:** Create `frontend/src/pages/Offers/detail/SellerProfileModal.tsx`

> **WAŻNE:** Ten komponent buduj przy użyciu skilla **`frontend-design`** (zadbaj
> o dopracowany, niegeneryczny wygląd). Poniżej baza funkcjonalna + dane do pokazania
> — frontend-design ma podnieść estetykę (układ, hierarchia, mikro-detale), zostając
> na komponentach Mantine i palecie projektu.

**Dane w modalu:** zdjęcie profilowe (`assetUrl(thumbUrlOf(avatarUrl))`),
`farmName`/nick, adres gospodarstwa (`locAddress`), reputacja: `ThumbsScore`
(up/down) + procent (`reputationPercent(up,down)`) + liczba opinii (`up+down`,
przez `offer.seller.reviews`/`noReviews`), „O gospodarstwie" (`bio`),
„Sprzedawca od {memberSince}". Bez „Napisz wiadomość".

- [ ] **Step 1: Zbuduj komponent (frontend-design)**

Interfejs i baza do rozwinięcia przez frontend-design:

```tsx
import { useTranslation } from 'react-i18next';
import { Avatar, Badge, Group, Modal, Stack, Text, Title } from '@mantine/core';
import { MapPin } from 'lucide-react';
import { assetUrl, thumbUrlOf } from '../../../api/uploads';
import { ThumbsScore } from '../../Account/shared/ThumbsScore';
import { reputationPercent } from './reputation';
import type { OfferSeller } from '../../../types/models';

/** Modal profilu sprzedawcy. Wygląd dopracowany skillem frontend-design (Mantine). */
export const SellerProfileModal = ({
  seller,
  opened,
  onClose,
}: {
  seller: OfferSeller;
  opened: boolean;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const reviews = seller.thumbsUp + seller.thumbsDown;
  const percent = reputationPercent(seller.thumbsUp, seller.thumbsDown);
  const name = seller.farmName ?? seller.displayName;

  return (
    <Modal opened={opened} onClose={onClose} title={t('offer.sections.seller')} radius="lg" centered>
      <Stack gap="md">
        <Group wrap="nowrap">
          <Avatar
            src={seller.avatarUrl ? assetUrl(thumbUrlOf(seller.avatarUrl)) : null}
            size={72}
            radius="50%"
          >
            🧑‍🌾
          </Avatar>
          <Stack gap={2}>
            <Title order={3} fz="h4">{name}</Title>
            <Text c="dimmed" fz="sm">{t('offer.seller.memberSince', { year: seller.memberSince })}</Text>
          </Stack>
        </Group>

        {seller.locAddress && (
          <Group gap={6} wrap="nowrap">
            <MapPin size={16} />
            <Text fz="sm">{seller.locAddress}</Text>
          </Group>
        )}

        <Stack gap={4}>
          <Text fw={600} fz="sm">{t('offer.seller.reputation')}</Text>
          <Group justify="space-between">
            <ThumbsScore up={seller.thumbsUp} down={seller.thumbsDown} />
            {percent === null ? (
              <Text c="dimmed" fz="sm">{t('offer.seller.noReviews')}</Text>
            ) : (
              <Badge color="forest" variant="light">
                {percent}% · {t('offer.seller.reviews', { count: reviews })}
              </Badge>
            )}
          </Group>
        </Stack>

        {seller.bio && (
          <Stack gap={4}>
            <Text fw={600} fz="sm">{t('offer.seller.farm')}</Text>
            <Text fz="sm" dangerouslySetInnerHTML={{ __html: seller.bio }} />
          </Stack>
        )}
      </Stack>
    </Modal>
  );
};
```

> `bio` to sanityzowany HTML (jak `description`). Frontend-design może przebudować
> układ/wizual, zachowując te dane i klucze i18n.

- [ ] **Step 2: Weryfikacja**

Run (z `frontend/`): `npx tsc -b && npx eslint src/pages/Offers/detail`
Expected: czysto.

---

### Task 10: Złożenie strony `OfferPage` + ReserveModal

**Files:** Modify `frontend/src/pages/Offers/OfferPage.tsx` (rewrite)

- [ ] **Step 1: Zastąp całą zawartość `OfferPage.tsx`**

```tsx
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Alert, Anchor, Card, Center, Grid, Loader, Stack, Text, Title } from '@mantine/core';
import { useOffer } from './useOffer';
import { useReserve } from './useReserve';
import { ReserveModal } from './ReserveModal';
import { OfferGallery } from './detail/OfferGallery';
import { OfferPickup } from './detail/OfferPickup';
import { OfferDescription } from './detail/OfferDescription';
import { OfferLocation } from './detail/OfferLocation';
import { SellerCard } from './detail/SellerCard';
import { SellerProfileModal } from './detail/SellerProfileModal';

// Widok pojedynczej oferty (/oferta/:id) — prezentacja; logika w useOffer/useReserve.
export const OfferPage = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const { offer, loading, notFound } = useOffer(Number(id));
  const reserve = useReserve();
  const [profileOpen, setProfileOpen] = useState(false);

  if (loading) {
    return (
      <Center py="xl">
        <Loader color="forest" />
      </Center>
    );
  }

  if (notFound || !offer) {
    return (
      <Stack align="center" gap="md" py="xl">
        <Alert color="honey" variant="light">
          {t('offer.notFound')}
        </Alert>
        <Anchor component={Link} to="/">
          {t('offer.backToCatalog')}
        </Anchor>
      </Stack>
    );
  }

  const place = offer.address ?? offer.seller.locAddress;

  return (
    <>
      <Grid gutter="xl">
        <Grid.Col span={{ base: 12, md: 6 }}>
          <OfferGallery photos={offer.photos} fallbackIcon={offer.categoryIcon} />
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 6 }}>
          <Stack gap="md">
            <div>
              <Title order={1} ff="'Fraunces', serif">
                {offer.title}
              </Title>
              <Text c="dimmed" mt={4}>
                {t('offer.by')} {offer.farmName}
                {place ? ` · ${place}` : ''}
              </Text>
            </div>
            <Card withBorder radius="lg" padding="lg">
              <OfferPickup offer={offer} onReserve={() => reserve.open(offer)} />
            </Card>
          </Stack>
        </Grid.Col>
      </Grid>

      <Grid gutter="xl" mt="xl">
        <Grid.Col span={{ base: 12, md: 6 }}>
          <OfferDescription offer={offer} />
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 6 }}>
          <OfferLocation offer={offer} />
        </Grid.Col>
      </Grid>

      <Stack mt="xl">
        <SellerCard seller={offer.seller} onViewProfile={() => setProfileOpen(true)} />
      </Stack>

      <SellerProfileModal
        seller={offer.seller}
        opened={profileOpen}
        onClose={() => setProfileOpen(false)}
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
    </>
  );
};
```

- [ ] **Step 2: Weryfikacja końcowa frontu**

Run (z `frontend/`): `npx tsc -b && npx eslint src && npx vite build`
Expected: wszystko czyste (ostrzeżenie o rozmiarze chunka jest pre-istniejące).

---

### Task 11: Weryfikacja E2E (autor)

**Files:** brak — lista kontrolna ręczna (przeglądarkę uruchamia autor).

- [ ] Uruchom backend (`npm run dev`) + front (`npm run dev`).
- [ ] Wejdź z katalogu w ofertę (klik karty → `/oferta/:id`). Strona renderuje:
      galeria + miniatury, tytuł + „Gospodarstwo … · lokalizacja".
- [ ] Cennik: dwie ceny zależnie od wariantów (skrzynka/samozbiór); oferta z jednym
      wariantem pokazuje jeden; brak ceny → „cena u rolnika".
- [ ] „Zarezerwuj odbiór" → otwiera `ReserveModal`, rezerwacja działa.
- [ ] „Gdzie odebrać": mapa z pinezką + adres; „Wyznacz trasę" otwiera mapy.
- [ ] Opis i fakty pokazują się tylko, gdy są dane; pusta oferta nie pokazuje pustych sekcji.
- [ ] Karta sprzedawcy: avatar, reputacja (kciuki), aktywne oferty; „Napisz wiadomość"
      nieaktywne (tooltip „wkrótce"); „Zobacz profil" → modal.
- [ ] Modal: zdjęcie, adres gospodarstwa, reputacja % + liczba opinii, „O gospodarstwie".
- [ ] `/oferta/999999` (nieistniejąca) → ekran „Nie znaleziono oferty" + powrót do ofert.

---

## Self-review (autor planu)

- **Pokrycie spec:** endpoint `/offers/:id` (T1–T2) ✓; typy/API (T3) ✓; mapa reuse
  (T4) ✓; i18n `offer.*` (T5) ✓; hook + procent (T6) ✓; galeria/cennik/odbiór
  (T7) ✓; opis/lokalizacja/karta (T8) ✓; modal frontend-design (T9) ✓; złożenie +
  ReserveModal (T10) ✓; usunięte elementy szablonu (cennik bez „w sklepie",
  bez noty płatności, bez pigułek kategorii, fakty warunkowe) — w T7/T8/T10 ✓;
  „Napisz wiadomość" placeholder (T8) ✓; adres modala = `locAddress` (T9) ✓.
- **Placeholdery:** brak; jedyne „do rozwinięcia" (modal) jest świadomym wejściem
  w skill frontend-design z gotową bazą funkcjonalną.
- **Spójność typów:** `OfferSeller`/`PublicOfferDetail` zdefiniowane raz (backend
  `get_public_offer.ts` + front `models.ts`), używane spójnie; `LocationMap`,
  `ThumbsScore`, `assetUrl`/`thumbUrlOf`, `ICON_CRATE/SELF` — istniejące, reużyte.
- **Poza zakresem (spec):** „Napisz wiadomość", ulubione (♥), lightbox, reverse-geocode.
