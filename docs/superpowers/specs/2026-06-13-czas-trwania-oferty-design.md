# Czas trwania oferty + automatyczne zamykanie — Design

> Data: 2026-06-13. Dotyczy formularza dodawania/edycji oferty oraz cyklu życia oferty.
> **Reguła repo: Claude NIE commituje.** Autor commituje ręcznie po review.

## Cel

Rolnik wybiera **czas trwania oferty** (7 / 14 / 30 dni). Oferta **zamyka się
automatycznie**, gdy nastąpi PIERWSZE z dwojga:

1. minie czas trwania, **albo**
2. dostępna ilość spadnie do 0 (tylko jeśli ilość w ogóle podano — jest opcjonalna).

To nie jest wybór „to albo tamto" — działają oba warunki, liczy się ten, który nastąpi wcześniej.

## Decyzje produktowe (zatwierdzone)

- **Automatyczne zamknięcie = archiwizacja** (status `archived`) — to samo, co ręczne „Ukryj".
  Z punktu widzenia rolnika/klienta nic nowego: oferta znika z katalogu, a rolnik widzi ją
  jako „Zarchiwizowana" z przyciskiem **„Przywróć"** (już istnieje). Brak duplikowania ofert.
- **Przywrócenie restartuje zegar**: `expires_at = teraz + duration_days`. Inaczej cron zamknąłby
  ofertę z powrotem od razu. To realizuje scenariusz „termin minął, ale mam jeszcze towar".
- **Warunek ilości**: tylko gdy `quantity_available IS NOT NULL AND <= 0`. Dziś ilość zmienia
  wyłącznie edycja rolnika; w przyszłości potwierdzenie odbioru (QR) będzie ją zmniejszać i wtedy
  warunek zadziała „sam".
- **Mechanizm czasu: `node-cron`** — cykliczne zadanie co 15 min (granularność dni w zupełności
  wystarcza). Ten sam scheduler posłuży później do zaplanowanej auto-publikacji (`publish_at`).
- **Każde wywołanie crona loguje** do osobnego pliku w `logs/cron/`.

## Baza danych

`offers` — dwie nowe kolumny + indeks (migracja na dev DB + aktualizacja `db/schema.sql`):

```sql
ALTER TABLE offers
  ADD COLUMN duration_days   SMALLINT UNSIGNED NULL AFTER pesticide_free,  -- 7/14/30; do edycji i restartu zegara
  ADD COLUMN expires_at      DATETIME          NULL AFTER published_at,    -- wyliczane przy publikacji; po nim cron domyka
  ADD COLUMN archived_reason ENUM('manual','expired','sold_out') NULL AFTER archived_at, -- czemu trafiła do archiwum
  ADD KEY idx_offers_expiry (status, expires_at);
```

