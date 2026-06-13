# Zdjęcia ofert — upload, obróbka, zarządzanie — Design

> Data: 2026-06-13. Dotyczy formularza oferty (dodawanie/edycja), listy ofert i podglądu.
> **Reguła repo: Claude NIE commituje.** Autor commituje ręcznie po review.

## Cel

Rolnik dodaje do oferty **maksymalnie 3 zdjęcia** (aparat lub galeria na telefonie, drag&drop na
desktopie). Zdjęcia są przetwarzane po stronie serwera (orientacja, kompresja, miniatura, usunięcie
metadanych) i zapisywane na dysku. **Pierwsze zdjęcie = główne** (rolnik może to zmienić gwiazdką).

## Decyzje (zatwierdzone)

- **Upload od razu** (wariant A): po wybraniu pliku natychmiast leci na serwer, wraca URL; formularz
  zbiera URL-e i wysyła je razem z ofertą przy zapisie.
- **Główne zdjęcie**: ikona **gwiazdki** na miniaturze (klik → na pozycję 0). Główne wyróżnione.
- Format wyjściowy **WebP q80**; pełne maks. **1600 px** dłuższy bok, miniatura **400 px**; max plik
  wejściowy **10 MB**; max **3** zdjęcia/ofertę; sprzątanie sierot cronem **raz dziennie**.

## Składowanie i serwowanie

- Pliki: `upload/<userId>/<uuid>.webp` (pełne) + `upload/<userId>/<uuid>_thumb.webp` (miniatura).
  Nazwa = `crypto.randomUUID()`; **oryginalna nazwa pliku ignorowana** (zero kolizji, zero path
  traversal).
- W `photos.url` trzymamy ścieżkę **względną**: `/upload/<userId>/<uuid>.webp`.
- **Miniatura wyliczana z konwencji** (bez nowej kolumny): `thumbUrlOf(url)` =
  `url.replace(/\.webp$/, '_thumb.webp')`. Endpoint uploadu zwraca obie ścieżki dla wygody frontu.
- Serwowanie: `express.static` na `/upload` → katalog `UPLOAD_DIR`. Nagłówki cache (pliki są
  niezmienne — unikalna nazwa). Katalog poza ścieżką kodu; serwowany tylko jako pliki statyczne.
- `.gitignore` += `upload/`.
- **Bez zmian w schemacie** — tabela `photos` (`offer_id` FK ON DELETE CASCADE, `url`, `sort_order`)
  wystarcza.

## Endpoint uploadu (przetwarzanie)

`POST /api/uploads/offer-photo` — `requireAuth + requireFarmer`. **multer** (pamięć/strumień,
1 plik `photo`, limit 10 MB, whitelist `image/jpeg|png|webp|heic|heif`). **sharp**:

1. `.rotate()` — wyprostowanie wg EXIF (telefony: „pion" bywa obrócony),
2. resize pełnego do max 1600 px (dłuższy bok, bez powiększania) + miniatury do 400 px,
3. konwersja do **WebP** (q80) — `sharp` przy reprocessingu **usuwa metadane** (GPS/EXIF znikają),
4. zapis obu plików do `upload/<userId>/`, zwrot `{ url, thumbUrl }`.

- **HEIC (iPhone):** próbujemy konwertować (sharp + libheif). **Na etapie implementacji weryfikuję,
  czy libheif jest dostępny** w środowisku — jeśli nie, HEIC odrzucamy z jasnym komunikatem
  (`api.upload.unsupportedType`).
- Błędy: zły typ/za duży → 400 z kluczem i18n; sharp rzuca na nie-obrazie → 400.

## Wpięcie zdjęć do oferty

- `offerObject` (zod) += `photos: z.array(z.string()).max(3).optional()` — **lista URL-i** w kolejności,
  `[0]` = główne.
- **Walidacja własności (bezpieczeństwo):** każdy URL musi zaczynać się od `/upload/<userId>/`
  zalogowanego rolnika — inaczej `api.validation.offer.photo`. Blokuje podpięcie cudzych/obcych ścieżek.
- **Rekonsyliacja przy zapisie** (`create_offer`/`update_offer`): po zapisaniu oferty
  - pobierz obecne URL-e zdjęć oferty (przy edycji),
  - **usuń** wiersze `photos` spoza nowej listy **i `unlink`** ich pliki (pełny + `_thumb`),
  - **wstaw** brakujące, ustaw `sort_order` = indeks z nowej listy (0 = główne).
  Helper współdzielony (np. `sync_offer_photos(offerId, urls, sellerId)`).

## Pokazywanie zdjęć

- `get_my_offer` → zwraca `photos: { url, thumbUrl }[]` (posortowane `sort_order`) do edycji.
- `list_my_offers` → zwraca `mainPhotoThumb: string | null` (miniatura zdjęcia z `sort_order` 0) na kartę.
- Karta listy / podgląd: jeśli jest zdjęcie → pokazujemy miniaturę zamiast emoji kategorii; brak → emoji.

## Kasowanie i sieroty

- `delete_offer`: **przed** `DELETE` pobiera URL-e zdjęć oferty i **kasuje pliki** (pełne + miniatury);
  wiersze `photos` lecą kaskadą.
- **Nowy job crona** `cleanup_orphan_photos.ts`: raz dziennie (`0 3 * * *`) skanuje `upload/`, ładuje
  zbiór URL-i z `photos`, kasuje pliki **nieobecne w bazie i starsze niż 24 h** (porzucone uploady).
  Loguje wynik (liczba skasowanych) do `cronLogger`. Dodany do `scheduler.ts`.

## Frontend

- **@mantine/dropzone** (+ import stylów): drag&drop na desktopie; klik na telefonie otwiera
  aparat/galerię (`accept` obrazy). Po 3 zdjęciach dropzone ukryty/zablokowany.
- Po wybraniu pliku → `uploadOfferPhoto(file)` (od razu) → miniatura w UI. Wskaźnik ładowania per plik.
- Każda miniatura: **gwiazdka** „ustaw główne" (przenosi na index 0, wypełniona = główne) + **usuń**
  (kasuje z listy w formularzu; plik posprząta cron, jeśli oferta nie zapisana, albo rekonsyliacja
  przy zapisie). Główne wyróżnione ramką/wypełnioną gwiazdką.
- Stan: `useOfferForm` trzyma `photos: { url, thumbUrl }[]`; wysyła listę URL-i (kolejność = główne).
  Edycja wczytuje istniejące z `getMyOffer`.
- Nowy komponent `OfferPhotosUploader` (widok) + logika w hooku formularza.
- Karta podglądu (`OfferPreviewCard`) i lista: zdjęcie główne zamiast emoji, gdy istnieje.
- i18n: `offers.form.photos.*` (label, hint „do 3 zdjęć, pierwsze główne", przyciski, błędy),
  `api.upload.*`, `api.validation.offer.photo`.

## Biblioteki / konfiguracja / bezpieczeństwo

- Backend: `multer`, `sharp` (+ `@types/multer`). Front: `@mantine/dropzone`.
- `env`: `UPLOAD_DIR` (domyślnie `upload`), publiczna ścieżka `/upload` (stała).
- Bezpieczeństwo: tylko właściciel (auth+farmer); nazwa pliku generowana (nigdy z inputu);
  walidacja własności URL-a przy wpinaniu; multer limit rozmiaru; sharp limit wymiarów (anty-bomba);
  whitelist typów; serwowanie wyłącznie statyczne.

## Testy

- **Backend (Vitest)**: schemat zod — `photos` max 3; walidacja prefiksu URL-a (własność);
  `thumbUrlOf` (konwencja); helper rekonsyliacji (na mocku zapytań lub integracyjnie).
- **E2E (curl)**: upload realnego pliku → 200 `{url, thumbUrl}`, oba pliki istnieją na dysku,
  rozmiar/format zmniejszony; utworzenie oferty z `photos` → wiersze `photos` z poprawnym
  `sort_order`; usunięcie oferty → pliki znikają; job sierot kasuje plik bez wiersza.

## Znane krawędzie / poza zakresem

- Porzucone uploady (user wgrał, nie zapisał) → sprząta cron (≤24 h życia pliku-sieroty).
- HEIC zależny od libheif — fallback: odrzucenie z komunikatem (weryfikacja przy implementacji).
- Klient-side pre-resize (oszczędność transferu na słabym łączu) — opcjonalne, poza MVP.
- Publiczny katalog ofert (konsumpcja zdjęć przez klienta) — osobny krok; tu przygotowujemy dane i URL-e.
