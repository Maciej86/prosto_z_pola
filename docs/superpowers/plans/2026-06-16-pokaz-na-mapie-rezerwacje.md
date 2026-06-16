# „Pokaż na mapie" w rezerwacjach — plan wdrożenia

> **Dla wykonawcy:** WYMAGANY SUB-SKILL: `superpowers:subagent-driven-development` lub
> `superpowers:executing-plans`. Kroki `- [ ]`. **Commity robi AUTOR po review** (CLAUDE.md) —
> „Checkpoint" = moment na review. **Front weryfikuj `tsc -b`** (root tsconfig to solucja z references).

**Goal:** Klient na karcie rezerwacji (Przegląd + Rezerwacje — wspólna karta) dostaje przycisk
„Pokaż na mapie" otwierający pełnoekranowy modal: ~2/3 mapa lokalizacji odbioru, ~1/3 panel info
(towar + gospodarstwo + adres) z dużym „Zamknij".

**Architecture:** `reservation_select` dokłada `lat/lng/address/directions` oferty do wiersza.
Front: read-only mapa Leaflet (jak `FieldMapPicker`) w pełnoekranowym modalu Mantine; przycisk i stan
modala lokalnie w `ReservationCard` (perspektywa klienta + oferta z pinezką).

**Tech Stack:** Express + mysql2, React + Mantine + react-leaflet (OSM), i18next.

Spec: `docs/superpowers/specs/2026-06-16-pokaz-na-mapie-rezerwacje-design.md`.

---

## Mapa plików
**Backend — modyfikowane:** `query/reservations/reservation_select.ts`
**Frontend — nowe:** `pages/Account/reservations/ReservationMap.tsx`, `pages/Account/reservations/ReservationMapModal.tsx`
**Frontend — modyfikowane:** `types/models.ts`, `pages/Account/reservations/ReservationCard.tsx`, `core/locale/locale.ts`

---

## Task 1: Backend — lokalizacja oferty w wierszu rezerwacji

**Files:** Modify `backend/src/query/reservations/reservation_select.ts`

- [ ] **Step 1: `ReservationRow` — dodaj pola** (po `customerName`):
```ts
  customerId: number;
  customerName: string;
  lat: number | null;
  lng: number | null;
  address: string | null;
  directions: string | null;
}
```

- [ ] **Step 2: `RESERVATION_SELECT` — dodaj kolumny oferty** (zmień linię z `r.customer_id ...`):
```ts
         r.customer_id AS customerId, cu.display_name AS customerName,
         o.lat AS offerLat, o.lng AS offerLng, o.address AS offerAddress, o.directions AS offerDirections
```

- [ ] **Step 3: `ReservationDbRow` — pola surowe** (po `customerName`):
```ts
  customerId: number;
  customerName: string;
  offerLat: string | null;
  offerLng: string | null;
  offerAddress: string | null;
  offerDirections: string | null;
}
```

- [ ] **Step 4: mapper — mapuj nowe pola** (w obiekcie zwracanym z `rows.map`, po `customerName: r.customerName,`):
```ts
    customerName: r.customerName,
    lat: num(r.offerLat),
    lng: num(r.offerLng),
    address: r.offerAddress,
    directions: r.offerDirections,
```
(`num` to istniejący helper `DECIMAL string → number | null`.)

- [ ] **Step 5: tsc + testy** — `cd backend && npx tsc --noEmit && npx vitest run` (exit 0, 75 testów).

- [ ] **Step 6: Weryfikacja behawioralna** — rezerwacja do seedowanej oferty (mają `lat/lng`) niesie współrzędne:
```
mysql -h localhost -uroot -pprogrupabase prosto_z_pola_dev -e "SELECT r.id, o.lat, o.lng, o.address FROM reservations r JOIN offers o ON o.id=r.offer_id WHERE o.lat IS NOT NULL LIMIT 3;"
```
Jeśli brak takich rezerwacji, sprawdź że seedowane oferty mają `lat/lng` (`SELECT id,lat,lng FROM offers WHERE lat IS NOT NULL LIMIT 3;`) — przy realnej rezerwacji do nich pola dojadą do frontu.

- [ ] **Step 7: Checkpoint** — autor review.

---

## Task 2: Frontend — model `Reservation`

**Files:** Modify `frontend/src/types/models.ts`

