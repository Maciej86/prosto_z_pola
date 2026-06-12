# Oferty rolnika — Etap 1 (CRUD ze statusami, bez zdjęć/lokalizacji/harmonogramu)

Data: 2026-06-12
Status: zatwierdzony do napisania planu implementacji

## Cel i zakres

Pierwszy działający kawałek modułu ofert w panelu rolnika (`/konto/oferty`):
rolnik widzi swoje oferty, tworzy/edytuje, zapisuje jako szkic lub publikuje,
oraz zarządza statusem (archiwizuj/przywróć/zakończ/usuń).

**Poza zakresem Etapu 1** (osobne etapy/specy):
- Zdjęcia (upload na serwer + skalowanie/kompresja, aparat w telefonie) — Etap 2.
  **Limit MVP: maks. 3 zdjęcia na ofertę** (więcej → płatny abonament, patrz
  `docs/plan-mvp.md` → „Monetyzacja / abonament").
- Lokalizacja: JEDNO miejsce na rolnika ustawiane w Ustawieniach; oferty je
  dziedziczą. Formularz oferty NIE zbiera lokalizacji — Etap 3.
- Harmonogram publikacji (`publish_at` + `node-cron`, status `scheduled`) — Etap 4.

## A. Fundament (nie-ofertowy, ale konieczny dla tras zalogowanych)

Backend nie ma jeszcze middleware autoryzacji, a front nie dokleja access tokena.
To pierwszy feature „za logowaniem", więc budujemy fundament raz.

1. **Middleware `requireAuth`** (`backend/src/middleware/require-auth.ts`):
   czyta nagłówek `Authorization: Bearer <access>`, weryfikuje przez
   `verifyAccessToken` (istniejące `lib/jwt.ts`), ustawia `req.user = { id, role }`.
   Brak/niepoprawny/wygasły token → `401` z kopertą `fail('api.auth.unauthorized')`.
2. **Middleware `requireFarmer`**: po `requireAuth`; jeśli `req.user.role !== 'farmer'`
   → `403 api.auth.forbidden`. Trasy ofert używają obu.
3. **Token w kliencie front** (`frontend/src/api/client.ts` + mały magazyn):
   - magazyn tokena (`tokenStore` z `getAccessToken`/`setAccessToken`),
     synchronizowany z `AuthContext` (przy login/refresh/logout),
   - `client.ts` dokleja `Authorization: Bearer <token>`, gdy token istnieje,
   - **refresh-on-401**: gdy żądanie zwróci 401, klient JEDEN raz woła `/api/auth/refresh`,
     zapisuje nowy token i ponawia oryginalne żądanie; jeśli refresh też zawiedzie →
     propaguje błąd `api.auth.sessionExpired` (front wylogowuje).
   - dodać `apiSend` dla metod PATCH/DELETE (POST już jest jako `apiPost`).

## A2. Zmiany w bazie — jednostki z tabeli (jak kategorie)

Dziś `offers.unit` to sztywny `ENUM('kg','crate','sack_15kg','piece')`, który miesza
sposób odbioru z jednostką ceny. Rozdzielamy to:

- **`pickup_*`** (sposób odbioru) — zostaje bez zmian.
- **Jednostka ceny** — przenosimy do nowej tabeli `units` (seed + migracja), jak
  `categories`. Lista: **kilo, sztuka, pęczek, opakowanie**. „Worek 15 kg"/„skrzynka"
  to NIE osobne jednostki — to „opakowanie" z zawartością kg i ilością.

Nowa tabela:
```
units (
  id         INT UNSIGNED PK AUTO_INCREMENT,
  name       VARCHAR(80)  NOT NULL,     -- „za kilogram", „za sztukę", „za pęczek", „za opakowanie"
  slug       VARCHAR(80)  NOT NULL UNIQUE,  -- 'kg' | 'piece' | 'bunch' | 'package'
  is_package TINYINT(1)   NOT NULL DEFAULT 0,  -- 1 tylko dla „opakowanie" → wymaga doszczegółowienia
  sort_order SMALLINT     NOT NULL DEFAULT 0
)
```
Seed: `kilo (kg)`, `sztuka (piece)`, `pęczek (bunch)`, `opakowanie (package, is_package=1)`.

Zmiany w `offers` (tabela jest pusta — migracja bezpieczna):
- usuwamy `unit ENUM`,
- dodajemy `unit_id INT UNSIGNED NOT NULL` + FK → `units(id)` ON DELETE RESTRICT,
- dodajemy `package_unit ENUM('kg','piece') NULL` (zawartość opakowania),
- dodajemy `package_amount DECIMAL(10,2) NULL` (ile kg/sztuk w opakowaniu).

**Model**: jednostka jest JEDNA na ofertę; jeśli są dwie ceny odbioru, obie dotyczą
tej samej jednostki. Przy `unit = opakowanie`: `package_unit` + `package_amount`
są wymagane (np. `cena=10, unit=opakowanie, package_unit=piece, package_amount=10`
→ „opakowanie = 10 sztuk za 10 zł"). Aktualizacja `schema.sql` + plik migracji.

## B. Backend ofert (wzorzec jak `auth`: query → route → zod → koperta → audit)

Pliki:
- `backend/src/query/offers/`: `list_my_offers.ts`, `get_my_offer.ts`,
  `create_offer.ts`, `update_offer.ts`, `set_offer_status.ts`, `delete_offer.ts`.
- `backend/src/query/categories/list_categories.ts`.
- `backend/src/query/units/list_units.ts`.
- `backend/src/routes/offers_api.ts` — montowane pod `/api/offers` oraz
  `/api/categories` (lub osobny `categories_api`), chronione `requireAuth`+`requireFarmer`
  dla operacji na ofertach; lista kategorii też za logowaniem (panel).
- `backend/src/config/schemas.ts` — `createOfferSchema`, `updateOfferSchema`,
  `setOfferStatusSchema`.

Reguły bezpieczeństwa danych: **każde zapytanie wiąże `seller_id = req.user.id`**
(rolnik operuje wyłącznie na własnych ofertach; cudze → 404, nie 403, żeby nie
zdradzać istnienia).

Endpointy:
| Metoda | Ścieżka | Działanie |
|---|---|---|
| GET | `/api/categories` | lista kategorii (do selecta) |
| GET | `/api/units` | lista jednostek (do selecta; z flagą `is_package`) |
| GET | `/api/offers` | moje oferty (lista) |
| GET | `/api/offers/:id` | moja oferta (szczegóły do edycji) |
| POST | `/api/offers` | utwórz (status `draft` lub `active` wg `publish`) |
| PATCH | `/api/offers/:id` | edytuj pola oferty |
| PATCH | `/api/offers/:id/status` | zmień status (publish/archive/restore/finish) |
| DELETE | `/api/offers/:id` | twarde usunięcie |

Pola oferty w Etapie 1: `title`, `category_id`, `description`, `unit_id`,
`package_unit`+`package_amount` (tylko gdy jednostka = opakowanie),
`pickup_crate`+`price_crate`, `pickup_self_harvest`+`price_self_harvest`,
`quantity_available`, `min_purchase`, `pesticide_free`. **`variety` pomijamy**
(odmiana w opisie). Lokalizacja/zdjęcia/`publish_at` nietykane.

**Opis = sformatowany tekst (HTML).** `offers.description` (TEXT) trzyma **oczyszczony
HTML** z prostego edytora. Backend **sanityzuje** zapisywany HTML do białej listy
tagów `p, br, strong, em, ul, ol, li` (biblioteka `sanitize-html`), usuwając cokolwiek
spoza niej (atrybuty, `<script>`, style, linki). To zamyka XSS, bo opis będzie
publicznie wyświetlany. Render publiczny ufa zapisanej, już oczyszczonej treści.

Walidacja (zod; `message` = klucz i18n):
- `title`: 2–160 znaków,
- `description`: opcjonalny; po sanityzacji długość HTML ≤ ~5000 znaków (limit anty-nadużycie),
- `category_id`: liczba; istnienie kategorii pilnuje FK,
- `unit_id`: liczba; istnienie jednostki pilnuje FK,
- jeśli wybrana jednostka ma `is_package` → `package_unit` ∈ {kg,piece} i
  `package_amount` wymagane, > 0 (dla `piece` liczba całkowita); w przeciwnym razie
  oba muszą być puste,
- co najmniej jeden z `pickup_crate`/`pickup_self_harvest` = true,
- dla każdego zaznaczonego sposobu odbioru: cena wymagana i > 0,
- `quantity_available`, `min_purchase`: opcjonalne, ≥ 0,
- `pesticide_free`: bool.

(Reguła „is_package wymaga package_*" wymaga znajomości jednostki — walidujemy ją
w zapytaniu/route po odczycie `units`, nie czystym zod, bo zod nie zna zawartości bazy.)

Maszyna stanów (Etap 1, bez `scheduled`):
- `draft → active` (publikuj), ustawia `published_at = NOW()`,
- `active → archived` (archiwizuj), ustawia `archived_at = NOW()`,
- `archived → active` (przywróć), czyści `archived_at`,
- `active → finished` (zakończ),
- `finished → active` (wznów),
- dowolny → twarde usunięcie (DELETE).
Przejścia spoza listy → `400 api.offers.invalidTransition`.

Audit (`writeAudit`): `create`, `update`, `publish`, `archive`, `restore`,
`hard_delete` (enum w `audit_log` już je zawiera; `finished` logujemy jako `update`).

## C. Frontend ofert (widok ↔ hooki ↔ i18n — wg CLAUDE.md)

- `frontend/src/types/models.ts`: usunąć stary `OfferUnit` ENUM; dodać typ `Unit`
  ({id, name, slug, isPackage}); w `Offer` zamienić `unit` na `unitId` + dodać
  `packageUnit` ('kg'|'piece'|null), `packageAmount` (number|null), `pickupCrate`,
  `pickupSelfHarvest`, `publishedAt`, `archivedAt`.
- `frontend/src/api/offers.ts`: `getCategories`, `getUnits`, `getMyOffers`,
  `getMyOffer`, `createOffer`, `updateOffer`, `setOfferStatus`, `deleteOffer` (z tokenem).
- Edytor opisu: komponent `OfferDescriptionEditor` na bazie `@mantine/tiptap`
  (Tiptap/ProseMirror). Pasek: **pogrubienie, kursywa, lista punktowana, lista
  numerowana** (bez nagłówków i linków). Wartość (HTML) trzymana w `useOfferForm`.
  Nowe zależności frontu: `@mantine/tiptap`, `@tiptap/react`, `@tiptap/starter-kit`,
  `@tiptap/pm`.
- Hooki:
  - `useMyOffers` — pobiera listę, akcje statusów + usuń, odświeża listę.
  - `useOfferForm(offerId?)` — stan i walidacja formularza (Mantine `useForm`),
    submit jako szkic/publikacja, w trybie edycji ładuje istniejącą ofertę.
- Widoki (wygląd wg `theme/dodaj-oferte.html`):
  - `OffersTab` — lista kart: tytuł, kategoria (emoji), ceny per odbiór, badge
    statusu, menu akcji (Edytuj / Publikuj / Archiwizuj / Przywróć / Zakończ / Usuń),
    przycisk „+ Dodaj ofertę". Pusty stan jak dziś.
  - `AddOfferTab` (i edycja) — formularz: *Co oferujesz?* (nazwa, kategoria,
    **opis = prosty edytor Tiptap**, „bez oprysków") + *Cena i odbiór* (checkboxy
    odbioru, ceny, **jednostka z bazy**,
    dostępna ilość, min. zakup). Gdy wybrana jednostka ma `is_package` („opakowanie"),
    odsłaniają się pola: **zawartość** (kg / sztuki) + **ilość w opakowaniu**
    (np. opakowanie → sztuki → 10). Przyciski „Zapisz szkic" / „Opublikuj".
- Routing: dodać `/konto/oferty/:id/edytuj` (obok `/konto/oferty/nowa`).
- i18n: nowy klucz główny `offers.*` (pola, jednostki, statusy, akcje, komunikaty,
  potwierdzenia usunięcia). Klucze błędów API: `api.offers.*` (np.
  `invalidTransition`, `notFound`, `saved`, `published`…), `api.auth.unauthorized`,
  `api.auth.forbidden`.

## D. Testy

- Backend (`__test`):
  - schematy zod — reguła „min. jeden odbiór" i „cena wymagana dla zaznaczonego",
  - walidacja opakowania — `is_package` wymusza `package_unit` + `package_amount`
    (a zwykła jednostka wymusza ich brak),
  - sanityzacja opisu — `<script>`, atrybuty `on*`, linki i tagi spoza białej listy
    są usuwane; dozwolone (`strong`, `em`, `ul`, `ol`, `li`, `p`, `br`) zostają,
  - przejścia statusów w `set_offer_status` — legalne przechodzą, nielegalne → błąd.

Nowa zależność backendu: `sanitize-html` (czyszczenie HTML opisu).
- Front: bez testów jednostkowych na tym etapie (jak przy szkielecie); ewentualnie
  smoke-test renderu `OffersTab`.

## Ryzyka / uwagi

- Istnieją publiczne zaślepki `pages/AddOfferPage.tsx` i `pages/OffersPage.tsx`
  (statyczne, hardkodowane) pod `/dodaj` i `/`. NIE są częścią Etapu 1 — zostają
  bez zmian; reconciliację (czy publiczne „Dodaj" w ogóle ma istnieć) zostawiamy
  na później.
- `quantity_available`/`min_purchase` jako liczby + jednostka (NumberInput), nie
  wolny tekst — mimo że makieta pokazuje „1,8 tony" w placeholderze.
