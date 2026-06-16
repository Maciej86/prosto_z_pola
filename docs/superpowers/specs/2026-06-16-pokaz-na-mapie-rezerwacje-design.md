# „Pokaż na mapie" w rezerwacjach (klient) — projekt

**Data:** 2026-06-16
**Cel:** Klient widzi przycisk „Pokaż na mapie" na karcie rezerwacji (w Przeglądzie i w
Rezerwacjach — ta sama, współdzielona karta). Klik otwiera pełnoekranowy modal: ~2/3 mapa
(lokalizacja pola odbioru), ~1/3 panel info (towar + gospodarstwo + adres) z dużym „Zamknij".

## Zakres / widoczność

- Przycisk TYLKO w perspektywie klienta (`perspective === 'customer'`) — rolnik-sprzedawca go nie ma.
- TYLKO gdy oferta ma pinezkę (`lat` i `lng` ≠ null) — inaczej przycisk ukryty.
- Karta `ReservationCard` jest współdzielona → zmiana w jednym miejscu pojawia się w Przeglądzie i Rezerwacjach.

## Backend

`backend/src/query/reservations/reservation_select.ts` — dokłada do wiersza dane lokalizacji z
oferty (JOIN do `offers` już jest):
- SELECT: `o.lat AS offerLat, o.lng AS offerLng, o.address AS offerAddress, o.directions AS offerDirections`
- `ReservationRow`: `lat: number | null`, `lng: number | null`, `address: string | null`, `directions: string | null`
- `ReservationDbRow`: pola surowe (`offerLat: string | number | null` — DECIMAL z mysql2 jako string; mapujemy `Number()`), `offerLng`, `offerAddress`, `offerDirections`
- mapper: `lat: r.offerLat == null ? null : Number(r.offerLat)` (analogicznie lng); `address`/`directions` 1:1.

Dotyczy wszystkich list (klient/rolnik) i podglądu po kodzie — bez zmian w sygnaturach funkcji list.

## Frontend

### Model
`src/types/models.ts` → `Reservation` zyskuje: `lat: number | null`, `lng: number | null`,
`address: string | null`, `directions: string | null`.

### Komponent mapy (read-only) — `ReservationMap.tsx` (NEW)
Reużywa konfigurację z `FieldMapPicker`: `MapContainer` + `TileLayer` (OSM `tile.openstreetmap.org`)
+ fix domyślnej ikony Leaflet (markerIcon/2x/shadow). Props: `{ lat: number; lng: number }`.
Jeden `Marker` na pozycji, `zoom=15`, bez `ClickToPlace`/`draggable` (tylko podgląd; pan/zoom dozwolone).
Wysokość 100% kontenera (modal steruje proporcją 2/3).

### Modal — `ReservationMapModal.tsx` (NEW)
Mantine `Modal` `fullScreen` (pełny ekran także na desktopie). Props:
`{ reservation: Reservation | null; onClose: () => void }` (otwarty gdy `reservation !== null`).
Układ pionowy w body (wysokość = pełny ekran minus header modala):
- góra ~2/3: `<ReservationMap lat lng />` (gdy `reservation.lat/lng` obecne),
- dół ~1/3: panel info — `offerTitle` (towar, nagłówek), `farmName` (gospodarstwo), oraz
  `address` + `directions` jeśli niepuste; na dole **duży przycisk „Zamknij"** (`size="lg"`, pełna szerokość lub wyśrodkowany).
Implementacja proporcji: body jako `flex column`; mapa `flex: 2`, panel `flex: 1` (lub `2fr/1fr`).

### Karta — `ReservationCard.tsx`
- Stan lokalny: `const [mapOpen, setMapOpen] = useState(false)` (karta samowystarczalna, bez zmian w hooku).
- Warunek przycisku: `!isFarmer && r.lat != null && r.lng != null`.
- Przycisk „Pokaż na mapie" (ikona `MapPin` z lucide) jako **PIERWSZY** (skrajnie z lewej) w rzędzie
  akcji `classes.actions` — przed „Pokaż QR". `variant="light" color="forest"` (spójnie z QR).
- Renderuje `<ReservationMapModal reservation={mapOpen ? r : null} onClose={() => setMapOpen(false)} />`.

### i18n (`src/core/locale/locale.ts`, pod `account.reservations`)
- `actions.showMap: "Pokaż na mapie"`
- `map.title: "Lokalizacja odbioru"` (tytuł modala)
- `map.close: "Zamknij"`
- `map.addressLabel: "Adres"` (opcjonalna etykieta nad adresem)

## Weryfikacja
- Backend: `tsc` + 75 testów zielone; behawioralnie — wiersz rezerwacji niesie `lat/lng/address`
  (probe albo SELECT na koncie z rezerwacją do oferty z pinezką, np. seedowane oferty mają lat/lng).
- Front: `tsc -b` + `eslint src` + `npm run build` zielone.
- W przeglądarce (autor): klient → Przegląd i Rezerwacje → przycisk widoczny tylko przy ofertach
  z pinezką; modal pełnoekranowy, mapa + info + „Zamknij".

## Ryzyka / uwagi
- Leaflet CSS musi być załadowany globalnie (jest — `FieldMapPicker` działa; `leaflet/dist/leaflet.css`
  importowany w `main.tsx`/global). Sprawdzić, że modal poprawnie wymiaruje mapę (Leaflet wymaga
  znanej wysokości kontenera; `fullScreen` + flex daje konkretną wysokość → OK, ewentualnie
  `map.invalidateSize()` po otwarciu, jeśli kafelki się nie dorysują).
- Pinezka oferty bywa null → przycisk ukryty (warunek wyżej); modal nie renderuje mapy bez lat/lng.