- [ ] **Step 1: Dodaj pola do `Reservation`** (po `customerName: string;`):
```ts
  customerId: number;
  customerName: string;
  lat: number | null; // pinezka pola odbioru (z oferty) — null = brak lokalizacji
  lng: number | null;
  address: string | null;
  directions: string | null;
}
```

- [ ] **Step 2: tsc -b** — `cd frontend && npx tsc -b` (exit 0; backend już zwraca te pola).

- [ ] **Step 3: Checkpoint** — autor review.

---

## Task 3: Frontend — mapa read-only `ReservationMap.tsx` (NEW)

**Files:** Create `frontend/src/pages/Account/reservations/ReservationMap.tsx`

- [ ] **Step 1: Implementacja**
```tsx
import { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import L from 'leaflet';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// Fix domyślnych ikon Leaflet z bundlerem (jak w FieldMapPicker — inaczej marker się nie ładuje).
const icon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

/** Leaflet w modalu startuje zanim kontener ma finalny rozmiar → przeliczamy po montażu. */
const InvalidateOnMount = () => {
  const map = useMap();
  useEffect(() => {
    const id = setTimeout(() => map.invalidateSize(), 120);
    return () => clearTimeout(id);
  }, [map]);
  return null;
};

/** Mapa READ-ONLY z jednym markerem — podgląd lokalizacji odbioru. Wypełnia rodzica (100%). */
export const ReservationMap = ({ lat, lng }: { lat: number; lng: number }) => (
  <MapContainer center={[lat, lng]} zoom={15} style={{ height: '100%', width: '100%' }}>
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    />
    <InvalidateOnMount />
    <Marker position={[lat, lng]} icon={icon} />
  </MapContainer>
);
```

- [ ] **Step 2: tsc -b + eslint** — `cd frontend && npx tsc -b && npx eslint src/pages/Account/reservations/ReservationMap.tsx` (exit 0).

- [ ] **Step 3: Checkpoint** — autor review.

---

## Task 4: Frontend — modal `ReservationMapModal.tsx` (NEW)

**Files:** Create `frontend/src/pages/Account/reservations/ReservationMapModal.tsx`; Modify
`frontend/src/core/locale/locale.ts`

> **Uwaga:** klucze i18n są TYPOWANE (`CustomTypeOptions.resources`) — `t('…map.close')` wywali `tsc`,
> jeśli klucz nie istnieje. Dlatego klucze dodajemy PRZED komponentem (Step 1).

- [ ] **Step 1: i18n — klucze `map`** — w `locale.ts`, w obiekcie `account.reservations`, dodaj
  nowy pod-obiekt (obok `tabs`/`filter`):
```ts
      map: {
        title: "Lokalizacja odbioru",
        close: "Zamknij",
      },
```

- [ ] **Step 2: Implementacja**
```tsx
import { useTranslation } from 'react-i18next';
import { Button, Group, Modal, Stack, Text } from '@mantine/core';
import { Sprout } from 'lucide-react';
import type { Reservation } from '../../../types/models';
import { ReservationMap } from './ReservationMap';

/**
 * Pełnoekranowy podgląd lokalizacji odbioru: ~2/3 mapa, ~1/3 panel info (towar + gospodarstwo +
 * adres) z DUŻYM „Zamknij" (żeby nie klikać Wstecz). Otwarty gdy `reservation !== null` i ma pinezkę.
 */
export const ReservationMapModal = ({
  reservation,
  onClose,
}: {
  reservation: Reservation | null;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const hasPin = reservation?.lat != null && reservation?.lng != null;
  return (
    <Modal
      opened={reservation !== null && hasPin}
      onClose={onClose}
      fullScreen
      withCloseButton={false}
      padding={0}
      radius={0}
      styles={{ body: { height: '100vh', display: 'flex', flexDirection: 'column' } }}
    >
      {reservation && reservation.lat != null && reservation.lng != null && (
        <>
          <div style={{ flex: 2, minHeight: 0 }}>
            <ReservationMap lat={reservation.lat} lng={reservation.lng} />
          </div>
          <Stack style={{ flex: 1, minHeight: 0 }} justify="space-between" gap="sm" p="lg">
            <div>
              <Text ff="'Fraunces', Georgia, serif" fz={22} fw={600} c="forest.9">
                {reservation.offerTitle}
              </Text>
              {reservation.farmName && (
                <Group gap={6} c="dimmed" mt={4} wrap="nowrap">
                  <Sprout size={16} />
                  <Text fz="sm">{reservation.farmName}</Text>
                </Group>
              )}
              {(reservation.address || reservation.directions) && (
                <Text fz="sm" c="dimmed" mt="xs">
                  {[reservation.address, reservation.directions].filter(Boolean).join(' · ')}
                </Text>
              )}
            </div>
            <Button size="lg" color="forest.8" radius="xl" fullWidth onClick={onClose}>
              {t('account.reservations.map.close')}
            </Button>
          </Stack>
        </>
      )}
    </Modal>
  );
};
```