- `duration_days` — wybór rolnika (7/14/30). Trzymany też dla szkiców (żeby po publikacji był gotowy).
- `expires_at` — wartość ABSOLUTNA (moment publikacji + duration). NULL dla szkiców i ofert bez czasu.
- `archived_reason` — **rozróżnia zamknięcie ręczne od automatycznego**: `manual` (rolnik kliknął
  „Ukryj"), `expired` (minął czas), `sold_out` (ilość = 0). NULL gdy oferta nie jest w archiwum.

## Backend

### Walidacja (zod, `config/schemas.ts`)
`offerObject` dostaje pole:
```ts
durationDays: z.union([z.literal(7), z.literal(14), z.literal(30)]).nullable().optional(),
```
(opcjonalne — szkic może nie mieć; formularz i tak domyśla 14).

### Zapytania
- **`create_offer`**: zapisuje `duration_days`; przy publikacji (`publish=true`)
  `expires_at = NOW() + INTERVAL duration_days DAY`; szkic → `expires_at = NULL`.
- **`update_offer`**: zapisuje `duration_days`; dla oferty AKTYWNEJ przelicza
  `expires_at = DATE_ADD(COALESCE(published_at, NOW()), INTERVAL duration_days DAY)`
  (start od pierwotnej publikacji), w innym statusie zostawia bez zmian (jednym UPDATE,
  warunkowo przez `CASE`).
  Ręczne „Ukryj" (`archive_offer`) ustawia `archived_reason = 'manual'`.
- **`restore_offer`** (istnieje): dodatkowo restart zegara —
  `expires_at = DATE_ADD(NOW(), INTERVAL duration_days DAY)` gdy `duration_days` ustawione,
  oraz **`archived_reason = NULL`** (oferta wraca do obiegu, znacznik znika).
- **`get_my_offer`**: zwraca `durationDays` (formularz edycji preselektuje Select).
- **`list_my_offers`**: zwraca dodatkowo **`archivedReason`** (do oznaczenia auto-zamknięcia na liście).

### Zadanie crona
- **`jobs/close_expired_offers.ts`**:
  1. `SELECT id, seller_id` ofert do zamknięcia:
     `WHERE status='active' AND (expires_at <= NOW() OR (quantity_available IS NOT NULL AND quantity_available <= 0))`,
  2. `UPDATE ... SET status='archived', archived_at=NOW(), archived_reason=:reason` dla każdej oferty
     (`reason` = `expired` gdy minął czas, `sold_out` gdy ilość ≤ 0 — wyliczone w kroku 1),
  3. audyt każdej zamkniętej oferty: `writeAudit({ userId: null, userEmail: null, action: 'archive',
     entityType: 'offer', entityId, dataAfter: { status:'archived', reason:'auto' } })` (akcja systemowa),
  4. log do `cronLogger`: liczba zamkniętych + **lista par `{ offerId, sellerId }`** dla każdej
     zamkniętej oferty (z którego rolnika), powód (`expired`/`sold_out`), czas trwania joba, błędy.
  Zwraca `{ closed: number, items: { offerId: number; sellerId: number }[] }`.

  Przykład wpisu w `logs/cron/cron-2026-06-13.log`:
  ```json
  {"level":"info","message":"close_expired_offers","ts":"2026-06-13T10:15:00.123Z",
   "closed":2,"items":[{"offerId":42,"sellerId":7},{"offerId":51,"sellerId":7}],"ms":18}
  ```
  (Powód per oferta: jeśli przyda się rozróżnienie, `SELECT` zwróci też flagę `expired`/`sold_out`
  liczoną w SQL — `expires_at<=NOW()` vs `quantity_available<=0` — i trafi do `items[].reason`.)
- **`jobs/scheduler.ts`**: `node-cron` planuje `close_expired_offers` co 15 min (`*/15 * * * *`).
  Start z `server.ts` po `listen`. Pojedyncza instancja (dev/prod).

### Logowanie crona (`lib/logger.ts`)
Nowy `cronLogger` w tym samym wzorcu co `accessLogger`:
```ts
export const cronLogger = winston.createLogger({
  level: 'info',
  format: fileFormat,                 // JSON + timestamp
  transports: [dailyRotate('cron')],  // logs/cron/cron-%DATE%.log, retencja 14 dni
});
```
Każde wywołanie crona = wpis (start + podsumowanie). „Osobny plik" = dobowy plik w `logs/cron/`
(spójnie z `access/`), nie nowy plik na każde tyknięcie.

### Zależności
`npm i node-cron` + `npm i -D @types/node-cron` (backend).

## Frontend

- **Typy** (`types/models.ts`): `OfferInput += durationDays: number | null;` (`OfferDetail` dziedziczy).
- **`useOfferForm`**: `EMPTY.durationDays = 14`; w edycji ładuje wartość z `getMyOffer`.
- **`AddOfferTab`**: nowe pole **Select „Czas trwania oferty"** (7 / 14 / 30 dni) w kroku
  „Cena i odbiór" (przy ilości), `allowDeselect={false}`, z dopiskiem:
  „Po tym czasie lub gdy ilość spadnie do 0 oferta sama się ukryje (możesz ją przywrócić)".
  `canPublish` bez zmian (pole domyślnie ustawione).
- **i18n** (`locale.ts`): `offers.form.fields.duration` + `offers.form.durationOptions.{7,14,30}` (np.
  „7 dni") + `offers.form.hints.duration`. Komunikaty backendu (`api.offers.archived`) już są.

### Oznaczenie auto-zamknięcia na liście (`OffersTab`)
- `OfferListItem += archivedReason: 'manual' | 'expired' | 'sold_out' | null`.
- Gdy `status === 'archived'` i `archivedReason` ∈ {`expired`,`sold_out`} → przy ofercie pokazujemy
  znacznik **„Automatyczne zamknięcie"** (np. mały badge/pill obok statusu lub krótki tekst pod
  tytułem). Opcjonalnie z powodem: „Automatyczne zamknięcie — minął czas" / „— wyprzedane".
- i18n: `offers.list.autoClosed` = „Automatyczne zamknięcie" (+ ewentualnie
  `offers.list.autoClosedReason.{expired,sold_out}`).

## Testy

- **Backend (Vitest)**: schemat zod — `durationDays` przyjmuje 7/14/30, odrzuca inne; helper
  obliczania `expires_at` (jeśli wydzielony) lub test zapytania domykającego (warunek czas/ilość).
- **E2E (curl + SQL)**: publikacja ustawia `expires_at`; ręczne cofnięcie `expires_at` w bazie +
  uruchomienie joba → status `archived`, audyt `archive` z `user_id NULL`, log w `logs/cron/`;
  oferta z `quantity_available=0` → domknięta; przywrócenie → `expires_at` w przyszłości.

## Znane krawędzie (akceptowane w MVP)

- Publikacja z `quantity_available = 0` → cron domknie przy najbliższym tyknięciu (do ~15 min).
  Można później dodać walidację „nie publikuj z 0".
- Przywrócenie oferty, której ilość nadal = 0 → cron domknie ponownie; rolnik powinien najpierw
  zaktualizować ilość. (Świadome, drobne.)
- Opóźnienie domknięcia = interwał crona (≤15 min). Dla 7/14/30 dni i „wyprzedane" — bez znaczenia.

## Poza zakresem

- Zaplanowana auto-publikacja (`publish_at`) — osobny krok (scheduler będzie gotowy do reużycia).
- Zmniejszanie `quantity_available` przez rezerwacje/QR — przyszły moduł rezerwacji.
- Status `finished` (ręczny „Zakończ") — uzgodniono, że nie dodajemy.