- [ ] **Step 3: tsc -b + eslint** — `cd frontend && npx tsc -b && npx eslint src/pages/Account/reservations/ReservationMapModal.tsx` (exit 0; klucze `map.*` istnieją od Step 1).

- [ ] **Step 4: Checkpoint** — autor review.

---

## Task 5: Frontend — przycisk na karcie + i18n

**Files:** Modify `frontend/src/pages/Account/reservations/ReservationCard.tsx`, `frontend/src/core/locale/locale.ts`

- [ ] **Step 1: i18n** — w `locale.ts`, w obiekcie `account.reservations`, w pod-obiekcie `actions`
  dodaj: `showMap: "Pokaż na mapie",` (klucze `map.*` dodano już w Task 4).

- [ ] **Step 2: `ReservationCard.tsx` — import + stan + modal**

Dodaj importy:
```tsx
import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { ReservationMapModal } from './ReservationMapModal';
```
(`MapPin` dołóż do istniejącego importu z `lucide-react`; `useState` — nowy import z `react`.)

W komponencie, na początku (po `const busy = busyAction !== null;`):
```tsx
  const [mapOpen, setMapOpen] = useState(false);
  const hasPin = r.lat != null && r.lng != null;
```

- [ ] **Step 3: Przycisk „Pokaż na mapie" — PIERWSZY w rzędzie akcji**

W `<div className={classes.actions}>`, ZARAZ po jego otwarciu (przed blokiem klienta „QR"), wstaw:
```tsx
        <div className={classes.actions}>
          {/* Klient: podgląd lokalizacji odbioru na mapie (gdy oferta ma pinezkę). */}
          {!isFarmer && hasPin && (
            <Button
              size="xs"
              variant="light"
              color="forest"
              radius="md"
              leftSection={<MapPin size={15} />}
              onClick={() => setMapOpen(true)}
            >
              {t('account.reservations.actions.showMap')}
            </Button>
          )}
```
(Reszta przycisków — bez zmian.)

- [ ] **Step 4: Render modala** — na końcu komponentu, tuż przed zamknięciem głównego kontenera karty (po bloku `</div>` akcji lub przy końcu JSX), dodaj:
```tsx
      <ReservationMapModal reservation={mapOpen ? r : null} onClose={() => setMapOpen(false)} />
```
(Umieść go w obrębie zwracanego drzewa karty — np. tuż przed ostatnim zamykającym tagiem. Czytaj plik, by trafić poprawnie.)

- [ ] **Step 5: Pełna weryfikacja** — `cd frontend && npx tsc -b && npx eslint src && npm run build` (exit 0).

- [ ] **Step 6: Weryfikacja w przeglądarce (AUTOR)** — klient (`klient@`) z rezerwacją do oferty
  z pinezką (seedowane oferty mają lat/lng): przycisk „Pokaż na mapie" widoczny w Przeglądzie i
  Rezerwacjach (NIE u rolnika-sprzedawcy); modal pełnoekranowy — mapa 2/3, info 1/3, duży „Zamknij";
  przy ofercie bez pinezki przycisku nie ma.

- [ ] **Step 7: Checkpoint** — autor review + commit.

---

## Uwagi końcowe
- **Sizing mapy w modalu:** `InvalidateOnMount` (Task 3) przelicza rozmiar po montażu — kluczowe, bo
  Leaflet w kontenerze, który dopiero się pojawił, potrafi nie dorysować kafelków.
- **Brak pinezki:** przycisk ukryty (`hasPin`) i modal nie otworzy się bez `lat/lng` — podwójne zabezpieczenie.
- **Perspektywa:** gate `!isFarmer` (perspektywa klienta) — działa też dla rolnika-kupującego w „Moje zakupy".
